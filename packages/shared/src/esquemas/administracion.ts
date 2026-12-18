import { z } from 'zod';
import {
  POLITICAS_DOBLE_FACTOR,
  esquemaConfiguracionAutenticacion,
  esquemaConfiguracionLdap,
} from './autenticacion.js';

const texto = (maximo: number) => z.string().trim().min(1).max(maximo);

/** Un nombre de persona no lleva etiquetas HTML: se rechaza en vez de guardarlo y mostrarlo literal (ADR-075). */
const nombrePersona = z
  .string()
  .trim()
  .min(3)
  .max(150)
  .refine((valor) => !/[<>]/.test(valor), { error: 'El nombre no puede contener < ni >' });

// ───── Usuarios (RF-100, SoD-1) ─────

export const esquemaCrearUsuario = z.object({
  nombreUsuario: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9._-]{3,50}$/i,
      'Use letras, números, punto, guion o guion bajo (3 a 50 caracteres)',
    ),
  nombreCompleto: nombrePersona,
  correo: z.email().max(200),
  /**
   * Clave del rol. Cada persona tiene un solo rol (SoD-1). Por defecto, Usuario. El rol Auditado no se elige:
   * lo tiene quien es responsable de un área o suplente (ADR-099).
   */
  rol: texto(60).default('usuario'),
  requiereDobleFactor: z.boolean().optional(),
  /** Área a la que pertenece la persona: obligatoria para toda persona (ADR-099). */
  areaPertenenciaId: z.uuid(),
  /**
   * Área (cargo) de la que la persona queda como responsable desde hoy: solo si el área aún no tiene responsable.
   */
  cargoId: z.uuid().optional(),
  /** Área del catálogo que aún no es un cargo: se crea y la persona queda como su titular (ADR-072). */
  areaSugeridaId: z.uuid().optional(),
  /** Los mismos datos que trae el directorio activo: obligatorios en una cuenta local (ADR-098). */
  cargo: texto(150),
  telefono: texto(30),
  oficina: texto(150),
});
export type EntradaCrearUsuario = z.infer<typeof esquemaCrearUsuario>;

export const esquemaActualizarUsuario = z.object({
  nombreCompleto: nombrePersona.optional(),
  correo: z.email().max(200).optional(),
  rol: texto(60).optional(),
  /** Área a la que pertenece la persona (ADR-099). */
  areaPertenenciaId: z.uuid().optional(),
  requiereDobleFactor: z.boolean().optional(),
  /** Suma esta área (sin titular) a las que ya representa; quitar o reemplazar un titular se hace desde Áreas. */
  cargoId: z.uuid().optional(),
  /** Área del catálogo que aún no es un cargo: se crea y la persona queda como su titular (ADR-072). */
  areaSugeridaId: z.uuid().optional(),
  /** Datos de la cuenta local que trae el directorio (ADR-098); las cuentas del directorio no se editan aquí. */
  cargo: texto(150).optional(),
  telefono: texto(30).optional(),
  oficina: texto(150).optional(),
  /** Solo para la Jefatura de Auditoría: también es auditora (una sola persona a la vez, si la cooperativa lo permite). */
  auditorAdicional: z.boolean().optional(),
  version: z.number().int(),
});
export type EntradaActualizarUsuario = z.infer<typeof esquemaActualizarUsuario>;

export const esquemaMotivoAdministracion = z.object({ motivo: texto(500) });
export type EntradaMotivoAdministracion = z.infer<typeof esquemaMotivoAdministracion>;

/** Quién reemplaza a la persona en un área de la que es titular. */

/**
 * Desactivar o eliminar a una persona: el motivo y, por cada área de la que es titular, quién la reemplaza. El área con
 * hallazgos abiertos exige reemplazo; sin hallazgos puede quedar sin titular (ADR-070).
 */
export const esquemaBajaUsuario = z.object({
  motivo: texto(500),
});
export type EntradaBajaUsuario = z.infer<typeof esquemaBajaUsuario>;
export type EntradaBajaUsuarioCliente = z.input<typeof esquemaBajaUsuario>;

/** Lo que una persona tiene a su cargo hoy: lo que hay que resolver antes de darla de baja. */
export const esquemaRespuestaResponsabilidades = z.object({
  areas: z.array(
    z.object({
      cargoId: z.string(),
      area: z.string(),
      hallazgosAbiertos: z.number().int(),
      /** Con hallazgos abiertos el reemplazo es obligatorio. */
      obligatorio: z.boolean(),
    }),
  ),
  /** Suplencias vigentes o próximas: se terminan al dar de baja a la persona. */
  suplencias: z.number().int(),
});
export type RespuestaResponsabilidades = z.infer<typeof esquemaRespuestaResponsabilidades>;

