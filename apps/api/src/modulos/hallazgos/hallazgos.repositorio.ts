import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ESTADOS_HALLAZGO_CERRADO,
  ESTADOS_HALLAZGO_CON_PLAZO,
  ESTADOS_HALLAZGO_SIN_PLAN,
  type AlertaHallazgo,
  type ConsultaHallazgos,
  type RespuestaAccesoEvidencia,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { veLosPapeles } from '../informes/informes.presentacion.js';

/** Cuántas aperturas de evidencias se entregan en el panel: las más recientes. */
const LIMITE_ACCESOS = 200;

const RELACIONES_RESUMEN = {
  informe: { select: { id: true, codigo: true, estado: true } },
  cargo: { select: { id: true, area: true } },
  // La propuesta de riesgo asumido vigente: de ella depende qué puede decidir la Gerencia y el órgano. Se ordena
  // por estado (alfabético deja `rechazado` al final) y luego por fecha, así la vigente va primero aunque dos
  // propuestas compartan la hora.
  riesgosAsumidos: {
    orderBy: [{ estado: 'asc' }, { solicitadoEn: 'desc' }],
    take: 1,
    select: { estado: true },
  },
  entregable: { select: { estado: true } },
  verificacionPosterior: { select: { resultado: true } },
  // La solicitud de reprogramación sin resolver: de su nivel depende quién puede decidirla.
  reprogramaciones: {
    where: { estado: 'pendiente' },
    select: { nivel: true, estado: true },
    take: 1,
  },
} satisfies Prisma.HallazgoInclude;

const RELACIONES_DETALLE = {
  ...RELACIONES_RESUMEN,
  reincidenciaDe: { select: { id: true, codigo: true } },
  // El plan vigente primero: `reemplazado` queda al final por orden alfabético, aunque compartan la hora.
  planesAccion: { orderBy: [{ estado: 'asc' }, { enviadoEn: 'desc' }] },
  entregable: {
    include: {
      evidencias: {
        where: { eliminadoEn: null },
        orderBy: [{ nombreBase: 'asc' }, { version: 'asc' }],
      },
    },
  },
  reprogramaciones: { orderBy: { fechaOrigen: 'asc' } },
  riesgosAsumidos: { orderBy: [{ estado: 'asc' }, { solicitadoEn: 'desc' }] },
  verificacionPosterior: { include: { hallazgoNuevo: { select: { id: true, codigo: true } } } },
  eventos: { orderBy: { ocurridoEn: 'asc' } },
} satisfies Prisma.HallazgoInclude;

export type HallazgoResumen = Prisma.HallazgoGetPayload<{ include: typeof RELACIONES_RESUMEN }>;
export type HallazgoDetalle = Prisma.HallazgoGetPayload<{ include: typeof RELACIONES_DETALLE }>;

/**
 * Lo que hace falta para presentar un hallazgo: «hoy» de la cooperativa, los días de aviso y los plazos
 * máximos (alertas y plazo de la respuesta), y las áreas de las que la persona es titular o suplente.
 */
export interface ContextoAlertas {
  readonly hoy: string;
  readonly diasPorVencer: number;
  readonly plazos: { readonly alto: number; readonly medio: number; readonly bajo: number };
  readonly cargosDelActor: ReadonlySet<string>;
}

/**
 * Acceso a los hallazgos. Toda consulta recibe el `Actor` y le aplica su alcance por fila: quien
 * no tiene alcance sobre un hallazgo recibe "no encontrado", sin saber si existe (08 §3).
 */
