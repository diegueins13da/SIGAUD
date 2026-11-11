/**
 * Meses y periodos del cronograma del PAAR (RF-12, RF-14). Convierte el texto con que se escribe un
 * periodo en el Excel («Mar–may», «Ene–feb y jul», «Semestral») en los meses que se marcan en el
 * cronograma, y a la inversa. Lo usan la API, la interfaz y, más adelante, la importación de Excel.
 */

export const MESES_DEL_ANIO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const NOMBRES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

/** Nombre corto en minúsculas del mes (1 a 12): «mar». */
export function nombreCortoDelMes(mes: number): string {
  return NOMBRES_CORTOS[mes - 1] ?? '';
}

/** Mes ordenado y sin repetir; descarta lo que no sea un mes entre 1 y 12. */
export function normalizarMeses(meses: readonly number[]): number[] {
  return [...new Set(meses)]
    .filter((mes) => Number.isInteger(mes) && mes >= 1 && mes <= 12)
    .sort((a, b) => a - b);
}

function inicial(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Texto corto de los meses, como se escribe en el Excel: «Mar–may», «Ene–feb y jul», «Jun y dic»,
 * «Todo el año». Las rachas de meses seguidos se resumen con un guion largo.
 */
export function describirMeses(meses: readonly number[]): string {
  const ordenados = normalizarMeses(meses);
  if (ordenados.length === 0) return 'Sin meses';
  if (ordenados.length === 12) return 'Todo el año';

  const rachas: [number, number][] = [];
  for (const mes of ordenados) {
    const ultima = rachas.at(-1);
    if (ultima?.[1] === mes - 1) ultima[1] = mes;
    else rachas.push([mes, mes]);
  }
  const partes = rachas.map(([desde, hasta]) =>
    desde === hasta
      ? nombreCortoDelMes(desde)
      : `${nombreCortoDelMes(desde)}–${nombreCortoDelMes(hasta)}`,
  );
  const texto =
    partes.length === 1
      ? (partes[0] ?? '')
      : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1] ?? ''}`;
  return inicial(texto);
}

// Alternancia de nombres de mes fijos, sin repeticiones anidadas: no hay riesgo de retroceso excesivo.
const PATRON_MES =
  // eslint-disable-next-line security/detect-unsafe-regex
  /\b(ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)\b/g;

/** Periodicidades que se entienden por su nombre y los meses en que se entrega (cierre de cada periodo). */
const PERIODICIDADES: readonly [RegExp, readonly number[]][] = [
  [/\bmensual(es)?\b/, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
  [/\bbimestral(es)?\b/, [2, 4, 6, 8, 10, 12]],
  [/\btrimestral(es)?\b/, [3, 6, 9, 12]],
  [/\bcuatrimestral(es)?\b/, [4, 8, 12]],
  [/\bsemestral(es)?\b/, [6, 12]],
];

export interface PeriodoAnalizado {
  readonly meses: number[];
  /** `false` si el texto no permite saber los meses («Según calendario SEPS», «Anual»): hay que marcarlos a mano. */
  readonly reconocido: boolean;
}

function numeroDeMes(texto: string): number {
  const base = texto.startsWith('set') ? 'sep' : texto.slice(0, 3);
  return NOMBRES_CORTOS.indexOf(base as (typeof NOMBRES_CORTOS)[number]) + 1;
}

/**
 * Entiende el texto de un periodo (RF-14):
 * - «Todo el año» → los 12 meses;
 * - meses sueltos y rachas, con o sin año: «Oct», «Mar–may», «Ene–feb y jul», «noviembre a enero»
 *   (una racha puede cruzar el fin de año);
 * - periodicidades: mensual, bimestral, trimestral, cuatrimestral y semestral;
 * - cualquier otro texto («Según calendario SEPS», «Anual») no se reconoce y no marca ningún mes.
 */
export function analizarPeriodo(texto: string): PeriodoAnalizado {
  const limpio = texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (/\btodo el ano\b/.test(limpio)) return { meses: [...MESES_DEL_ANIO], reconocido: true };

  const coincidencias = [...limpio.matchAll(PATRON_MES)];
  if (coincidencias.length > 0) {
    const meses = new Set<number>();
    coincidencias.forEach((coincidencia, indice) => {
      const mes = numeroDeMes(coincidencia[1] ?? '');
      meses.add(mes);
      const siguiente = coincidencias[indice + 1];
      if (!siguiente) return;
      const entre = limpio
        .slice(coincidencia.index + coincidencia[0].length, siguiente.index)
        .replaceAll(/[\s.]/g, '');
      if (['-', '–', '—', 'a', 'al', 'hasta'].includes(entre)) {
        // Una racha: del mes al siguiente, dando la vuelta al año si hace falta («nov–feb»).
        const fin = numeroDeMes(siguiente[1] ?? '');
        for (let actual = mes; actual !== fin; actual = (actual % 12) + 1) meses.add(actual);
      }
    });
    return { meses: normalizarMeses([...meses]), reconocido: true };
  }

  for (const [patron, meses] of PERIODICIDADES) {
    if (patron.test(limpio)) return { meses: [...meses], reconocido: true };
  }
  return { meses: [], reconocido: false };
}
