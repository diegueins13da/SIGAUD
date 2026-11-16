import { Inject, Injectable } from '@nestjs/common';
import {
  evaluarCobertura,
  type EstadoHallazgo,
  type RespuestaReportePaar,
  type RespuestaReporteVencidos,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { analizarPaar } from '../../dominio/reporte-paar.js';
import { analizarVencidos, type HallazgoDeVencidos } from '../../dominio/reporte-vencidos.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import {
  ACTIVIDAD_VIGENTE,
  aUnidadDeRiesgo,
  cargarActividadesVigentes,
  cargarMetodologia,
} from '../planes/planes.datos.js';

const NOMBRES_DE_ROL_POR_DEFECTO = new Map([
  ['gerencia', 'Gerencia'],
  ['jefatura_auditoria', 'Jefatura de Auditoría'],
  ['auditor', 'Auditoría'],
  ['organo_aprobador', 'órgano aprobador'],
]);

/**
 * Reportes de gestión (RF-81): vencidos y escalamiento (R4) y resumen mensual del PAAR (R3). Reúnen los datos dentro
 * del alcance de quien consulta y delegan las cifras y las frases en `dominio/reporte-vencidos.ts` y
 * `dominio/reporte-paar.ts`. Las metas, los umbrales de escalamiento y los nombres de rol salen de la configuración
 * de la cooperativa, nunca del código.
 */
