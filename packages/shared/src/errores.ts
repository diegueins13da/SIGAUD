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
  /** Asistente de instalación (10 §3.4): falta el token o no coincide. */
  TOKEN_INSTALACION_INVALIDO: 401,
  /** Ya existe `instalacion.bloqueo`: el asistente no vuelve a funcionar. */
  INSTALACION_BLOQUEADA: 409,
  /** Se pidió un paso del asistente antes de completar el anterior. */
  INSTALACION_INCOMPLETA: 409,
  /** Ya hay una operación del asistente en curso. */
  INSTALACION_EN_CURSO: 409,
} as const;

/** Reglas de negocio incumplidas: siempre responden con el estado HTTP 422. */
export const CODIGOS_ERROR_NEGOCIO = [
  'PLAN_VACIO',
  /** Aprobar un plan con unidades de los niveles de riesgo obligatorios sin actividad ni justificación (RF-25). */
  'COBERTURA_RIESGO_INCOMPLETA',
  /** Quitar una unidad de la matriz que todavía tiene actividades en el plan. */
  'UNIDAD_CON_ACTIVIDADES',
  'PLAN_BLOQUEADO',
  /** La actividad ya tiene una solicitud de cambio sin resolver (F-03). */
  'CAMBIO_PENDIENTE',
  /** La actividad ya se ejecutó o se canceló: no admite más cambios. */
  'ACTIVIDAD_CERRADA',
  'PLAN_ANIO_EXISTE',
  'ACTA_REQUERIDA',
  'MOTIVO_REQUERIDO',
  'INDEPENDENCIA_NO_DECLARADA',
  'INFORME_NO_LISTO',
  'INFORME_CON_ACTIVIDAD',
  /** El responsable ya registró plan o avance: el hallazgo de un informe emitido no se edita ni se elimina (RF-51). */
  'HALLAZGO_CON_ACTIVIDAD',
  'PAPEL_YA_REVISADO',
  'PLAZO_EXCEDIDO',
  'FECHA_NO_FUTURA',
  'EVIDENCIA_REQUERIDA',
  'EVIDENCIA_BLOQUEADA',
  'REPROGRAMACION_PENDIENTE',
  'INTEGRANTE_CON_HORAS',
  'CARGO_CON_HALLAZGOS',
  /** Las áreas que vienen del directorio no se eliminan; se apagan para hallazgos (ADR-090). */
  'CARGO_DEL_DIRECTORIO',
  /** La persona elegida como responsable o suplente no tiene una cuenta activa con correo. */
  'PERSONA_SIN_CUENTA_ACTIVA',
  /** La persona no pertenece a ningún área: no se activa hasta asignarle una (ADR-099). */
  'SIN_AREA_DE_PERTENENCIA',
  /** El rol Auditado lo tiene quien es responsable de un área o suplente: no se asigna a mano (ADR-099). */
  'ROL_AUDITADO_DERIVADO',
  /** El área ya tiene titular: el cambio se hace con «Cambiar titular», que avisa y traspasa los hallazgos. */
  'CARGO_CON_TITULAR',
  /** El área está apagada para hallazgos: no se le asignan hallazgos nuevos. */
  'AREA_NO_USA_HALLAZGOS',
  /** El jefe del área debe ser una cuenta activa con correo. */
  'JEFE_NO_VALIDO',
  /** La persona es titular de un área con hallazgos abiertos: hay que elegir quién la reemplaza. */
  'TIENE_RESPONSABILIDADES',
  /** El reemplazo no puede ser la misma persona que se da de baja. */
  /** Quien administra no puede desactivarse ni cambiarse el rol a sí mismo: se quedaría sin acceso. */
  'ACCION_SOBRE_SI_MISMO',
  /** Siempre debe quedar al menos un Administrador activo. */
  'ULTIMO_ADMINISTRADOR',
  /** La persona ya ingresó o dejó registros: se desactiva, no se elimina. */
  'USUARIO_CON_HISTORIAL',
  /** El rol indicado no existe. */
  'ROL_NO_EXISTE',
  /** El método de ingreso de la cuenta (directorio activo) no está habilitado. */
  'METODO_NO_HABILITADO',
  /** Ya hay un respaldo en curso. */
  'RESPALDO_EN_CURSO',
  /** No se encontró `pg_dump` o `pg_restore` en el servidor. */
  'RESPALDO_HERRAMIENTA_NO_ENCONTRADA',
  /** El respaldo no se pudo completar o no pasó la verificación. */
  'RESPALDO_FALLIDO',
  /** El archivo del respaldo ya no existe (lo borró la retención o alguien más). */
  'RESPALDO_NO_DISPONIBLE',
  /** Para cifrar los respaldos hace falta una frase de paso. */
  'RESPALDO_SIN_FRASE',
  /** La revisión de accesos debe decidir sobre todas las cuentas activas. */
  'REVISION_INCOMPLETA',
  /** Ya se certificó la revisión de accesos de este trimestre. */
  'REVISION_YA_CERTIFICADA',
  /** El informe trimestral de ese periodo ya existe o todavía no se puede generar. */
  'TRIMESTRAL_NO_DISPONIBLE',
  /** El archivo no se pudo leer como Excel ni como CSV, o no trae nada que importar. */
  'ARCHIVO_NO_LEGIBLE',
  'IMPORTACION_VACIA',
  /** Los seis roles base no se eliminan: solo se renombran. */
  'ROL_BASE_NO_ELIMINABLE',
  /** El rol tiene personas asignadas o es copia de una regla de alerta. */
  'ROL_EN_USO',
  /** La cuenta es de un directorio externo: su contraseña no se gestiona aquí. */
  'CUENTA_NO_LOCAL',
  /** Dejar sin cuentas locales ni autenticación externa habilitada bloquearía a todos. */
  'AUTENTICACION_SIN_METODO',
  /** El nombre del rol de copia de una regla de alerta no existe. */
  'ROL_COPIA_INVALIDO',
  /** La fecha final de la suplencia es anterior a la inicial. */
  'PERIODO_INVALIDO',
  /** El cargo ya tiene un suplente en parte de ese periodo (RF-62). */
  'SUPLENCIA_SOLAPADA',
  'NIVELES_RIESGO_INVALIDOS',
  'UN_ROL_POR_PERSONA',
  'TIPO_ARCHIVO_NO_PERMITIDO',
  'ARCHIVO_MUY_GRANDE',
  /** El contenido del archivo no corresponde a su extensión (por ejemplo, un programa renombrado a .pdf). */
  'CONTENIDO_NO_COINCIDE',
  /** El Administrador aún no configuró la carpeta de archivos (NAS) o el servicio no puede escribir en ella. */
  'ALMACENAMIENTO_NO_DISPONIBLE',
  'DOMINIO_URL_NO_PERMITIDO',
  'CONTRASENA_DEBIL',
  'TOKEN_RECUPERACION_INVALIDO',
  /** La base indicada ya la usa una instalación de SIGAUD en funcionamiento. */
  'BASE_DATOS_EN_USO',
  /** La cuenta viene del directorio activo: sus datos no se editan ni se eliminan en SIGAUD. */
  'CUENTA_DEL_DIRECTORIO',
  /** El directorio activo no está habilitado, así que no hay nada que sincronizar. */
  'DIRECTORIO_NO_HABILITADO',
  /** Ya hay una sincronización con el directorio en curso. */
  'SINCRONIZACION_EN_CURSO',
  /** Solo la Jefatura de Auditoría puede tener también el rol de auditora. */
  'DOBLE_ROL_REQUIERE_JEFATURA',
  /** Otra persona ya tiene los dos roles: solo puede haber una a la vez. */
  'DOBLE_ROL_YA_ASIGNADO',
  /** Un área sin responsable no recibe hallazgos (ADR-091). */
  'AREA_SIN_RESPONSABLE',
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
