import { z } from 'zod';
import { LONGITUD_MAXIMA_CONTRASENA, LONGITUD_MINIMA_CONTRASENA } from './autenticacion.js';

/**
 * Entradas del asistente de instalación (10 §3.4, 05 §4.1). Los nombres de roles de PostgreSQL se
 * restringen porque se usan en sentencias DDL, donde no se pueden pasar como parámetros.
 */
const esquemaIdentificadorSql = z
  .string()
  .regex(/^[a-z_][a-z0-9_]{2,62}$/, 'Use minúsculas, números y guion bajo (3 a 63 caracteres)');

export const MODOS_SSL = ['no', 'si', 'si_sin_verificar'] as const;

/** Conexión a PostgreSQL (paso 3). Con un superusuario el asistente puede crear la base y los roles. */
export const esquemaConexionBaseDatos = z.object({
  servidor: z.string().trim().min(1).max(255),
  puerto: z.number().int().min(1).max(65535).default(5432),
  baseDatos: esquemaIdentificadorSql,
  usuario: z.string().trim().min(1).max(63),
  contrasena: z.string().max(256).default(''),
  ssl: z.enum(MODOS_SSL).default('no'),
});
export type EntradaConexionBaseDatos = z.infer<typeof esquemaConexionBaseDatos>;

export const esquemaAplicarBaseDatos = z.object({
  conexion: esquemaConexionBaseDatos,
  /** Crear los roles `propietario` y `aplicacion`; exige un usuario con permiso para crear roles (04 §6). */
  crearRoles: z.boolean().default(true),
  nombreRolPropietario: esquemaIdentificadorSql.default('sigaud_propietario'),
  nombreRolAplicacion: esquemaIdentificadorSql.default('sigaud_aplicacion'),
});
export type EntradaAplicarBaseDatos = z.infer<typeof esquemaAplicarBaseDatos>;

export const esquemaOrganizacionInstalacion = z.object({
  nombre: z.string().trim().min(3).max(200),
  nombreCorto: z.string().trim().max(60).optional(),
  ruc: z
    .string()
    .trim()
    .regex(/^\d{13}$/, 'El RUC tiene 13 dígitos')
    .optional(),
  ciudad: z.string().trim().max(100).optional(),
  segmento: z.string().trim().max(20).optional(),
  siglaEnteControl: z.string().trim().min(2).max(20),
  nombreEnteControl: z.string().trim().max(200).optional(),
  zonaHoraria: z.string().trim().min(1).max(64).default('America/Guayaquil'),
});
export type EntradaOrganizacionInstalacion = z.infer<typeof esquemaOrganizacionInstalacion>;

/** Cuenta que se crea en el asistente: el Administrador (paso 6) o la Jefatura de Auditoría (paso 7). */
export const esquemaCuentaInstalacion = z.object({
  nombreUsuario: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9._-]{3,50}$/i,
      'Use letras, números, punto, guion o guion bajo (3 a 50 caracteres)',
    ),
  nombreCompleto: z.string().trim().min(3).max(150),
  correo: z.email().max(200),
  contrasena: z.string().min(LONGITUD_MINIMA_CONTRASENA).max(LONGITUD_MAXIMA_CONTRASENA),
});
export type EntradaCuentaInstalacion = z.infer<typeof esquemaCuentaInstalacion>;

export const esquemaSmtpInstalacion = z.object({
  servidor: z.string().trim().min(1).max(255),
  puerto: z.number().int().min(1).max(65535),
  /** `true` usa TLS desde el inicio de la conexión (normalmente el puerto 465). */
  tls: z.boolean().default(false),
  usuario: z.string().trim().max(200).optional(),
  contrasena: z.string().max(256).optional(),
  remitente: z.string().trim().min(3).max(200),
  /** Si se indica, se envía un correo de prueba a esta dirección. */
  correoPrueba: z.email().optional(),
});
export type EntradaSmtpInstalacion = z.infer<typeof esquemaSmtpInstalacion>;

export const esquemaNasInstalacion = z.object({
  /** Ruta raíz de los archivos: UNC en Windows (`\\NAS01\Auditoria`) o punto de montaje en Linux. */
  raiz: z.string().trim().min(1).max(500),
});

