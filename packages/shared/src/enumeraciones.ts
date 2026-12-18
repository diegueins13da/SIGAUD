/**
 * Enumeraciones de negocio como uniones de textos (07 §5). Los valores coinciden con los CHECK de la
 * base de datos (migración `restricciones_y_triggers`); una prueba de integración lo verifica.
 * La lista completa de valores está en `md/docs/13_VOCABULARIO.md` §3.
 */

export const CLAVES_ROL_BASE = [
  'usuario',
  'auditor',
  'jefatura_auditoria',
  'auditado',
  'gerencia',
  'organo_aprobador',
  'administrador',
] as const;
export type ClaveRolBase = (typeof CLAVES_ROL_BASE)[number];

export const ORIGENES_AUTENTICACION = ['local', 'ldap'] as const;
export type OrigenAutenticacion = (typeof ORIGENES_AUTENTICACION)[number];

// ── Configuración ──
export const COLORES_NIVEL_RIESGO = [
  'verde',
  'amarillo',
  'naranja',
  'rojo',
  'morado',
  'azul',
] as const;
export type ColorNivelRiesgo = (typeof COLORES_NIVEL_RIESGO)[number];

export const EJES_ESCALA_RIESGO = ['impacto', 'probabilidad'] as const;
export type EjeEscalaRiesgo = (typeof EJES_ESCALA_RIESGO)[number];

export const OPERADORES_INDICADOR = ['>=', '<='] as const;
export type OperadorIndicador = (typeof OPERADORES_INDICADOR)[number];

export const TIPOS_INDICADOR = ['automatico', 'manual'] as const;
export type TipoIndicador = (typeof TIPOS_INDICADOR)[number];

export const CLAVES_INDICADOR_AUTOMATICO = [
  'cumplimiento',
  'cobertura',
  'normativas_a_tiempo',
  'informes_30_dias',
  'recomendaciones_en_plazo',
  'desviacion_horas',
] as const;
export type ClaveIndicadorAutomatico = (typeof CLAVES_INDICADOR_AUTOMATICO)[number];

export const CLAVES_REGLA_ALERTA = [
  'informe_emitido',
  'sin_plan_despues_de',
  'por_vencer',
  'vencido',
  'escalamiento_vencido',
  'cambio_titular',
  'solicitud_aprobacion',
  'resumen_semanal',
] as const;
export type ClaveReglaAlerta = (typeof CLAVES_REGLA_ALERTA)[number];

export const DECISIONES_REVISION_ACCESO = ['mantener', 'revocar'] as const;
export type DecisionRevisionAcceso = (typeof DECISIONES_REVISION_ACCESO)[number];

// ── PAAR ──
export const ESTADOS_PLAN = ['borrador', 'aprobado', 'enviado'] as const;
export type EstadoPlan = (typeof ESTADOS_PLAN)[number];

export const TIPOS_ACTIVIDAD = [
  'basada_en_riesgo',
  'normativa',
  'continua',
  'solicitud_direccion',
] as const;
export type TipoActividad = (typeof TIPOS_ACTIVIDAD)[number];

export const ESTADOS_ACTIVIDAD = [
  'planificada',
  'inicio_por_aprobar',
  'en_ejecucion',
  'reprogramada',
  'ejecutada',
  'cancelada',
] as const;
export type EstadoActividad = (typeof ESTADOS_ACTIVIDAD)[number];

export const TIPOS_SOLICITUD_CAMBIO = ['agregar', 'modificar', 'reprogramar', 'cancelar'] as const;
export type TipoSolicitudCambio = (typeof TIPOS_SOLICITUD_CAMBIO)[number];

export const ESTADOS_SOLICITUD_CAMBIO = ['pendiente', 'aprobada', 'rechazada', 'aplicada'] as const;
export type EstadoSolicitudCambio = (typeof ESTADOS_SOLICITUD_CAMBIO)[number];

export const TIPOS_IMPORTACION = ['plan_completo', 'actividades_plan'] as const;
export type TipoImportacion = (typeof TIPOS_IMPORTACION)[number];

// ── Informes ──
/**
 * Tipo de auditoría del informe: Informática (INF) o Interna (INT). No restringe quién lo crea:
 * cualquier auditor puede crear los dos (Q-09).
 */
