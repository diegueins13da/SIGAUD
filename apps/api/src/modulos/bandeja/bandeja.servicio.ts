import { Inject, Injectable } from '@nestjs/common';
import type { ItemBandeja, RespuestaBandeja, TipoItemBandeja } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { ordenarBandeja, tonoDeFecha } from '../../dominio/bandeja.js';
import { periodoDe } from '../../dominio/trimestral.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/** Tope por consulta: la bandeja es una lista de trabajo, no un reporte. */
const MAXIMO_POR_CONSULTA = 200;
const DIAS_POR_VENCER_POR_DEFECTO = 15;

interface Contexto {
  readonly actor: Actor;
  readonly hoy: string;
  readonly diasPorVencer: number;
}

const dia = (fecha: Date | null): string | null => (fecha ? formatearFechaNegocio(fecha) : null);

/**
 * Bandeja «Por aprobar» (RF-72, 02 §6): todo lo que espera una decisión o una acción de quien consulta. No
 * guarda nada: cada consulta arma la lista con el estado actual de los casos, así nunca queda un pendiente
 * viejo. Lo que se decide por **dueño** (los hallazgos y los informes que levantó el auditor) se busca por la
 * persona; lo que se decide por **rol** (Jefatura, Gerencia, órgano aprobador), por el rol base; y lo del
 * área auditada, por los cargos que la persona ocupa hoy.
 */
