import { nivelDePuntaje, type NivelConUmbral } from './metodologia.js';

/**
 * Reglas del enfoque híbrido PAA + PAAR (ADR-028). El plan combina un cronograma anual con trabajos
 * que piden la norma, la dirección o la operación (el PAA tradicional) y una priorización basada en la
 * matriz de riesgos (el PAAR): las unidades de mayor riesgo deben programarse primero. Son funciones
 * puras para que la API las aplique al aprobar y la interfaz las muestre mientras se arma el plan.
 */

export interface UnidadDeRiesgo {
  readonly codigo: string;
  readonly nombre: string;
  readonly impacto: number;
  readonly probabilidad: number;
  /** Por qué la unidad puede quedar sin trabajo este año (RF-25); vacía si no se ha escrito. */
  readonly justificacionSinTrabajo: string;
}

export interface ActividadDelPlan {
  /** Unidad de la matriz que audita; `null` en las normativas, continuas y solicitudes sin unidad. */
  readonly codigoUnidad: string | null;
  readonly tipo: string;
  /** Meses de ejecución, de 1 a 12. */
  readonly meses: readonly number[];
}

/** Puntaje de riesgo de una unidad: impacto × probabilidad (RF-11). */
export function puntajeDeRiesgo(unidad: Pick<UnidadDeRiesgo, 'impacto' | 'probabilidad'>): number {
  return unidad.impacto * unidad.probabilidad;
}

/**
 * Los niveles cuya programación es obligatoria: los `cantidad` de mayor umbral (parámetro
 * `niveles_cobertura_obligatoria` de la configuración; por defecto los dos más altos).
 */
export function nivelesObligatorios<T extends NivelConUmbral>(
  niveles: readonly T[],
  cantidad: number,
): T[] {
  return [...niveles]
    .sort((a, b) => b.desdePuntaje - a.desdePuntaje)
    .slice(0, Math.max(0, cantidad));
}

export interface UnidadClasificada {
  readonly codigo: string;
  readonly nombre: string;
  readonly puntaje: number;
  readonly nivel: string | undefined;
  readonly justificacionSinTrabajo: string;
}

export interface ResultadoCobertura {
  /** Unidades de los niveles obligatorios, de mayor a menor puntaje. */
  readonly obligatorias: UnidadClasificada[];
  /** Las obligatorias que no tienen ninguna actividad en el plan. */
  readonly sinActividad: UnidadClasificada[];
  /** De las anteriores, las que además no explican por qué (bloquean la aprobación). */
  readonly sinJustificar: UnidadClasificada[];
}

/**
 * ¿Están programadas las unidades que más riesgo tienen? Una unidad obligatoria sin actividad puede
 * quedar fuera del año solo si trae una justificación escrita (la aprobación exige que no haya
 * `sinJustificar`). Con una sola actividad, de cualquier tipo, la unidad se considera cubierta.
 */
export function evaluarCobertura(
  unidades: readonly UnidadDeRiesgo[],
  actividades: readonly ActividadDelPlan[],
  niveles: readonly NivelConUmbral[],
  cantidadNivelesObligatorios: number,
): ResultadoCobertura {
  const obligatorios = new Set(
    nivelesObligatorios(niveles, cantidadNivelesObligatorios).map((nivel) => nivel.nombre),
  );
  const conActividad = new Set(
    actividades.map((actividad) => actividad.codigoUnidad).filter((codigo) => codigo !== null),
  );

  const obligatorias = unidades
    .map((unidad): UnidadClasificada => {
      const puntaje = puntajeDeRiesgo(unidad);
      return {
        codigo: unidad.codigo,
        nombre: unidad.nombre,
        puntaje,
        nivel: nivelDePuntaje(niveles, puntaje)?.nombre,
        justificacionSinTrabajo: unidad.justificacionSinTrabajo.trim(),
      };
    })
    .filter((unidad) => unidad.nivel !== undefined && obligatorios.has(unidad.nivel))
    .sort((a, b) => b.puntaje - a.puntaje || a.codigo.localeCompare(b.codigo));

  const sinActividad = obligatorias.filter((unidad) => !conActividad.has(unidad.codigo));
  return {
    obligatorias,
    sinActividad,
    sinJustificar: sinActividad.filter((unidad) => unidad.justificacionSinTrabajo === ''),
  };
}

export interface ActividadAnterior {
  readonly codigoUnidad: string;
  readonly puntaje: number;
  readonly mesInicio: number;
}

export interface AdvertenciaDeOrden {
  readonly codigoUnidad: string;
  readonly puntaje: number;
  readonly mesInicio: number;
  /** Trabajos de unidades de menor riesgo que empiezan antes que este. */
  readonly anteriores: ActividadAnterior[];
}

/**
 * Orden sugerido (no obligatorio): avisa cuando una unidad de menor riesgo se programa para empezar
 * antes que una de mayor riesgo. Compara el mes de inicio de los trabajos basados en riesgo; los
 * normativos, continuos y las solicitudes de la dirección tienen su propia fecha y no entran.
 */
export function evaluarOrden(
  unidades: readonly UnidadDeRiesgo[],
  actividades: readonly ActividadDelPlan[],
): AdvertenciaDeOrden[] {
  const puntajes = new Map(unidades.map((unidad) => [unidad.codigo, puntajeDeRiesgo(unidad)]));
  const trabajos: ActividadAnterior[] = actividades.flatMap((actividad) => {
    const puntaje =
      actividad.codigoUnidad === null ? undefined : puntajes.get(actividad.codigoUnidad);
    if (
      actividad.tipo !== 'basada_en_riesgo' ||
      actividad.codigoUnidad === null ||
      puntaje === undefined ||
      actividad.meses.length === 0
    ) {
      return [];
    }
    return [
      { codigoUnidad: actividad.codigoUnidad, puntaje, mesInicio: Math.min(...actividad.meses) },
    ];
  });

  return trabajos
    .map((trabajo): AdvertenciaDeOrden => ({
      ...trabajo,
      anteriores: trabajos
        .filter((otro) => otro.puntaje < trabajo.puntaje && otro.mesInicio < trabajo.mesInicio)
        .sort((a, b) => a.mesInicio - b.mesInicio || b.puntaje - a.puntaje),
    }))
    .filter((advertencia) => advertencia.anteriores.length > 0)
    .sort((a, b) => b.puntaje - a.puntaje || a.mesInicio - b.mesInicio);
}

export interface UnidadEnElRanking extends UnidadClasificada {
  /** Primer mes en que empieza algún trabajo de la unidad; `null` si no está programada. */
  readonly mesInicio: number | null;
}

/** Las unidades de mayor a menor riesgo, con el mes en que empieza su primer trabajo. */
export function ordenSugerido(
  unidades: readonly UnidadDeRiesgo[],
  actividades: readonly ActividadDelPlan[],
  niveles: readonly NivelConUmbral[],
): UnidadEnElRanking[] {
  return unidades
    .map((unidad): UnidadEnElRanking => {
      const meses = actividades
        .filter((actividad) => actividad.codigoUnidad === unidad.codigo)
        .flatMap((actividad) => actividad.meses);
      const puntaje = puntajeDeRiesgo(unidad);
      return {
        codigo: unidad.codigo,
        nombre: unidad.nombre,
        puntaje,
        nivel: nivelDePuntaje(niveles, puntaje)?.nombre,
        justificacionSinTrabajo: unidad.justificacionSinTrabajo.trim(),
        mesInicio: meses.length > 0 ? Math.min(...meses) : null,
      };
    })
    .sort((a, b) => b.puntaje - a.puntaje || a.codigo.localeCompare(b.codigo));
}