export const esquemaRespuestaUsuario = z.object({
  id: z.string(),
  nombreUsuario: z.string(),
  nombreCompleto: z.string(),
  correo: z.string().nullable(),
  origenAutenticacion: z.string(),
  rol: z.object({ clave: z.string(), nombre: z.string(), claveBase: z.string().nullable() }),
  activo: z.boolean(),
  /** Área a la que pertenece la persona (ADR-099). */
  areaPertenencia: z.object({ id: z.string(), area: z.string() }).nullable(),
  bloqueado: z.boolean(),
  /** La persona ya registró su aplicación de códigos. */
  dobleFactorInscrito: z.boolean(),
  requiereDobleFactor: z.boolean(),
  /** Jefatura de Auditoría que también es auditora (ADR-085). */
  auditorAdicional: z.boolean(),
  /** Todavía no definió su contraseña: el enlace de invitación sigue pendiente. */
  sinContrasena: z.boolean(),
  ultimoIngresoEn: z.string().nullable(),
  /** Áreas de las que es titular hoy (vacío si no representa a ninguna). */
  areas: z.array(z.string()),
  /** Atributos que trajo el directorio (cargo, departamento…). `null` en las cuentas locales. */
  atributosDirectorio: z.record(z.string(), z.string().nullable()).nullable(),
  /** Última vez que el directorio confirmó la cuenta. `null` en las cuentas locales. */
  sincronizadoEn: z.string().nullable(),
  /** Solo las cuentas locales se editan y se eliminan aquí; las del directorio se cambian en el directorio. */
  editable: z.boolean(),
  version: z.number().int(),
});
export type RespuestaUsuario = z.infer<typeof esquemaRespuestaUsuario>;

/** Lo que dejó la última sincronización con el directorio activo. */
export const esquemaResultadoSincronizacionDirectorio = z.object({
  creadas: z.number().int(),
  actualizadas: z.number().int(),
  desactivadas: z.number().int(),
  reactivadas: z.number().int(),
  /** Nombres de usuario que ya existían como cuenta local: no se tocan y se deben resolver a mano. */
  conflictos: z.array(z.string()),
  /** Personas dadas de baja que tenían hallazgos o actividades: se avisó para cambiar el responsable. */
  avisosCambioResponsable: z.number().int(),
  sincronizadoEn: z.string(),
});
export type ResultadoSincronizacionDirectorio = z.infer<
  typeof esquemaResultadoSincronizacionDirectorio
>;

export const esquemaRespuestaRolAdministracion = z.object({
  clave: z.string(),
  nombre: z.string(),
  claveBase: z.string().nullable(),
});
export type RespuestaRolAdministracion = z.infer<typeof esquemaRespuestaRolAdministracion>;

// ───── Correo saliente (RF-102) ─────

export const esquemaSmtpAdministracion = z.object({
  servidor: texto(255),
  puerto: z.number().int().min(1).max(65535),
  /** `true` usa TLS desde el inicio de la conexión (normalmente el puerto 465). */
  tls: z.boolean().default(false),
  /** `null` quita la autenticación (y la contraseña guardada). */
  usuario: z.string().trim().max(200).nullable().optional(),
  /** Sin este campo se conserva la contraseña guardada: nunca se devuelve. */
  contrasena: z.string().max(256).optional(),
  remitente: texto(200),
});
export type EntradaSmtpAdministracion = z.infer<typeof esquemaSmtpAdministracion>;

export const esquemaProbarSmtp = esquemaSmtpAdministracion.extend({
  /** Si se indica, se envía un correo de prueba a esta dirección; si no, solo se verifica la conexión. */
  correoPrueba: z.email().optional(),
});
export type EntradaProbarSmtp = z.infer<typeof esquemaProbarSmtp>;

export const esquemaRespuestaSmtp = z.object({
  configurado: z.boolean(),
  servidor: z.string(),
  puerto: z.number().int(),
  tls: z.boolean(),
  usuario: z.string().nullable(),
  tieneContrasena: z.boolean(),
  remitente: z.string(),
});
export type RespuestaSmtp = z.infer<typeof esquemaRespuestaSmtp>;

