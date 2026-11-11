import type { TipoActividad } from '@sigaud/shared';

/**
 * Reglas de una actividad del PAAR (RF-12, RF-13, ADR-028). Son funciones puras: devuelven los campos
 * que incumplen la regla y el caso de uso decide cómo responder.
 */

export interface DatosActividad {
  readonly tipo: TipoActividad;
  readonly codigoUnidad: string | null;
  readonly solicitadaPor: string | null;
  readonly fechaSolicitud?: string | null;
}

/** Campo incumplido → código de validación que la interfaz traduce. */
export type CamposInvalidos = Readonly<Record<string, 'REQUERIDO' | 'NO_APLICA'>>;

/**
 * - Una actividad basada en riesgo nace de una unidad de la matriz: sin unidad no hay riesgo que cubrir.
 * - Una solicitud de la dirección debe decir quién la pidió (queda el rastro de por qué se auditó).
 * - Quién la pidió y cuándo solo tienen sentido en ese tipo: en los demás se rechazan (CA-01.9).
 * - Las normativas y las continuas pueden tener o no unidad.
 */
export function camposInvalidosDeActividad(datos: DatosActividad): CamposInvalidos {
  const invalidos: Record<string, 'REQUERIDO' | 'NO_APLICA'> = {};
  if (datos.tipo === 'basada_en_riesgo' && !datos.codigoUnidad)
    invalidos.codigoUnidad = 'REQUERIDO';
  if (datos.tipo === 'solicitud_direccion' && !datos.solicitadaPor?.trim()) {
    invalidos.solicitadaPor = 'REQUERIDO';
  }
  if (datos.tipo !== 'solicitud_direccion') {
    if (datos.solicitadaPor?.trim()) invalidos.solicitadaPor = 'NO_APLICA';
    if (datos.fechaSolicitud) invalidos.fechaSolicitud = 'NO_APLICA';
  }
  return invalidos;
}

const PREFIJO_POR_TIPO: Readonly<Record<TipoActividad, string>> = {
  basada_en_riesgo: 'A',
  normativa: 'N',
  continua: 'C',
  solicitud_direccion: 'S',
};

/**
 * Código de una actividad nueva dentro del plan: el de su unidad si está libre (como en el Excel,
 * «U4»); si no, el prefijo del tipo con el siguiente número libre («N4», «S1», «A2»).
 */
export function codigoParaActividad(
  datos: Pick<DatosActividad, 'tipo' | 'codigoUnidad'>,
  codigosUsados: ReadonlySet<string>,
): string {
  if (datos.codigoUnidad && !codigosUsados.has(datos.codigoUnidad)) return datos.codigoUnidad;
  const prefijo = PREFIJO_POR_TIPO[datos.tipo];
  for (let numero = 1; ; numero += 1) {
    const candidato = `${prefijo}${String(numero)}`;
    if (!codigosUsados.has(candidato)) return candidato;
  }
}
