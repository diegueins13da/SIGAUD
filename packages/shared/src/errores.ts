import { z } from 'zod';

/**
 * Códigos de error estables de la API (05 §2–3). La interfaz los traduce al texto que ve la
 * persona; el mensaje de la API solo sirve para los registros y la depuración.
 */

/** Errores técnicos y su estado HTTP. */
export const ERRORES_TECNICOS = {
  ERROR_VALIDACION: 400,
  NO_AUTENTICADO: 401,
  CREDENCIALES_INVALIDAS: 401,
  DOBLE_FACTOR_REQUERIDO: 401,
  CODIGO_DOBLE_FACTOR_INVALIDO: 401,
  PROHIBIDO: 403,
  VIOLACION_SEGREGACION: 403,
  CSRF_INVALIDO: 403,
  REAUTENTICACION_REQUERIDA: 403,
  NO_ENCONTRADO: 404,
  CUENTA_BLOQUEADA: 423,
  TRANSICION_INVALIDA: 409,
  CONFLICTO_VERSION: 409,
  DUPLICADO: 409,
  LIMITE_EXCEDIDO: 429,
  ERROR_INTERNO: 500,
  NO_INSTALADO: 503,
  ACTUALIZACION_REQUERIDA: 503,
} as const;

/** Reglas de negocio incumplidas: siempre responden con el estado HTTP 422. */
export const CODIGOS_ERROR_NEGOCIO = [
  'PLAN_VACIO',
  'PLAN_BLOQUEADO',
  'PLAN_ANIO_EXISTE',
  'ACTA_REQUERIDA',
  'MOTIVO_REQUERIDO',
  'INDEPENDENCIA_NO_DECLARADA',
  'INFORME_NO_LISTO',
  'INFORME_CON_ACTIVIDAD',
  'PAPEL_YA_REVISADO',
  'PLAZO_EXCEDIDO',
  'FECHA_NO_FUTURA',
  'EVIDENCIA_REQUERIDA',
  'EVIDENCIA_BLOQUEADA',
  'REPROGRAMACION_PENDIENTE',
  'INTEGRANTE_CON_HORAS',
  'CARGO_CON_HALLAZGOS',
  'NIVELES_RIESGO_INVALIDOS',
  'UN_ROL_POR_PERSONA',
  'TIPO_ARCHIVO_NO_PERMITIDO',
  'ARCHIVO_MUY_GRANDE',
  'DOMINIO_URL_NO_PERMITIDO',
  'CONTRASENA_DEBIL',
  'TOKEN_RECUPERACION_INVALIDO',
] as const;

export type CodigoErrorTecnico = keyof typeof ERRORES_TECNICOS;
export type CodigoErrorNegocio = (typeof CODIGOS_ERROR_NEGOCIO)[number];
export type CodigoError = CodigoErrorTecnico | CodigoErrorNegocio;

export const ESTADO_HTTP_ERROR_NEGOCIO = 422;

/** Estado HTTP que corresponde a un código de error. */
export function estadoHttpDe(codigo: CodigoError): number {
  if (codigo in ERRORES_TECNICOS) return ERRORES_TECNICOS[codigo as CodigoErrorTecnico];
  return ESTADO_HTTP_ERROR_NEGOCIO;
}

export function esErrorDeNegocio(codigo: string): codigo is CodigoErrorNegocio {
  return (CODIGOS_ERROR_NEGOCIO as readonly string[]).includes(codigo);
}

/** Forma del cuerpo de una respuesta de error (05 §2). */
export const esquemaRespuestaError = z.object({
  error: z.object({
    codigo: z.string(),
    mensaje: z.string(),
    detalles: z.record(z.string(), z.unknown()).optional(),
    /** Errores de validación por campo, por ejemplo `{ fechaPropuesta: 'FUERA_DE_PLAZO' }`. */
    campos: z.record(z.string(), z.string()).optional(),
  }),
});
export type RespuestaError = z.infer<typeof esquemaRespuestaError>;