export const esquemaResultadoPruebaAdministracion = z.object({
  ok: z.boolean(),
  mensaje: z.string(),
});
export type ResultadoPruebaAdministracion = z.infer<typeof esquemaResultadoPruebaAdministracion>;

// ───── Autenticación externa (RF-102, RF-103) ─────

/** Lo que se guarda: la configuración y, aparte y cifrados, los secretos. Un secreto ausente conserva el guardado. */
export const esquemaGuardarAutenticacion = esquemaConfiguracionAutenticacion.extend({
  ldapContrasenaServicio: z.string().max(256).optional(),
});
export type EntradaGuardarAutenticacion = z.infer<typeof esquemaGuardarAutenticacion>;

/** Lo que se devuelve: la configuración y si hay secretos guardados; nunca los secretos. */
export const esquemaRespuestaAutenticacion = esquemaConfiguracionAutenticacion.extend({
  ldapTieneContrasena: z.boolean(),
});
export type RespuestaAutenticacion = z.infer<typeof esquemaRespuestaAutenticacion>;

export const esquemaProbarLdap = z.object({
  ldap: esquemaConfiguracionLdap,
  /** Sin contraseña se usa la guardada. */
  contrasenaServicio: z.string().max(256).optional(),
  /** Si se indica, además se busca a esa persona (sin probar su contraseña) y se dice qué se encontró. */
  usuarioPrueba: z.string().trim().max(100).optional(),
});
export type EntradaProbarLdap = z.infer<typeof esquemaProbarLdap>;

// ───── Almacenamiento (RF-103) ─────

export const esquemaAlmacenamientoAdministracion = z.object({
  /** Ruta raíz de los archivos: UNC en Windows (`\\NAS01\Auditoria`) o punto de montaje en Linux. */
  raiz: texto(500),
  tamanoMaximoMb: z.number().positive().max(1024).optional(),
  extensiones: z.array(texto(10)).max(50).optional(),
  dominiosSharePoint: z.array(texto(200)).max(20).optional(),
});
export type EntradaAlmacenamientoAdministracion = z.infer<
  typeof esquemaAlmacenamientoAdministracion
>;

export const esquemaProbarAlmacenamiento = z.object({ raiz: texto(500) });

export const esquemaRespuestaAlmacenamiento = z.object({
  configurado: z.boolean(),
  raiz: z.string(),
  tamanoMaximoMb: z.number(),
  extensiones: z.array(z.string()),
  dominiosSharePoint: z.array(z.string()),
});
export type RespuestaAlmacenamiento = z.infer<typeof esquemaRespuestaAlmacenamiento>;

// ───── Reglas de alerta (RF-70) ─────

export const esquemaActualizarReglaAlerta = z.object({
  habilitada: z.boolean(),
  /** Días de la regla (por ejemplo, cuántos antes del vencimiento); `null` si la regla no usa días. */
  dias: z.number().int().min(1).max(365).nullable(),
  /** Claves de los roles que reciben copia. */
  rolesCopia: z.array(texto(60)).max(20),
  asuntoPlantilla: texto(200),
  cuerpoPlantilla: texto(2000),
  version: z.number().int(),
});
export type EntradaActualizarReglaAlerta = z.infer<typeof esquemaActualizarReglaAlerta>;

export const esquemaRespuestaReglaAlerta = z.object({
  clave: z.string(),
  habilitada: z.boolean(),
  dias: z.number().int().nullable(),
  rolesCopia: z.array(z.string()),
  asuntoPlantilla: z.string(),
  cuerpoPlantilla: z.string(),
  version: z.number().int(),
});
export type RespuestaReglaAlerta = z.infer<typeof esquemaRespuestaReglaAlerta>;

// ───── Estado del sistema ─────

export const esquemaRespuestaSistema = z.object({
  version: z.string(),
  zonaHoraria: z.string(),
  urlPublica: z.string(),
  baseDatos: z.object({ migracionesAplicadas: z.number().int() }),
  correo: z.object({
    configurado: z.boolean(),
    pendientes: z.number().int(),
    fallidos: z.number().int(),
    enviados24h: z.number().int(),
    ultimoError: z.string().nullable(),
  }),
  almacenamiento: z.object({
    configurado: z.boolean(),
    escribible: z.boolean().nullable(),
    libreMb: z.number().nullable(),
    totalMb: z.number().nullable(),
  }),
  sesionesActivas: z.number().int(),
  politicaDobleFactor: z.enum(POLITICAS_DOBLE_FACTOR),
});
export type RespuestaSistema = z.infer<typeof esquemaRespuestaSistema>;
