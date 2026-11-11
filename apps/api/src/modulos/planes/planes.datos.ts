import type { Prisma } from '@prisma/client';
import {
  COLORES_NIVEL_RIESGO,
  ESTADOS_ACTIVIDAD,
  ESTADOS_PLAN,
  TIPOS_ACTIVIDAD,
  TIPOS_SOLICITUD_CAMBIO,
  nivelDePuntaje,
  puntajeDeRiesgo,
  type ActividadDelPlan,
  type ColorNivelRiesgo,
  type EstadoActividad,
  type EstadoPlan,
  type TipoActividad,
  type NivelConUmbral,
  type RespuestaUnidad,
  type UnidadDeRiesgo,
  type TipoSolicitudCambio,
} from '@sigaud/shared';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { puedeEditarse } from '../../dominio/plan.js';
import type { ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { lanzarRechazoPlan } from './planes.errores.js';

/** Metodología de riesgo vigente: lo que el PAAR lee de la configuración, sin guardar copias (ADR-027). */
export interface Metodologia {
  readonly tamano: number;
  readonly niveles: readonly (NivelConUmbral & { readonly color: ColorNivelRiesgo })[];
  /** Cuántos de los niveles más altos son de programación obligatoria (ADR-028). */
  readonly nivelesObligatorios: number;
}

function comoColor(color: string): ColorNivelRiesgo {
  return (COLORES_NIVEL_RIESGO as readonly string[]).includes(color)
    ? (color as ColorNivelRiesgo)
    : 'azul';
}

export async function cargarMetodologia(cliente: ClienteBaseDatos): Promise<Metodologia> {
  const [configuracion, niveles] = await Promise.all([
    cliente.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } }),
    cliente.nivelRiesgo.findMany({ orderBy: { desdePuntaje: 'asc' } }),
  ]);
  return {
    tamano: configuracion.tamanoEscala,
    niveles: niveles.map((nivel) => ({
      nombre: nivel.nombre,
      desdePuntaje: nivel.desdePuntaje,
      color: comoColor(nivel.color),
    })),
    nivelesObligatorios: configuracion.nivelesCoberturaObligatoria,
  };
}

/** El estado guardado, ya comprobado: la base de datos lo restringe con un CHECK, esto lo vuelve un tipo. */
export function comoEstadoPlan(estado: string): EstadoPlan {
  const conocido = ESTADOS_PLAN.find((candidato) => candidato === estado);
  if (!conocido) throw new Error(`Estado de plan desconocido: ${estado}`);
  return conocido;
}

export function comoTipoActividad(tipo: string): TipoActividad {
  const conocido = TIPOS_ACTIVIDAD.find((candidato) => candidato === tipo);
  if (!conocido) throw new Error(`Tipo de actividad desconocido: ${tipo}`);
  return conocido;
}

export function comoTipoSolicitud(tipo: string): TipoSolicitudCambio {
  const conocido = TIPOS_SOLICITUD_CAMBIO.find((candidato) => candidato === tipo);
  if (!conocido) throw new Error(`Tipo de solicitud desconocido: ${tipo}`);
  return conocido;
}

export function comoEstadoActividad(estado: string): EstadoActividad {
  const conocido = ESTADOS_ACTIVIDAD.find((candidato) => candidato === estado);
  if (!conocido) throw new Error(`Estado de actividad desconocido: ${estado}`);
  return conocido;
}

/**
 * El plan del año, solo si es un borrador (la edición directa solo existe en borrador, AGENTS regla 4).
 * Lanza 404 si no existe y `PLAN_BLOQUEADO` si ya está aprobado.
 */
export async function obtenerPlanEditable(tx: Prisma.TransactionClient, anio: number) {
  const plan = await tx.planAuditoria.findFirst({ where: { anio, eliminadoEn: null } });
  if (!plan) throw new ErrorNoEncontrado('El plan no existe');
  const rechazo = puedeEditarse(comoEstadoPlan(plan.estado));
  if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);
  return plan;
}

export type UnidadGuardada = Prisma.UnidadAuditableGetPayload<object>;

export function aUnidadDeRiesgo(unidad: UnidadGuardada): UnidadDeRiesgo {
  return {
    codigo: unidad.codigo,
    nombre: unidad.nombre,
    impacto: unidad.impacto,
    probabilidad: unidad.probabilidad,
    justificacionSinTrabajo: unidad.justificacionSinTrabajo,
  };
}

/**
 * Las actividades que cuentan para el plan: no eliminadas, no canceladas y que no estén a la espera de
 * que se apruebe su alta (una actividad pendiente no suma horas ni cubre un riesgo, CA-01.4).
 */
export const ACTIVIDAD_VIGENTE = {
  eliminadoEn: null,
  estado: { not: 'cancelada' },
  NOT: { solicitudPendiente: { is: { tipo: 'agregar' } } },
} satisfies Prisma.ActividadPlanWhereInput;

/** Las actividades que cuentan para el plan: las vigentes (no eliminadas) y no canceladas. */
export async function cargarActividadesVigentes(
  cliente: ClienteBaseDatos,
  planId: string,
): Promise<ActividadDelPlan[]> {
  const actividades = await cliente.actividadPlan.findMany({
    where: { planId, ...ACTIVIDAD_VIGENTE },
    select: { codigoUnidad: true, tipo: true, meses: true },
  });
  return actividades.map((actividad) => ({
    codigoUnidad: actividad.codigoUnidad,
    tipo: actividad.tipo,
    meses: actividad.meses,
  }));
}

/** Unidad con su puntaje y su nivel calculados con la metodología vigente (RF-11). */
export function presentarUnidad(unidad: UnidadGuardada, metodologia: Metodologia): RespuestaUnidad {
  const puntaje = puntajeDeRiesgo(unidad);
  const nivel = nivelDePuntaje(metodologia.niveles, puntaje);
  return {
    codigo: unidad.codigo,
    nombre: unidad.nombre,
    duenoProceso: unidad.duenoProceso,
    normativa: unidad.normativa,
    impacto: unidad.impacto,
    probabilidad: unidad.probabilidad,
    puntaje,
    nivel: nivel ? { nombre: nivel.nombre, color: nivel.color } : null,
    ultimaAuditoria: unidad.ultimaAuditoria,
    esNormativa: unidad.esNormativa,
    justificacion: unidad.justificacion,
    justificacionSinTrabajo: unidad.justificacionSinTrabajo,
  };
}
