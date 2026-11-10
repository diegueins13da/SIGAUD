/**
 * Reglas puras de la metodología de riesgo (RF-92, CA-13.1). Las usan la API, para rechazar una
 * configuración inválida, y la interfaz, para avisar antes de enviar y dibujar la vista previa.
 */

export const TAMANOS_ESCALA = [3, 4, 5] as const;
export type TamanoEscala = (typeof TAMANOS_ESCALA)[number];

export interface PuntoEscala {
  readonly valor: number;
  readonly nombre: string;
  readonly criterio: string;
}

export interface NivelConUmbral {
  readonly nombre: string;
  readonly desdePuntaje: number;
}

/** Puntaje máximo posible: impacto × probabilidad en la esquina de la matriz (n²). */
export function puntajeMaximo(tamano: number): number {
  return tamano * tamano;
}

/** Códigos de problema de la escala; la interfaz los traduce. */
export type ProblemaEscala =
  'TAMANO_NO_SOPORTADO' | 'PUNTOS_IMPACTO_INCOMPLETOS' | 'PUNTOS_PROBABILIDAD_INCOMPLETOS';

function puntosCompletos(puntos: readonly PuntoEscala[], tamano: number): boolean {
  const valores = [...puntos.map((punto) => punto.valor)].sort((a, b) => a - b);
  return valores.length === tamano && valores.every((valor, indice) => valor === indice + 1);
}

/** La escala debe ser de 3, 4 o 5 y traer exactamente los puntos 1…n de cada eje. */
export function validarEscala(entrada: {
  tamano: number;
  impacto: readonly PuntoEscala[];
  probabilidad: readonly PuntoEscala[];
}): ProblemaEscala[] {
  const problemas: ProblemaEscala[] = [];
  if (!(TAMANOS_ESCALA as readonly number[]).includes(entrada.tamano)) {
    return ['TAMANO_NO_SOPORTADO'];
  }
  if (!puntosCompletos(entrada.impacto, entrada.tamano))
    problemas.push('PUNTOS_IMPACTO_INCOMPLETOS');
  if (!puntosCompletos(entrada.probabilidad, entrada.tamano)) {
    problemas.push('PUNTOS_PROBABILIDAD_INCOMPLETOS');
  }
  return problemas;
}

/** Códigos de problema de los niveles; la interfaz los traduce. */
export type ProblemaNiveles =
  | 'SIN_NIVELES'
  | 'UMBRAL_REPETIDO'
  | 'UMBRAL_FUERA_DE_RANGO'
  | 'FALTA_UMBRAL_INICIAL'
  | 'NOMBRE_REPETIDO';

/**
 * Los umbrales son el puntaje desde el cual empieza cada nivel. Deben ser distintos, estar entre 1 y n²
 * y uno debe empezar en 1: así todo puntaje posible cae en algún nivel (CA-13.1).
 */
export function validarNiveles(
  tamano: number,
  niveles: readonly NivelConUmbral[],
): ProblemaNiveles[] {
  if (niveles.length === 0) return ['SIN_NIVELES'];
  const problemas = new Set<ProblemaNiveles>();
  const maximo = puntajeMaximo(tamano);
  const umbrales = niveles.map((nivel) => nivel.desdePuntaje);
  if (new Set(umbrales).size !== umbrales.length) problemas.add('UMBRAL_REPETIDO');
  if (umbrales.some((umbral) => !Number.isInteger(umbral) || umbral < 1 || umbral > maximo)) {
    problemas.add('UMBRAL_FUERA_DE_RANGO');
  }
  if (!umbrales.includes(1)) problemas.add('FALTA_UMBRAL_INICIAL');
  const nombres = niveles.map((nivel) => nivel.nombre.trim().toLowerCase());
  if (new Set(nombres).size !== nombres.length) problemas.add('NOMBRE_REPETIDO');
  return [...problemas];
}

/** El nivel que corresponde a un puntaje: el de mayor umbral que no lo supere. */
export function nivelDePuntaje<T extends NivelConUmbral>(
  niveles: readonly T[],
  puntaje: number,
): T | undefined {
  return [...niveles]
    .sort((a, b) => b.desdePuntaje - a.desdePuntaje)
    .find((nivel) => nivel.desdePuntaje <= puntaje);
}