export const ORIGENES_INFORME = ['INF', 'INT'] as const;
export type OrigenInforme = (typeof ORIGENES_INFORME)[number];

export const ESTADOS_INFORME = ['borrador', 'en_revision', 'devuelto', 'emitido'] as const;
export type EstadoInforme = (typeof ESTADOS_INFORME)[number];

/** Dónde está el contenido de un papel de trabajo o de una evidencia. */
export const TIPOS_ADJUNTO = ['nas', 'sharepoint'] as const;
export type TipoAdjunto = (typeof TIPOS_ADJUNTO)[number];

export const DESTINATARIOS_DISTRIBUCION = ['gerencia', 'organo_aprobador'] as const;
export type DestinatarioDistribucion = (typeof DESTINATARIOS_DISTRIBUCION)[number];

export const ESTADOS_INFORME_TRIMESTRAL = ['borrador', 'enviado', 'conocido'] as const;
export type EstadoInformeTrimestral = (typeof ESTADOS_INFORME_TRIMESTRAL)[number];

// ── Hallazgos ──
export const RIESGOS_HALLAZGO = ['alto', 'medio', 'bajo'] as const;
export type RiesgoHallazgo = (typeof RIESGOS_HALLAZGO)[number];

export const ESTADOS_HALLAZGO = [
  'esperando_respuesta',
  'plan_por_aprobar_auditor',
  'plan_por_aprobar_jefatura',
  'plan_devuelto',
  'discrepancia',
  'riesgo_por_aprobar_gerencia',
  'en_curso',
  'evidencia_por_validar_auditor',
  'evidencia_por_aprobar_jefatura',
  'completado',
  'riesgo_asumido',
  'desestimado',
] as const;
export type EstadoHallazgo = (typeof ESTADOS_HALLAZGO)[number];

/** Estados en los que el hallazgo ya no requiere seguimiento. */
export const ESTADOS_HALLAZGO_CERRADO = ['completado', 'riesgo_asumido', 'desestimado'] as const;

export const ESTADOS_ENTREGABLE = [
  'en_preparacion',
  'enviado',
  'devuelto',
  'pendiente_jefatura',
  'aprobado',
] as const;
export type EstadoEntregable = (typeof ESTADOS_ENTREGABLE)[number];

/** Respuesta del auditado a un hallazgo: acepta con un plan, discrepa o propone asumir el riesgo. */
export const POSTURAS_AUDITADO = ['acepta', 'discrepa', 'asume_riesgo'] as const;
export type PosturaAuditado = (typeof POSTURAS_AUDITADO)[number];

export const ESTADOS_PLAN_ACCION = [
  'pendiente_auditor',
  'pendiente_jefatura',
  'aprobado',
  'devuelto',
  'discrepancia_abierta',
  'discrepancia_aceptada',
  'reemplazado',
] as const;
export type EstadoPlanAccion = (typeof ESTADOS_PLAN_ACCION)[number];

export const ESTADOS_RIESGO_ASUMIDO = [
  'pendiente_gerencia',
  'aprobado',
  'rechazado',
  'conocido',
] as const;
export type EstadoRiesgoAsumido = (typeof ESTADOS_RIESGO_ASUMIDO)[number];

export const NIVELES_REPROGRAMACION = ['auditor', 'jefatura', 'gerencia'] as const;
export type NivelReprogramacion = (typeof NIVELES_REPROGRAMACION)[number];

export const ESTADOS_REPROGRAMACION = ['pendiente', 'aprobada', 'rechazada'] as const;
export type EstadoReprogramacion = (typeof ESTADOS_REPROGRAMACION)[number];

export const RESULTADOS_VERIFICACION = ['confirmada', 'reincidente'] as const;
export type ResultadoVerificacion = (typeof RESULTADOS_VERIFICACION)[number];

// ── Archivos y correo ──
export const ALMACENAMIENTOS_ARCHIVO = ['nas', 'bd'] as const;
export type AlmacenamientoArchivo = (typeof ALMACENAMIENTOS_ARCHIVO)[number];

export const ESTADOS_MENSAJE_SALIDA = ['pendiente', 'enviado', 'fallido'] as const;
export type EstadoMensajeSalida = (typeof ESTADOS_MENSAJE_SALIDA)[number];