/** Paso opcional (8): se puede omitir enviando `{}` y configurarlo después como Administrador. */
export const esquemaOpcionalInstalacion = z.object({
  smtp: esquemaSmtpInstalacion.optional(),
  nas: esquemaNasInstalacion.optional(),
});
export type EntradaOpcionalInstalacion = z.infer<typeof esquemaOpcionalInstalacion>;

export const esquemaFinalizarInstalacion = z.object({
  /** Dirección con la que las personas abrirán SIGAUD, por ejemplo `https://auditoria.coac.local`. */
  urlPublica: z.url(),
});
export type EntradaFinalizarInstalacion = z.infer<typeof esquemaFinalizarInstalacion>;

export const PASOS_INSTALACION = [
  'base_datos',
  'organizacion',
  'administrador',
  'jefatura',
] as const;
export type PasoInstalacion = (typeof PASOS_INSTALACION)[number] | 'opcional';

export const ESTADOS_REQUISITO = ['ok', 'advertencia', 'error'] as const;
export const esquemaRequisito = z.object({
  clave: z.string(),
  estado: z.enum(ESTADOS_REQUISITO),
  detalle: z.string(),
});
export type Requisito = z.infer<typeof esquemaRequisito>;

/** Avance de la instalación de la base de datos, que se transmite por SSE (`GET /instalacion/progreso`). */
export const esquemaEventoProgreso = z.object({
  mensaje: z.string(),
  porcentaje: z.number().min(0).max(100),
  terminado: z.boolean().default(false),
  error: z.string().optional(),
  /** Código estable del error (por ejemplo `BASE_DATOS_EN_USO`) para que la interfaz lo traduzca. */
  codigoError: z.string().optional(),
});
export type EventoProgreso = z.infer<typeof esquemaEventoProgreso>;

/** `GET /instalacion/estado` (sin token): permite a la interfaz saber si debe mostrar el asistente. */
export const esquemaRespuestaEstadoInstalacion = z.object({
  bloqueado: z.boolean(),
  pasosCompletos: z.array(z.enum(PASOS_INSTALACION)),
});
export type RespuestaEstadoInstalacion = z.infer<typeof esquemaRespuestaEstadoInstalacion>;

/** Resultado de `POST /instalacion/base-datos/probar`; un fallo de conexión es `conectado: false`, no un error HTTP. */
export const esquemaRespuestaPruebaBaseDatos = z.object({
  conectado: z.boolean(),
  mensaje: z.string(),
  version: z.string().optional(),
  versionSoportada: z.boolean().optional(),
  /** Puede crear roles: con esto se ofrece crear `propietario` y `aplicacion`. */
  puedeCrearRoles: z.boolean().optional(),
  puedeCrearBaseDatos: z.boolean().optional(),
  existeBaseDatos: z.boolean().optional(),
  /** La base ya tiene tablas de SIGAUD: se continúa sin repetir lo ya aplicado. */
  tieneTablas: z.boolean().optional(),
  /** Diferencia entre el reloj del servidor de base de datos y el de SIGAUD, en segundos. */
  desfaseRelojSegundos: z.number().optional(),
  /** Códigos de advertencia que la interfaz traduce (`VERSION_POSTGRESQL_NO_SOPORTADA`, `RELOJ_DESFASADO`). */
  advertencias: z.array(z.string()),
});
export type RespuestaPruebaBaseDatos = z.infer<typeof esquemaRespuestaPruebaBaseDatos>;

/** Resultado de probar el correo o el almacenamiento en el paso opcional. */
export const esquemaResultadoPrueba = z.object({ ok: z.boolean(), mensaje: z.string() });
export type ResultadoPrueba = z.infer<typeof esquemaResultadoPrueba>;

export const esquemaRespuestaOpcional = z.object({
  smtp: esquemaResultadoPrueba.optional(),
  nas: esquemaResultadoPrueba.optional(),
});
export type RespuestaOpcional = z.infer<typeof esquemaRespuestaOpcional>;