@Injectable()
export class ReportesGestionServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private dia(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  async vencidos(actor: Actor): Promise<RespuestaReporteVencidos> {
    const ahora = this.reloj.ahora();
    const hoy = this.dia(ahora);
    const delActor = await this.alcance.filtroHallazgos(actor);
    const emitido = { informe: { estado: 'emitido', eliminadoEn: null } };

    const [organizacion, auditoria, regla, filas, verificaciones] = await Promise.all([
      this.prisma.organizacion.findUniqueOrThrow({ where: { id: 1 }, select: { nombre: true } }),
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { diasPorVencer: true, organoAprobador: true },
      }),
      this.prisma.reglaAlerta.findUnique({ where: { clave: 'escalamiento_vencido' } }),
      this.prisma.hallazgo.findMany({
        where: { AND: [delActor, emitido] },
        select: {
          id: true,
          codigo: true,
          titulo: true,
          riesgo: true,
          estado: true,
          porcentajeAvance: true,
          fechaCompromiso: true,
          cerradoEl: true,
          cantidadReprogramaciones: true,
          actualizadoEn: true,
          cargo: { select: { area: true } },
          informe: { select: { codigo: true } },
        },
      }),
      this.prisma.verificacionPosterior.findMany({
        where: {
          resultado: null,
          venceEl: { lt: new Date(`${hoy}T00:00:00Z`) },
          hallazgo: { AND: [delActor, emitido] },
        },
        select: {
          venceEl: true,
          hallazgo: {
            select: {
              codigo: true,
              cargo: { select: { area: true } },
              informe: { select: { codigo: true } },
            },
          },
        },
      }),
    ]);

    const claves = regla?.rolesCopia ?? ['gerencia', 'jefatura_auditoria'];
    const roles = await this.prisma.rol.findMany({
      where: { clave: { in: claves } },
      select: { clave: true, nombre: true },
    });
    const nombreDe = new Map(roles.map((rol) => [rol.clave, rol.nombre]));
    const destinatarios = claves.map(
      (clave) => nombreDe.get(clave) ?? NOMBRES_DE_ROL_POR_DEFECTO.get(clave) ?? clave,
    );

    const ultimos = filas.length
      ? await this.prisma.eventoHallazgo.groupBy({
          by: ['hallazgoId'],
          where: { hallazgoId: { in: filas.map((fila) => fila.id) } },
          _max: { ocurridoEn: true },
        })
      : [];
    const ultimoMovimiento = new Map(
      ultimos.map((fila) => [fila.hallazgoId, fila._max.ocurridoEn]),
    );

    const hallazgos: HallazgoDeVencidos[] = filas.map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      informe: fila.informe.codigo,
      titulo: fila.titulo,
      riesgo: fila.riesgo as RiesgoHallazgo,
      area: fila.cargo.area,
      estado: fila.estado as EstadoHallazgo,
      fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
      cerradoEl: fila.cerradoEl ? formatearFechaNegocio(fila.cerradoEl) : null,
      avance: fila.porcentajeAvance,
      reprogramaciones: fila.cantidadReprogramaciones,
      enEstadoDesde: this.dia(ultimoMovimiento.get(fila.id) ?? fila.actualizadoEn),
    }));

    const analisis = analizarVencidos(
      hallazgos,
      verificaciones.map((fila) => ({
        hallazgo: fila.hallazgo.codigo,
        informe: fila.hallazgo.informe.codigo,
        area: fila.hallazgo.cargo.area,
        venceEl: formatearFechaNegocio(fila.venceEl),
      })),
      {
        hoy,
        diasPorVencer: auditoria.diasPorVencer,
        escalamiento: { dias: regla?.dias ?? 30, destinatarios },
        organo: auditoria.organoAprobador,
      },
    );

    return {
      generadoEn: ahora.toISOString(),
      generadoPor: actor.nombreCompleto,
      organizacion: organizacion.nombre,
      objetivo:
        'Mostrar qué está atrasado, a quién le toca actuar según los niveles de escalamiento de la cooperativa y qué conviene hacer, con los hallazgos de los informes emitidos.',
      hoy,
      indicadores: analisis.indicadores,
      umbrales: { ...analisis.umbrales, decisionDias: auditoria.diasPorVencer },
      tramos: analisis.tramos,
      porArea: analisis.porArea,
      vencidos: analisis.vencidos,
      verificaciones: analisis.verificaciones,
      enEspera: analisis.enEspera,
      resumen: analisis.resumen,
      conclusiones: analisis.conclusiones,
      recomendaciones: analisis.recomendaciones,
    };
  }

  async paar(actor: Actor, anio: number, mes: number | undefined): Promise<RespuestaReportePaar> {
    const ahora = this.reloj.ahora();
    const hoy = this.dia(ahora);
    const anioActual = Number(hoy.slice(0, 4));
    const mesDelCorte =
      mes ?? (anio === anioActual ? Number(hoy.slice(5, 7)) : anio < anioActual ? 12 : 1);

    const plan = await this.prisma.planAuditoria.findFirst({
      where: { AND: [{ anio }, this.alcance.filtroPlanes(actor)] },
      select: { id: true, estado: true },
    });
    if (!plan) throw new ErrorNoEncontrado('plan');

    const [organizacion, auditoria, definicion, metodologia, actividades, solicitudes, unidades] =
      await Promise.all([
        this.prisma.organizacion.findUniqueOrThrow({ where: { id: 1 }, select: { nombre: true } }),
        this.prisma.configuracionAuditoria.findUniqueOrThrow({
          where: { id: 1 },
          select: { diasPorVencer: true },
        }),
        this.prisma.definicionIndicador.findFirst({
          where: { activo: true, clave: 'cumplimiento' },
          select: { meta: true, operador: true },
        }),
        cargarMetodologia(this.prisma),
        this.prisma.actividadPlan.findMany({
          where: { planId: plan.id, ...ACTIVIDAD_VIGENTE },
          select: {
            codigo: true,
            nombre: true,
            estado: true,
            tipo: true,
            meses: true,
            noPlanificada: true,
          },
        }),
        this.prisma.solicitudCambioPlan.findMany({
          where: { planId: plan.id, estado: 'pendiente' },
          select: {
            tipo: true,
            motivo: true,
            solicitadoEn: true,
            actividad: { select: { codigo: true } },
          },
        }),
        this.prisma.unidadAuditable.findMany({ where: { planId: plan.id } }),
      ]);
    const paraCobertura = await cargarActividadesVigentes(this.prisma, plan.id);
    const cobertura = evaluarCobertura(
      unidades.map(aUnidadDeRiesgo),
      paraCobertura,
      metodologia.niveles,
      metodologia.nivelesObligatorios,
    );

    const analisis = analizarPaar(
      actividades,
      solicitudes.map((solicitud) => ({
        tipo: solicitud.tipo,
        codigoActividad: solicitud.actividad?.codigo ?? null,
        motivo: solicitud.motivo,
        solicitadaEl: this.dia(solicitud.solicitadoEn),
      })),
      {
        hoy,
        mes: mesDelCorte,
        diasDeEspera: auditoria.diasPorVencer,
        meta: definicion
          ? { meta: definicion.meta, operador: definicion.operador === '<=' ? '<=' : '>=' }
          : null,
        obligatoriasSinTrabajo: cobertura.sinActividad.map((unidad) => ({
          codigo: unidad.codigo,
          nombre: unidad.nombre,
          nivel: unidad.nivel ?? '',
          justificada: unidad.justificacionSinTrabajo !== '',
        })),
      },
    );

    return {
      generadoEn: ahora.toISOString(),
      generadoPor: actor.nombreCompleto,
      organizacion: organizacion.nombre,
      objetivo: `Dar seguimiento al plan anual de auditoría ${String(anio)} a la fecha de corte: lo que ya debía estar terminado, lo que sigue en los próximos meses y lo que espera una decisión.`,
      anio,
      mes: mesDelCorte,
      hoy,
      estadoPlan: plan.estado,
      ...analisis,
    };
  }
}
