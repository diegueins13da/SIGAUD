import { z } from 'zod';

/** Largo mínimo de una contraseña local (08 §1). */
export const LONGITUD_MINIMA_CONTRASENA = 12;
export const LONGITUD_MAXIMA_CONTRASENA = 256;

export const esquemaIngreso = z.object({
  nombreUsuario: z.string().trim().min(1).max(100),
  contrasena: z.string().min(1).max(LONGITUD_MAXIMA_CONTRASENA),
});
export type EntradaIngreso = z.infer<typeof esquemaIngreso>;

/** Código de seis dígitos de la aplicación autenticadora, o un código de recuperación. */
export const esquemaCodigoDobleFactor = z.object({
  codigo: z.string().trim().min(6).max(32),
});
export type EntradaCodigoDobleFactor = z.infer<typeof esquemaCodigoDobleFactor>;

export const esquemaOlvidoContrasena = z.object({
  /** Nombre de usuario o correo de la cuenta. */
  identificador: z.string().trim().min(3).max(200),
});

export const esquemaRestablecerContrasena = z.object({
  token: z.string().min(20).max(200),
  contrasenaNueva: z.string().min(LONGITUD_MINIMA_CONTRASENA).max(LONGITUD_MAXIMA_CONTRASENA),
});
export type EntradaRestablecerContrasena = z.infer<typeof esquemaRestablecerContrasena>;

/** Reautenticación para acciones sensibles: la contraseña o un código del doble factor (08 §3). */
export const esquemaReautenticacion = z.union([
  z.object({ contrasena: z.string().min(1).max(LONGITUD_MAXIMA_CONTRASENA) }),
  esquemaCodigoDobleFactor,
]);

/** Quién debe usar el doble factor (08 §1). */
export const POLITICAS_DOBLE_FACTOR = [
  'todos',
  'roles_auditoria_y_administrador',
  'opcional',
] as const;
export type PoliticaDobleFactor = (typeof POLITICAS_DOBLE_FACTOR)[number];

/**
 * Configuración de autenticación que el Administrador guarda en `configuracion_sistema`
 * (clave `autenticacion`). Cada campo tiene su valor por defecto (RF-01, RF-04).
 */
/** Directorio activo (RF-02): LDAPS o StartTLS, búsqueda con una cuenta de servicio y *bind* con la credencial de la persona. */
export const esquemaConfiguracionLdap = z.object({
  habilitado: z.boolean().default(false),
  /** `ldaps://dc.cooperativa.local:636`, o `ldap://…:389` con `starttls`. */
  url: z
    .string()
    .trim()
    .max(300)
    .regex(/^(ldaps?:\/\/[^\s/]+(:\d{1,5})?)?$/, 'Use ldaps://servidor:636 o ldap://servidor:389')
    .default(''),
  /** Cifra la conexión `ldap://` con StartTLS (con `ldaps://` ya va cifrada). */
  starttls: z.boolean().default(false),
  baseBusqueda: z.string().trim().max(300).default(''),
  /** Cómo se busca a la persona; `{usuario}` se reemplaza por lo que escribió, ya escapado. */
  filtroUsuario: z.string().trim().max(300).default('(sAMAccountName={usuario})'),
  /** Qué objetos del directorio son personas; la sincronización trae a todas las que cumplen este filtro. */
  filtroPersonas: z
    .string()
    .trim()
    .max(300)
    .default('(&(objectCategory=person)(objectClass=user))'),
  /** Cada cuántos minutos la sincronización trae las personas del directorio (5 minutos a una semana). */
  minutosSincronizacion: z.number().int().min(5).max(10_080).default(60),
  cuentaServicioDn: z.string().trim().max(300).default(''),
  /** Validar el certificado del servidor; solo se desactiva en una prueba, nunca en producción. */
  verificarCertificado: z.boolean().default(true),
});
export type ConfiguracionLdap = z.infer<typeof esquemaConfiguracionLdap>;

/**
 * Configuración de autenticación que el Administrador guarda en `configuracion_sistema`
 * (clave `autenticacion`). Cada campo tiene su valor por defecto (RF-01, RF-04). La contraseña de la cuenta de
 * servicio de LDAP no va aquí: se guarda cifrada aparte.
 */
export const esquemaConfiguracionAutenticacion = z.object({
  cuentasLocales: z.boolean().default(true),
  ldap: esquemaConfiguracionLdap.default(esquemaConfiguracionLdap.parse({})),
  politicaDobleFactor: z.enum(POLITICAS_DOBLE_FACTOR).default('roles_auditoria_y_administrador'),
  /** Minutos sin actividad antes de cerrar la sesión (RF-04). */
  inactividadMinutos: z.number().int().min(5).max(480).default(30),
});
export type ConfiguracionAutenticacion = z.infer<typeof esquemaConfiguracionAutenticacion>;

/** Datos de la persona que ve la interfaz tras iniciar sesión (05 §4.2, `GET /autenticacion/sesion`). */
export const esquemaRespuestaSesion = z.object({
  usuario: z.object({
    id: z.string(),
    nombreUsuario: z.string(),
    nombreCompleto: z.string(),
    correo: z.string().nullable(),
  }),
  rol: z.string(),
  nombreRol: z.string(),
  permisos: z.array(z.string()),
  tokenCsrf: z.string(),
  organizacion: z.object({
    nombre: z.string(),
    nombreCorto: z.string().nullable(),
    siglaEnteControl: z.string(),
    /** Si la cooperativa guardó un logo: la barra lateral lo muestra. */
    tieneLogo: z.boolean(),
  }),
  dobleFactor: z.object({ activo: z.boolean(), requerido: z.boolean() }),
});
export type RespuestaSesion = z.infer<typeof esquemaRespuestaSesion>;
