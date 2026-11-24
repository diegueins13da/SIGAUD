import { sumarDias } from './indicadores.js';

/**
 * Reglas de los cargos, sus titulares y sus suplencias (RF-60 a RF-63, F-09 y F-10). Funciones puras, con pruebas:
 * el servicio las usa antes de tocar la base de datos.
 */

/**
 * Hasta cuándo queda el titular que se va: el día anterior al que empieza el nuevo, sin quedar antes de su propio
 * inicio (un cambio con fecha anterior a su llegada lo deja un solo día, no con un periodo invertido).
 */
export function hastaDelTitularAnterior(desdeDelNuevo: string, desdeDelAnterior: string): string {
  const dia = sumarDias(desdeDelNuevo, -1);
  return dia < desdeDelAnterior ? desdeDelAnterior : dia;
}

export interface Periodo {
  /** `AAAA-MM-DD`, inclusive. */
  readonly desde: string;
  /** `AAAA-MM-DD`, inclusive. */
  readonly hasta: string;
}

export const periodoEsValido = (periodo: Periodo): boolean => periodo.desde <= periodo.hasta;

/** Dos suplencias se solapan si comparten algún día: un cargo tiene un suplente por periodo (RF-62). */
export function periodosSeSolapan(a: Periodo, b: Periodo): boolean {
  return a.desde <= b.hasta && b.desde <= a.hasta;
}

/** Un cargo con hallazgos (abiertos o no) no se elimina: se edita o se le cambia el titular (RF-63). */
export const puedeEliminarseElCargo = (hallazgos: number): boolean => hallazgos === 0;

/** Nombre de un área sin mayúsculas, tildes ni espacios sobrantes, para compararla con otra. */
export const claveDeArea = (nombre: string): string =>
  nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Una sugerencia del catálogo ya está cubierta si existe un cargo con su nombre o con el nombre habitual de su
 * puesto (por ejemplo «Contador General» cubre la sugerencia «Contabilidad»): no se vuelve a ofrecer.
 */
export function sugerenciaYaExiste(
  areasDeLosCargos: readonly string[],
  sugerencia: { readonly nombre: string; readonly denominacion: string },
): boolean {
  const existentes = new Set(areasDeLosCargos.map(claveDeArea));
  return (
    existentes.has(claveDeArea(sugerencia.nombre)) ||
    existentes.has(claveDeArea(sugerencia.denominacion))
  );
}

/** Estado de una suplencia respecto de hoy. */
export type EstadoDeSuplencia = 'vigente' | 'proxima' | 'vencida';

export function estadoDeLaSuplencia(periodo: Periodo, hoy: string): EstadoDeSuplencia {
  if (periodo.hasta < hoy) return 'vencida';
  return periodo.desde > hoy ? 'proxima' : 'vigente';
}

/** Días que sirve el enlace de confirmación del traspaso (05 §4.7). */
export const DIAS_DE_VIGENCIA_DEL_TRASPASO = 15;