@Injectable()
export class BandejaServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  async consultar(actor: Actor): Promise<RespuestaBandeja> {
    const regla = await this.prisma.reglaAlerta.findUnique({ where: { clave: 'por_vencer' } });
    const contexto: Contexto = {
      actor,
      hoy: formatearFechaNegocio(
        fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
      ),
      diasPorVencer: regla?.dias ?? DIAS_POR_VENCER_POR_DEFECTO,
    };
    const grupos = await Promise.all([
      this.delDueno(contexto),
      this.deLaJefatura(contexto),
      this.delRolDeDecision(contexto),
      this.delAreaAuditada(contexto),
    ]);
    const datos = ordenarBandeja(grupos.flat());
    return { datos, total: datos.length };
  }

  private item(
    contexto: Contexto,
    tipo: TipoItemBandeja,
    entidadId: string,
    referencia: string,
    descripcion: string,
    fecha: string | null,
    enlace: string,
  ): ItemBandeja {
    return {
      id: `${tipo}:${entidadId}`,
      tipo,
      referencia,
      descripcion,
      fecha,
      tono: tonoDeFecha(fecha, contexto.hoy, contexto.diasPorVencer),
      enlace,
    };
  }

  /** Hallazgos en un estado, con el informe emitido, para los tipos que solo cambian el filtro. */
  private async hallazgosEn(
    contexto: Contexto,
    tipo: TipoItemBandeja,
    estado: string,
    filtro: { levantadoPor?: string; cargoIds?: readonly string[]; entregableDevuelto?: boolean },
  ): Promise<ItemBandeja[]> {
    const filas = await this.prisma.hallazgo.findMany({
      where: {
        estado,
        eliminadoEn: null,
        informe: { estado: 'emitido', eliminadoEn: null },
        ...(filtro.levantadoPor === undefined ? {} : { levantadoPor: filtro.levantadoPor }),
        ...(filtro.cargoIds === undefined ? {} : { cargoId: { in: [...filtro.cargoIds] } }),
        ...(filtro.entregableDevuelto ? { entregable: { is: { estado: 'devuelto' } } } : {}),
      },
      select: { id: true, codigo: true, titulo: true, fechaCompromiso: true },
      orderBy: { codigo: 'asc' },
      take: MAXIMO_POR_CONSULTA,
    });
    return filas.map((fila) =>
      this.item(
        contexto,
        tipo,
        fila.id,
        fila.codigo,
        fila.titulo,
        dia(fila.fechaCompromiso),
        `/hallazgos/${fila.id}`,
      ),
    );
  }

  private async reprogramacionesEn(
    contexto: Contexto,
    nivel: 'auditor' | 'jefatura' | 'gerencia',
    filtro: { levantadoPor?: string },
  ): Promise<ItemBandeja[]> {
    const filas = await this.prisma.reprogramacion.findMany({
      where: {
        estado: 'pendiente',
        nivel,
        hallazgo: {
          eliminadoEn: null,
          informe: { estado: 'emitido', eliminadoEn: null },
          ...(filtro.levantadoPor === undefined ? {} : { levantadoPor: filtro.levantadoPor }),
        },
      },
      select: {
        id: true,
        fechaNueva: true,
        hallazgo: { select: { id: true, codigo: true, titulo: true } },
      },
      take: MAXIMO_POR_CONSULTA,
    });
    return filas.map((fila) =>
      this.item(
        contexto,
        'reprogramacion_por_decidir',
        fila.id,
        fila.hallazgo.codigo,
        fila.hallazgo.titulo,
        dia(fila.fechaNueva),
        `/hallazgos/${fila.hallazgo.id}`,
      ),
    );
  }

  /** Lo que el auditor decide porque es el dueño del hallazgo o del informe (también si es la Jefatura). */
  private async delDueno(contexto: Contexto): Promise<ItemBandeja[]> {
    const { actor } = contexto;
    if (actor.rolBase !== 'auditor' && actor.rolBase !== 'jefatura_auditoria') return [];
    const propio = { levantadoPor: actor.usuarioId };
    const limite = new Date(`${contexto.hoy}T00:00:00.000Z`);
    limite.setUTCDate(limite.getUTCDate() + contexto.diasPorVencer);
    const [planes, discrepancias, evidencias, reprogramaciones, verificaciones, informes] =
      await Promise.all([
        this.hallazgosEn(contexto, 'plan_por_aprobar', 'plan_por_aprobar_auditor', propio),
        this.hallazgosEn(contexto, 'discrepancia_por_decidir', 'discrepancia', propio),
        this.hallazgosEn(
          contexto,
          'evidencias_por_validar',
          'evidencia_por_validar_auditor',
          propio,
        ),
        this.reprogramacionesEn(contexto, 'auditor', propio),
        this.prisma.verificacionPosterior.findMany({
          where: {
            resultado: null,
            venceEl: { lte: limite },
            hallazgo: { eliminadoEn: null, levantadoPor: actor.usuarioId },
          },
          select: {
            id: true,
            venceEl: true,
            hallazgo: { select: { id: true, codigo: true, titulo: true } },
          },
          take: MAXIMO_POR_CONSULTA,
        }),
        this.prisma.informeAuditoria.findMany({
          where: {
            eliminadoEn: null,
            creadoPor: actor.usuarioId,
            estado: { in: ['borrador', 'devuelto'] },
          },
          select: {
            id: true,
            codigo: true,
            asunto: true,
            estado: true,
            reunionCierre: { select: { id: true } },
            _count: { select: { hallazgos: { where: { eliminadoEn: null } } } },
          },
          take: MAXIMO_POR_CONSULTA,
        }),
      ]);
    const deInformes = informes.flatMap((informe) => {
      const ruta = `/informes/${informe.id}`;
      if (informe.estado === 'devuelto') {
        return [
          this.item(
            contexto,
            'informe_devuelto',
            informe.id,
            informe.codigo,
            informe.asunto,
            null,
            ruta,
          ),
        ];
      }
      // Un borrador sin hallazgos todavía no tiene nada que cerrar con el área.
      return informe.reunionCierre === null && informe._count.hallazgos > 0
        ? [
            this.item(
              contexto,
              'reunion_cierre_pendiente',
              informe.id,
              informe.codigo,
              informe.asunto,
              null,
              ruta,
            ),
          ]
        : [];
    });
    return [
      ...planes,
      ...discrepancias,
      ...evidencias,
      ...reprogramaciones,
      ...verificaciones.map((fila) =>
        this.item(
          contexto,
          'verificacion_posterior',
          fila.id,
          fila.hallazgo.codigo,
          fila.hallazgo.titulo,
          dia(fila.venceEl),
          `/hallazgos/${fila.hallazgo.id}`,
        ),
      ),
      ...deInformes,
    ];
  }

  /** Lo que decide la Jefatura de Auditoría Interna por su rol (nadie aprueba lo propio: SoD). */
  private async deLaJefatura(contexto: Contexto): Promise<ItemBandeja[]> {
    const { actor } = contexto;
    if (actor.rolBase !== 'jefatura_auditoria') return [];
    const [
      planes,
      cierres,
      reprogramaciones,
      informes,
      solicitudes,
      programas,
      trimestrales,
      revision,
    ] = await Promise.all([
      this.hallazgosEn(contexto, 'plan_fuera_de_plazo', 'plan_por_aprobar_jefatura', {}),
      this.hallazgosEn(contexto, 'cierre_por_aprobar', 'evidencia_por_aprobar_jefatura', {}),
      this.reprogramacionesEn(contexto, 'jefatura', {}),
      this.prisma.informeAuditoria.findMany({
        where: { eliminadoEn: null, estado: 'en_revision', creadoPor: { not: actor.usuarioId } },
        select: { id: true, codigo: true, asunto: true },
        take: MAXIMO_POR_CONSULTA,
      }),
      this.prisma.solicitudCambioPlan.findMany({
        where: {
          estado: 'pendiente',
          solicitadoPor: { not: actor.usuarioId },
          plan: { eliminadoEn: null },
        },
        select: {
          id: true,
          tipo: true,
          motivo: true,
          plan: { select: { anio: true } },
          actividad: { select: { codigo: true, nombre: true } },
        },
        take: MAXIMO_POR_CONSULTA,
      }),
      this.prisma.actividadPlan.findMany({
        where: { estado: 'inicio_por_aprobar', eliminadoEn: null, plan: { eliminadoEn: null } },
        select: { id: true, codigo: true, nombre: true, plan: { select: { anio: true } } },
        take: MAXIMO_POR_CONSULTA,
      }),
      this.prisma.informeTrimestral.findMany({
        where: { estado: 'borrador' },
        select: { id: true, periodo: true },
        orderBy: { periodo: 'desc' },
      }),
      // La revisión de accesos del trimestre en curso: pendiente hasta que se certifica.
      this.prisma.revisionAcceso.findFirst({
        where: { periodo: periodoDe(contexto.hoy) },
        select: { id: true },
      }),
    ]);
    return [
      ...planes,
      ...cierres,
      ...reprogramaciones,
      ...informes.map((informe) =>
        this.item(
          contexto,
          'informe_por_emitir',
          informe.id,
          informe.codigo,
          informe.asunto,
          null,
          `/informes/${informe.id}`,
        ),
      ),
      ...solicitudes.map((solicitud) =>
        this.item(
          contexto,
          'solicitud_cambio_plan',
          solicitud.id,
          solicitud.actividad?.codigo ?? `PAAR ${String(solicitud.plan.anio)}`,
          solicitud.actividad?.nombre ?? solicitud.motivo,
          null,
          `/paar/${String(solicitud.plan.anio)}`,
        ),
      ),
      ...programas.map((actividad) =>
        this.item(
          contexto,
          'programa_por_aprobar',
          actividad.id,
          actividad.codigo,
          actividad.nombre,
          null,
          `/paar/${String(actividad.plan.anio)}`,
        ),
      ),
      ...trimestrales.map((informe) =>
        this.item(
          contexto,
          'trimestral_por_enviar',
          informe.id,
          informe.periodo,
          'Informe trimestral de seguimiento',
          null,
          `/trimestral/${informe.periodo}`,
        ),
      ),
      ...(revision
        ? []
        : [
            this.item(
              contexto,
              'revision_accesos_pendiente',
              periodoDe(contexto.hoy),
              periodoDe(contexto.hoy),
              'Revisión trimestral de accesos',
              null,
              '/revision-accesos',
            ),
          ]),
    ];
  }

  /** Gerencia (riesgos, reprogramaciones de 3.er nivel, acuses) y órgano aprobador (riesgos por conocer, acuses). */
  private async delRolDeDecision(contexto: Contexto): Promise<ItemBandeja[]> {
    const { actor } = contexto;
    if (actor.rolBase !== 'gerencia' && actor.rolBase !== 'organo_aprobador') return [];
    const destinatario = actor.rolBase === 'gerencia' ? 'gerencia' : 'organo_aprobador';
    const [propios, acuses, trimestrales] = await Promise.all([
      actor.rolBase === 'gerencia'
        ? Promise.all([
            this.hallazgosEn(contexto, 'riesgo_por_aprobar', 'riesgo_por_aprobar_gerencia', {}),
            this.reprogramacionesEn(contexto, 'gerencia', {}),
          ]).then((grupos) => grupos.flat())
        : this.riesgosPorConocer(contexto),
      this.prisma.distribucionInforme.findMany({
        where: {
          destinatario,
          acuseEn: null,
          informe: { estado: 'emitido', eliminadoEn: null },
        },
        select: { id: true, informe: { select: { id: true, codigo: true, asunto: true } } },
        take: MAXIMO_POR_CONSULTA,
      }),
      // Los informes trimestrales que el órgano aprobador todavía no conoce.
      actor.rolBase === 'organo_aprobador'
        ? this.prisma.informeTrimestral.findMany({
            where: { estado: 'enviado' },
            select: { id: true, periodo: true },
            orderBy: { periodo: 'desc' },
          })
        : Promise.resolve([]),
    ]);
    return [
      ...propios,
      ...trimestrales.map((informe) =>
        this.item(
          contexto,
          'trimestral_por_conocer',
          informe.id,
          informe.periodo,
          'Informe trimestral de seguimiento',
          null,
          `/trimestral/${informe.periodo}`,
        ),
      ),
      ...acuses.map((fila) =>
        this.item(
          contexto,
          'acuse_pendiente',
          fila.id,
          fila.informe.codigo,
          fila.informe.asunto,
          null,
          `/informes/${fila.informe.id}`,
        ),
      ),
    ];
  }

  /** Riesgos que la Gerencia aprobó y el órgano aprobador todavía no conoce (RF-44). */
  private async riesgosPorConocer(contexto: Contexto): Promise<ItemBandeja[]> {
    const filas = await this.prisma.riesgoAsumido.findMany({
      where: { estado: 'aprobado', hallazgo: { eliminadoEn: null } },
      select: { id: true, hallazgo: { select: { id: true, codigo: true, titulo: true } } },
      take: MAXIMO_POR_CONSULTA,
    });
    return filas.map((fila) =>
      this.item(
        contexto,
        'riesgo_por_conocer',
        fila.id,
        fila.hallazgo.codigo,
        fila.hallazgo.titulo,
        null,
        `/hallazgos/${fila.hallazgo.id}`,
      ),
    );
  }

  /** Lo que el área auditada debe hacer: responder, corregir el plan o las evidencias y contestar la encuesta. */
  private async delAreaAuditada(contexto: Contexto): Promise<ItemBandeja[]> {
    const { actor } = contexto;
    if (actor.rolBase !== 'auditado') return [];
    const cargoIds = await this.alcance.cargosDelActor(actor);
    if (cargoIds.length === 0) return [];
    const [porResponder, planesDevueltos, evidenciasDevueltas, encuestas] = await Promise.all([
      this.hallazgosEn(contexto, 'hallazgo_por_responder', 'esperando_respuesta', { cargoIds }),
      this.hallazgosEn(contexto, 'plan_devuelto', 'plan_devuelto', { cargoIds }),
      this.hallazgosEn(contexto, 'evidencias_devueltas', 'en_curso', {
        cargoIds,
        entregableDevuelto: true,
      }),
      this.prisma.encuesta.findMany({
        where: {
          cargoId: { in: cargoIds },
          respondidaEn: null,
          informe: { estado: 'emitido', eliminadoEn: null },
        },
        select: { id: true, informe: { select: { id: true, codigo: true, asunto: true } } },
        take: MAXIMO_POR_CONSULTA,
      }),
    ]);
    return [
      ...porResponder,
      ...planesDevueltos,
      ...evidenciasDevueltas,
      ...encuestas.map((encuesta) =>
        this.item(
          contexto,
          'encuesta_pendiente',
          encuesta.id,
          encuesta.informe.codigo,
          encuesta.informe.asunto,
          null,
          `/informes/${encuesta.informe.id}/encuesta`,
        ),
      ),
    ];
  }
}
