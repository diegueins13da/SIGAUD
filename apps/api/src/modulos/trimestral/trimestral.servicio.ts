import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  esquemaInstantaneaTrimestral,
  type EstadoInformeTrimestral,
  type InstantaneaTrimestral,
  type RespuestaTrimestral,
  type ResumenTrimestral,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeConflicto, ErrorDeNegocio, ErrorNoEncontrado } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { sumarDias } from '../../dominio/indicadores.js';
import {
  limitesDelPeriodo,
  mesesDelPeriodo,
  periodoAnterior,
  periodoQueSeDebeGenerar,
  puedeConocerse,
  puedeEnviarse,
  puedeRegenerarse,
} from '../../dominio/trimestral.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';
import { IndicadoresServicio } from '../planes/indicadores.servicio.js';
import { ReportesGestionServicio } from '../reportes/reportes-gestion.servicio.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';

export const NOMBRE_TRABAJO_TRIMESTRAL = 'trimestral.generar';
const MAXIMO_FILAS = 60;

/** Quien genera el informe cuando no hay una persona: ve todo, como la Jefatura, y no queda en la bitácora como persona. */
const ACTOR_DEL_SISTEMA: Actor = {
  usuarioId: '00000000-0000-0000-0000-000000000000',
  nombreCompleto: 'SIGAUD (automático)',
  claveRol: 'jefatura_auditoria',
  rolBase: 'jefatura_auditoria',
};

const comoEstado = (valor: string): EstadoInformeTrimestral =>
  valor === 'enviado' || valor === 'conocido' ? valor : 'borrador';

/**
 * Informe trimestral de seguimiento para el órgano aprobador (RF-82, F-11). El primer día hábil tras el cierre del
 * trimestre se genera el borrador con las cifras **congeladas** (la instantánea): la Jefatura lo revisa y lo envía, y
 * el órgano registra el acta en que lo conoció. Reutiliza los reportes de gestión, así lo que se informa es lo mismo
 * que ya ven las pantallas.
 */