@Injectable()
export class HallazgosRepositorio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  async contextoAlertas(actor: Actor): Promise<ContextoAlertas> {
    const configuracion = await this.prisma.configuracionAuditoria.findUniqueOrThrow({
      where: { id: 1 },
      select: {
        diasPorVencer: true,
        plazoDiasAlto: true,
        plazoDiasMedio: true,
        plazoDiasBajo: true,
      },
    });
    const hoy = fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria);
    return {
      hoy: formatearFechaNegocio(hoy),
      diasPorVencer: configuracion.diasPorVencer,
      plazos: {
        alto: configuracion.plazoDiasAlto,
        medio: configuracion.plazoDiasMedio,
        bajo: configuracion.plazoDiasBajo,
      },
      // Solo el auditado responde por un área; al resto no le hace falta saberlo.
      cargosDelActor:
        actor.rolBase === 'auditado'
          ? new Set(await this.alcance.cargosDelActor(actor))
          : new Set<string>(),
    };
  }

  async listar(
    actor: Actor,
    consulta: ConsultaHallazgos,
    contexto: ContextoAlertas,
  ): Promise<{ filas: HallazgoResumen[]; total: number }> {
    const donde: Prisma.HallazgoWhereInput = {
      AND: [await this.alcance.filtroHallazgos(actor), filtrosDe(consulta, contexto)],
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.hallazgo.count({ where: donde }),
      this.prisma.hallazgo.findMany({
        where: donde,
        include: RELACIONES_RESUMEN,
        orderBy: [{ fechaCompromiso: { sort: 'asc', nulls: 'last' } }, { codigo: 'asc' }],
        skip: (consulta.pagina - 1) * consulta.tamanoPagina,
        take: consulta.tamanoPagina,
      }),
    ]);
    return { filas, total };
  }

  /** Todo lo que cumple el filtro, sin paginar: para la exportación. */
  async listarTodos(
    actor: Actor,
    consulta: ConsultaHallazgos,
    contexto: ContextoAlertas,
  ): Promise<HallazgoResumen[]> {
    return this.prisma.hallazgo.findMany({
      where: { AND: [await this.alcance.filtroHallazgos(actor), filtrosDe(consulta, contexto)] },
      include: RELACIONES_RESUMEN,
      orderBy: [{ codigo: 'asc' }],
    });
  }

  /**
   * Las aperturas de las evidencias del hallazgo, de la más reciente a la más antigua (RF-46, RF-52). Quien no
   * ve el hallazgo recibe «no encontrado»; quien lo ve pero no es del equipo de auditoría, una lista vacía.
   */
  async accesosAEvidencias(actor: Actor, id: string): Promise<RespuestaAccesoEvidencia[]> {
    const hallazgo = await this.obtener(actor, id);
    if (!veLosPapeles(actor)) return [];
    // Se incluyen las evidencias quitadas: sus aperturas ya ocurrieron y el rastro no se borra.
    const evidencias = await this.prisma.evidencia.findMany({
      where: { entregable: { hallazgoId: hallazgo.id } },
      select: { id: true, nombreMostrado: true, version: true },
    });
    const porId = new Map(evidencias.map((evidencia) => [evidencia.id, evidencia]));
    const accesos = await this.prisma.accesoEvidencia.findMany({
      where: { evidenciaId: { in: [...porId.keys()] } },
      orderBy: { ocurridoEn: 'desc' },
      take: LIMITE_ACCESOS,
    });
    const usuarios = await this.prisma.usuario.findMany({
      where: { id: { in: [...new Set(accesos.map((acceso) => acceso.usuarioId))] } },
      select: { id: true, nombreCompleto: true },
    });
    const nombres = new Map(usuarios.map((usuario) => [usuario.id, usuario.nombreCompleto]));
    return accesos.flatMap((acceso) => {
      const evidencia = porId.get(acceso.evidenciaId);
      if (!evidencia) return [];
      return [
        {
          id: acceso.id.toString(),
          evidencia: {
            id: evidencia.id,
            nombre: evidencia.nombreMostrado,
            version: evidencia.version,
          },
          usuario: nombres.get(acceso.usuarioId) ?? 'Usuario',
          ocurridoEn: acceso.ocurridoEn.toISOString(),
          ip: acceso.ip,
        },
      ];
    });
  }

  async obtener(actor: Actor, id: string): Promise<HallazgoDetalle> {
    const hallazgo = await this.prisma.hallazgo.findFirst({
      where: { AND: [{ id }, await this.alcance.filtroHallazgos(actor)] },
      include: RELACIONES_DETALLE,
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    return hallazgo;
  }
}

const sumarDias = (fecha: string, dias: number): Date =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000);

/** El filtro por alerta en términos de la base de datos; es la misma regla que `alertaDeHallazgo`. */
function filtroDeAlerta(
  alerta: AlertaHallazgo,
  { hoy, diasPorVencer }: ContextoAlertas,
): Prisma.HallazgoWhereInput {
  const hoyFecha = sumarDias(hoy, 0);
  const limite = sumarDias(hoy, diasPorVencer);
  const conPlazo: Prisma.HallazgoWhereInput = {
    estado: { in: [...ESTADOS_HALLAZGO_CON_PLAZO] },
  };
  switch (alerta) {
    case 'sin_plan':
      return { estado: { in: [...ESTADOS_HALLAZGO_SIN_PLAN] } };
    case 'cerrado':
      return { estado: { in: [...ESTADOS_HALLAZGO_CERRADO] } };
    case 'vencido':
      return { ...conPlazo, fechaCompromiso: { lt: hoyFecha } };
    case 'por_vencer':
      return { ...conPlazo, fechaCompromiso: { gte: hoyFecha, lte: limite } };
    case 'en_plazo':
      return { ...conPlazo, fechaCompromiso: { gt: limite } };
  }
}

function filtrosDe(
  consulta: ConsultaHallazgos,
  contexto: ContextoAlertas,
): Prisma.HallazgoWhereInput {
  return {
    // La alerta va aparte para que no pise al filtro por estado si se piden los dos.
    AND: [
      {
        ...(consulta.estado ? { estado: { in: consulta.estado } } : {}),
        ...(consulta.origen ? { origen: consulta.origen } : {}),
        ...(consulta.informeId ? { informeId: consulta.informeId } : {}),
        ...(consulta.cargoId ? { cargoId: consulta.cargoId } : {}),
        ...(consulta.riesgo ? { riesgo: consulta.riesgo } : {}),
      },
      consulta.alerta ? filtroDeAlerta(consulta.alerta, contexto) : {},
    ],
  };
}
