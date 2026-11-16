import { Inject, Injectable } from '@nestjs/common';
import {
  diasEntre,
  type EstadoHallazgo,
  type InformeReportable,
  type RespuestaReporteInforme,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { analizarInforme, type HallazgoDelReporte } from '../../dominio/reporte-informe.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';

/**
 * Reportes analíticos (RF-81). Hoy hay uno: el reporte por informe, que responde «qué pasó con lo que recomendó este
 * informe». Solo se reportan informes **emitidos** —un borrador no tiene seguimiento— y dentro del alcance de quien
 * consulta. Las cifras y las frases salen de `dominio/reporte-informe.ts`; este servicio solo reúne los datos.
 * Nunca incluye la satisfacción de la encuesta: por informe o por área identificaría al área que contestó (Q-05).
 */
@Injectable()
export class ReportesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private dia(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  /** Los informes emitidos que la persona puede reportar, el más reciente primero. */
  async informesReportables(actor: Actor): Promise<InformeReportable[]> {
    const filas = await this.prisma.informeAuditoria.findMany({
      where: { AND: [await this.alcance.filtroInformes(actor), { estado: 'emitido' }] },
      orderBy: [{ emitidoEn: 'desc' }, { codigo: 'desc' }],
      select: {
        id: true,
        codigo: true,
        asunto: true,
        origen: true,
        emitidoEn: true,
        _count: { select: { hallazgos: { where: { eliminadoEn: null } } } },
      },
    });
    return filas.map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      asunto: fila.asunto,
      origen: fila.origen === 'INT' ? 'INT' : 'INF',
      emitidoEn: fila.emitidoEn ? this.dia(fila.emitidoEn) : null,
      hallazgos: fila._count.hallazgos,
    }));
  }

  async reporteDeInforme(actor: Actor, informeId: string): Promise<RespuestaReporteInforme> {
    const informe = await this.prisma.informeAuditoria.findFirst({
      where: {
        AND: [{ id: informeId }, await this.alcance.filtroInformes(actor), { estado: 'emitido' }],
      },
      select: {
        id: true,
        codigo: true,
        asunto: true,
        origen: true,
        emitidoEn: true,
        actividad: { select: { codigo: true, nombre: true } },
      },
    });
    if (!informe) throw new ErrorNoEncontrado('informe');

    const ahora = this.reloj.ahora();
    const hoy = this.dia(ahora);
    const [organizacion, configuracion, filas, definicion] = await Promise.all([
      this.prisma.organizacion.findUniqueOrThrow({ where: { id: 1 }, select: { nombre: true } }),
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { diasPorVencer: true },
      }),
      this.prisma.hallazgo.findMany({
        where: { AND: [{ informeId }, await this.alcance.filtroHallazgos(actor)] },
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
        },
      }),
      this.prisma.definicionIndicador.findFirst({
        where: { activo: true, clave: 'recomendaciones_en_plazo' },
        select: { meta: true, operador: true },
      }),
    ]);

    // Desde cuándo está cada hallazgo en su estado: el último movimiento de su historial (insert-only).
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

    const hallazgos: HallazgoDelReporte[] = filas.map((fila) => {
      const ultimo = ultimoMovimiento.get(fila.id) ?? fila.actualizadoEn;
      return {
        id: fila.id,
        codigo: fila.codigo,
        titulo: fila.titulo,
        riesgo: fila.riesgo as RiesgoHallazgo,
        area: fila.cargo.area,
        estado: fila.estado as EstadoHallazgo,
        fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
        cerradoEl: fila.cerradoEl ? formatearFechaNegocio(fila.cerradoEl) : null,
        avance: fila.porcentajeAvance,
        reprogramaciones: fila.cantidadReprogramaciones,
        enEstadoDesde: this.dia(ultimo),
      };
    });

    const analisis = analizarInforme(hallazgos, {
      hoy,
      diasPorVencer: configuracion.diasPorVencer,
      meta: definicion
        ? { meta: definicion.meta, operador: definicion.operador === '<=' ? '<=' : '>=' }
        : null,
    });

    const emitidoEn = informe.emitidoEn ? this.dia(informe.emitidoEn) : null;
    const objetivo = informe.actividad
      ? `Dar seguimiento a las recomendaciones del informe ${informe.codigo}, resultado de la actividad ${informe.actividad.codigo} «${informe.actividad.nombre}», y mostrar en qué estado están y dónde hay desviaciones.`
      : `Dar seguimiento a las recomendaciones del informe ${informe.codigo} y mostrar en qué estado están y dónde hay desviaciones.`;

    return {
      generadoEn: ahora.toISOString(),
      generadoPor: actor.nombreCompleto,
      organizacion: organizacion.nombre,
      objetivo,
      informe: {
        id: informe.id,
        codigo: informe.codigo,
        asunto: informe.asunto,
        origen: informe.origen === 'INT' ? 'INT' : 'INF',
        emitidoEn,
        actividad: informe.actividad
          ? `${informe.actividad.codigo} · ${informe.actividad.nombre}`
          : null,
      },
      periodo: {
        desde: emitidoEn,
        hasta: hoy,
        dias: emitidoEn ? diasEntre(emitidoEn, hoy) : null,
      },
      indicadores: analisis.indicadores,
      umbralDias: configuracion.diasPorVencer,
      porRiesgo: analisis.porRiesgo,
      porArea: analisis.porArea,
      hallazgos: analisis.hallazgos.map((fila) => ({
        id: fila.id,
        codigo: fila.codigo,
        titulo: fila.titulo,
        riesgo: fila.riesgo,
        area: fila.area,
        estado: fila.estado,
        alerta: fila.alerta,
        fechaCompromiso: fila.fechaCompromiso,
        avance: fila.avance,
        reprogramaciones: fila.reprogramaciones,
        diasVencido: fila.diasVencido,
        diasEnDecision: fila.diasEnDecision,
      })),
      resumen: analisis.resumen,
      conclusiones: analisis.conclusiones,
      recomendaciones: analisis.recomendaciones,
    };
  }

  /** Toda descarga de un reporte queda en la bitácora: quién sacó qué y en qué formato. */
  async registrarExportacion(
    actor: Actor,
    informeId: string,
    codigo: string,
    formato: 'xlsx' | 'pdf',
  ): Promise<void> {
    await this.bitacora.registrar({
      accion: 'reporte.exportado',
      entidad: 'informe',
      entidadId: informeId,
      despues: { codigo, formato },
      actor,
    });
  }

  /** La descarga de un reporte que no es de un informe: se registra con su tipo y su clave (por ejemplo, el año y el mes). */
  async registrarDescarga(
    actor: Actor,
    entidad: { tipo: string; id: string },
    archivo: string,
    formato: 'xlsx' | 'pdf',
  ): Promise<void> {
    await this.bitacora.registrar({
      accion: 'reporte.exportado',
      entidad: entidad.tipo,
      entidadId: entidad.id,
      despues: { archivo, formato },
      actor,
    });
  }
}