@Injectable()
export class TrimestralServicio implements OnModuleInit {
  private readonly registro = new Logger(TrimestralServicio.name);

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisos: AvisosServicio,
    private readonly reportes: ReportesGestionServicio,
    private readonly indicadores: IndicadoresServicio,
    private readonly trabajos: TrabajosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_TRIMESTRAL,
      // Cada día: si el servicio estuvo apagado a esa hora, el informe sale al día siguiente (el cálculo no depende del día exacto).
      cron: '0 6 * * *',
      manejador: async () => {
        const periodo = await this.generarSiCorresponde();
        if (periodo) this.registro.log(`Informe trimestral ${periodo} generado`);
      },
    });
  }

  private hoy(): string {
    return formatearFechaNegocio(
      fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
    );
  }

  // ───── Consulta ─────

  /** La Jefatura ve también el borrador; los demás solo lo que ya se envió. */
  private filtroDeVisibilidad(actor: Actor): { estado?: { not: string } } {
    return actor.rolBase === 'jefatura_auditoria' ? {} : { estado: { not: 'borrador' } };
  }

  async listar(actor: Actor): Promise<ResumenTrimestral[]> {
    const filas = await this.prisma.informeTrimestral.findMany({
      where: this.filtroDeVisibilidad(actor),
      orderBy: { periodo: 'desc' },
    });
    return filas.map((fila) => this.resumir(fila));
  }

  async obtener(actor: Actor, periodo: string): Promise<RespuestaTrimestral> {
    const fila = await this.prisma.informeTrimestral.findFirst({
      where: { periodo, ...this.filtroDeVisibilidad(actor) },
    });
    if (!fila) throw new ErrorNoEncontrado('El informe trimestral no existe');
    const enviadoPor = fila.enviadoPor
      ? (
          await this.prisma.usuario.findUnique({
            where: { id: fila.enviadoPor },
            select: { nombreCompleto: true },
          })
        )?.nombreCompleto
      : undefined;
    return {
      ...this.resumir(fila),
      enviadoPor: enviadoPor ?? null,
      instantanea: esquemaInstantaneaTrimestral.parse(fila.instantanea),
    };
  }

  private resumir(fila: {
    periodo: string;
    estado: string;
    enviadoEn: Date | null;
    conocidoEn: Date | null;
    actaOrgano: string | null;
  }): ResumenTrimestral {
    return {
      periodo: fila.periodo,
      estado: comoEstado(fila.estado),
      ...limitesDelPeriodo(fila.periodo),
      enviadoEn: fila.enviadoEn?.toISOString() ?? null,
      conocidoEn: fila.conocidoEn?.toISOString() ?? null,
      actaOrgano: fila.actaOrgano,
    };
  }

  // ───── Generar ─────

  /** Lo que corre cada día: genera el informe del trimestre que cerró si todavía no existe. */
  async generarSiCorresponde(): Promise<string | null> {
    const periodo = periodoQueSeDebeGenerar(this.hoy());
    if (periodo === null) return null;
    if (await this.prisma.informeTrimestral.findUnique({ where: { periodo } })) return null;
    await this.generar(periodo, null);
    return periodo;
  }

  /** Crea el borrador de un periodo ya cerrado. `actor` es quien lo pidió, o `null` si lo generó el sistema. */
  async generar(periodo: string, actor: Actor | null): Promise<void> {
    if (limitesDelPeriodo(periodo).hasta >= this.hoy()) {
      throw new ErrorDeNegocio('TRIMESTRAL_NO_DISPONIBLE', 'El trimestre todavía no termina');
    }
    if (await this.prisma.informeTrimestral.findUnique({ where: { periodo } })) {
      throw new ErrorDeConflicto('DUPLICADO', 'Ese informe trimestral ya existe');
    }
    const instantanea = await this.armarInstantanea(periodo);
    try {
      await this.crearBorrador(periodo, actor, instantanea);
    } catch (error) {
      // El trabajo diario y la Jefatura pueden pedirlo a la vez: gana el primero.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorDeConflicto('DUPLICADO', 'Ese informe trimestral ya existe');
      }
      throw error;
    }
  }

  private async crearBorrador(
    periodo: string,
    actor: Actor | null,
    instantanea: InstantaneaTrimestral,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const creado = await tx.informeTrimestral.create({
        data: { periodo, estado: 'borrador', instantanea },
      });
      await this.bitacora.registrar(
        {
          accion: 'trimestral.generado',
          entidad: 'informes_trimestrales',
          entidadId: creado.id,
          despues: { periodo },
          actor,
        },
        tx,
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe trimestral ${periodo}: listo para su revisión`,
          parrafos: [
            `Se generó el borrador del informe trimestral de seguimiento del ${periodo} para el ${instantanea.organoAprobador}.`,
            'Revíselo y envíelo; el órgano aprobador registrará el acta en que lo conoció.',
          ],
          para: { roles: ['jefatura_auditoria'] },
          enlace: { texto: 'Revisar el informe', ruta: `/trimestral/${periodo}` },
          claveDeduplicacion: `trimestral-generado:${periodo}`,
        },
        tx,
      );
    });
  }

  /** Vuelve a calcular las cifras de un borrador (por ejemplo, tras corregir un dato antes de enviarlo). */
  async regenerar(actor: Actor, periodo: string): Promise<void> {
    const fila = await this.prisma.informeTrimestral.findUnique({ where: { periodo } });
    if (!fila) throw new ErrorNoEncontrado('El informe trimestral no existe');
    if (!puedeRegenerarse(comoEstado(fila.estado))) {
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'Solo se recalcula un borrador: el enviado queda congelado',
      );
    }
    const instantanea = await this.armarInstantanea(periodo);
    await this.prisma.$transaction(async (tx) => {
      await tx.informeTrimestral.update({ where: { periodo }, data: { instantanea } });
      await this.bitacora.registrar(
        {
          accion: 'trimestral.recalculado',
          entidad: 'informes_trimestrales',
          entidadId: fila.id,
          despues: { periodo },
          actor,
        },
        tx,
      );
    });
  }

  // ───── Enviar y tomar conocimiento ─────

  async enviar(actor: Actor, periodo: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const fila = await tx.informeTrimestral.findUnique({ where: { periodo } });
      if (!fila) throw new ErrorNoEncontrado('El informe trimestral no existe');
      if (!puedeEnviarse(comoEstado(fila.estado))) {
        throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'El informe ya se envió');
      }
      const instantanea = esquemaInstantaneaTrimestral.parse(fila.instantanea);
      await tx.informeTrimestral.update({
        where: { periodo },
        data: { estado: 'enviado', enviadoEn: this.reloj.ahora(), enviadoPor: actor.usuarioId },
      });
      await this.bitacora.registrar(
        {
          accion: 'trimestral.enviado',
          entidad: 'informes_trimestrales',
          entidadId: fila.id,
          antes: { estado: 'borrador' },
          despues: { estado: 'enviado', periodo },
          actor,
        },
        tx,
      );
      const parrafos = [
        `La Jefatura de Auditoría Interna envió el informe trimestral de seguimiento del ${periodo}.`,
        `Resumen: ${String(instantanea.vencidos.total)} hallazgos vencidos, ${String(instantanea.reprogramacionesTercerNivel.length)} reprogramaciones de tercer nivel y ${String(instantanea.riesgosAsumidos.length)} riesgos asumidos.`,
        `Cuando lo conozca, registre el acta de la sesión en SIGAUD.`,
      ];
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe trimestral ${periodo} de Auditoría Interna`,
          parrafos,
          para: { roles: ['organo_aprobador'] },
          enlace: { texto: 'Leer el informe', ruta: `/trimestral/${periodo}` },
          claveDeduplicacion: `trimestral-enviado:${periodo}`,
        },
        tx,
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe trimestral ${periodo} de Auditoría Interna (para su información)`,
          parrafos: parrafos.slice(0, 2),
          para: { roles: ['gerencia'] },
          enlace: { texto: 'Leer el informe', ruta: `/trimestral/${periodo}` },
          claveDeduplicacion: `trimestral-enviado-gerencia:${periodo}`,
        },
        tx,
      );
    });
  }

  async tomarConocimiento(actor: Actor, periodo: string, acta: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const fila = await tx.informeTrimestral.findUnique({ where: { periodo } });
      if (!fila) throw new ErrorNoEncontrado('El informe trimestral no existe');
      if (!puedeConocerse(comoEstado(fila.estado))) {
        throw new ErrorDeConflicto(
          'TRANSICION_INVALIDA',
          'El órgano aprobador solo conoce un informe enviado',
        );
      }
      await tx.informeTrimestral.update({
        where: { periodo },
        data: { estado: 'conocido', actaOrgano: acta, conocidoEn: this.reloj.ahora() },
      });
      await this.bitacora.registrar(
        {
          accion: 'trimestral.conocido',
          entidad: 'informes_trimestrales',
          entidadId: fila.id,
          antes: { estado: 'enviado' },
          despues: { estado: 'conocido', acta, periodo },
          actor,
        },
        tx,
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe trimestral ${periodo}: el órgano aprobador lo conoció`,
          parrafos: [
            `El órgano aprobador registró el acta «${acta}» en que conoció el informe trimestral del ${periodo}.`,
          ],
          para: { roles: ['jefatura_auditoria'] },
          enlace: { texto: 'Ver el informe', ruta: `/trimestral/${periodo}` },
          claveDeduplicacion: `trimestral-conocido:${periodo}`,
        },
        tx,
      );
    });
  }

  // ───── La instantánea ─────

  /** Congela las cifras del trimestre: el plan, los indicadores, los vencidos, la escalada y los riesgos asumidos. */
  async armarInstantanea(periodo: string): Promise<InstantaneaTrimestral> {
    const { desde, hasta } = limitesDelPeriodo(periodo);
    const anio = Number(hasta.slice(0, 4));
    const mesDeCierre = Number(hasta.slice(5, 7));
    const inicio = new Date(`${desde}T00:00:00Z`);
    const fin = new Date(`${sumarDias(hasta, 1)}T00:00:00Z`);
    const [organizacion, auditoria] = await Promise.all([
      this.prisma.organizacion.findUniqueOrThrow({ where: { id: 1 }, select: { nombre: true } }),
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { organoAprobador: true },
      }),
    ]);

    const vencidos = await this.reportes.vencidos(ACTOR_DEL_SISTEMA);
    const plan = await this.prisma.planAuditoria.findFirst({
      where: { anio, eliminadoEn: null },
      select: { id: true, estado: true, numeroActaAprobacion: true },
    });
    const reportePlan = plan
      ? await this.reportes.paar(ACTOR_DEL_SISTEMA, anio, mesDeCierre)
      : null;
    const indicadoresDelPlan = plan ? await this.indicadores.listar(ACTOR_DEL_SISTEMA, anio) : [];
    const cambios = plan
      ? await this.prisma.cambioPlan.findMany({
          where: { planId: plan.id, faseBorrador: false, ocurridoEn: { gte: inicio, lt: fin } },
          orderBy: { secuencia: 'asc' },
          take: MAXIMO_FILAS,
        })
      : [];

    const [reprogramaciones, riesgos, descargos, fotas] = await Promise.all([
      this.prisma.reprogramacion.findMany({
        where: {
          nivel: 'gerencia',
          OR: [
            { solicitadoEn: { gte: inicio, lt: fin } },
            { decididoEn: { gte: inicio, lt: fin } },
          ],
        },
        include: { hallazgo: { include: { cargo: true, informe: true } } },
        take: MAXIMO_FILAS,
      }),
      this.prisma.riesgoAsumido.findMany({
        where: {
          OR: [
            { estado: { in: ['pendiente_gerencia', 'aprobado'] } },
            { decididoEn: { gte: inicio, lt: fin } },
            { conocidoEn: { gte: inicio, lt: fin } },
          ],
        },
        include: { hallazgo: { include: { cargo: true, informe: true } } },
        take: MAXIMO_FILAS,
      }),
      this.prisma.hallazgo.findMany({
        where: { estado: 'desestimado', eliminadoEn: null, cerradoEl: { gte: inicio, lt: fin } },
        include: { cargo: true, informe: true },
        take: MAXIMO_FILAS,
      }),
      this.fotografias(periodo),
    ]);

    const referencia = (h: {
      codigo: string;
      titulo: string;
      riesgo: string;
      cargo: { area: string };
      informe: { codigo: string };
    }) => ({
      codigo: h.codigo,
      informe: h.informe.codigo,
      titulo: h.titulo,
      area: h.cargo.area,
      riesgo: h.riesgo as 'alto' | 'medio' | 'bajo',
    });
    const dia = (fecha: Date | null): string | null =>
      fecha ? formatearFechaNegocio(fecha) : null;

    return {
      periodo,
      desde,
      hasta,
      generadoEn: this.reloj.ahora().toISOString(),
      organizacion: organizacion.nombre,
      organoAprobador: auditoria.organoAprobador,
      plan:
        plan && reportePlan
          ? {
              anio,
              estado: plan.estado,
              numeroActa: plan.numeroActaAprobacion,
              planificadas: reportePlan.avance.planificadas,
              ejecutadas: reportePlan.avance.ejecutadas,
              porcentaje: reportePlan.avance.porcentaje,
              meta: reportePlan.avance.meta,
              semaforo: reportePlan.avance.semaforo,
              solicitudesPendientes: reportePlan.solicitudes.length,
              obligatoriasSinTrabajo: reportePlan.obligatoriasSinTrabajo.filter(
                (u) => !u.justificada,
              ).length,
              cambios: cambios.map((cambio) => ({
                fecha: formatearFechaNegocio(cambio.ocurridoEn),
                accion: cambio.accion,
                objeto: cambio.objeto,
                motivo: cambio.motivo,
              })),
            }
          : null,
      indicadoresDelPlan: indicadoresDelPlan.map((i) => ({
        clave: i.clave,
        nombre: i.nombre,
        operador: i.operador,
        meta: i.meta,
        valor: i.valor,
        cumple: i.cumple,
        detalle: i.detalle,
      })),
      tablero: fotas,
      vencidos: {
        abiertos: vencidos.indicadores.abiertos,
        total: vencidos.indicadores.vencidos,
        alOrgano: vencidos.indicadores.alOrgano,
        riesgoAlto: vencidos.indicadores.riesgoAlto,
        filas: vencidos.vencidos.slice(0, MAXIMO_FILAS).map((fila) => ({
          codigo: fila.codigo,
          informe: fila.informe,
          titulo: fila.titulo,
          area: fila.area,
          riesgo: fila.riesgo,
          diasVencido: fila.diasVencido,
          reprogramaciones: fila.reprogramaciones,
        })),
      },
      reprogramacionesTercerNivel: reprogramaciones.map((r) => ({
        ...referencia(r.hallazgo),
        reprogramaciones: r.hallazgo.cantidadReprogramaciones,
        fechaCompromiso: dia(r.fechaNueva),
        estado: r.estado,
        decididaEn: dia(r.decididoEn),
      })),
      riesgosAsumidos: riesgos.map((r) => ({
        ...referencia(r.hallazgo),
        estado: r.estado,
        aprobadoEn: dia(r.decididoEn),
        conocidoEn: dia(r.conocidoEn),
        actaOrgano: r.actaOrgano,
      })),
      descargosAceptados: descargos.map((h) => ({ ...referencia(h), cerradoEl: dia(h.cerradoEl) })),
      conclusiones: [...vencidos.conclusiones, ...(reportePlan?.conclusiones ?? [])].slice(0, 12),
      recomendaciones: [...vencidos.recomendaciones, ...(reportePlan?.recomendaciones ?? [])].slice(
        0,
        12,
      ),
    };
  }

  /** Los indicadores del dashboard al cierre del trimestre y del anterior, de la fotografía mensual. */
  private async fotografias(periodo: string): Promise<InstantaneaTrimestral['tablero']> {
    const cierre = mesesDelPeriodo(periodo)[2];
    const anterior = mesesDelPeriodo(periodoAnterior(periodo))[2];
    const filas = await this.prisma.instantaneaIndicador.findMany({
      where: { periodo: { in: [cierre, anterior] }, alcance: 'todos' },
    });
    const claves = [...new Set(filas.map((fila) => fila.clave))].sort();
    return claves.map((clave) => ({
      clave,
      valor: filas.find((f) => f.clave === clave && f.periodo === cierre)?.valor ?? null,
      anterior: filas.find((f) => f.clave === clave && f.periodo === anterior)?.valor ?? null,
    }));
  }
}
