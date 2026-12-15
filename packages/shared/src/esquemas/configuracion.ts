import { z } from 'zod';
import { esquemaIdentificador } from '../comunes.js';
import {
  CLAVES_ROL_BASE,
  COLORES_NIVEL_RIESGO,
  OPERADORES_INDICADOR,
  TIPOS_INDICADOR,
} from '../enumeraciones.js';

/**
 * Entradas y respuestas de la configuración de auditoría (05 §4.9, RF-90 a RF-97). En los `PATCH`
 * todos los campos son opcionales, pero debe llegar al menos uno. Un texto vacío equivale a "sin dato".
 */

/** Texto opcional: la cadena vacía se guarda como `null`. */
const textoOpcional = (maximo: number) =>
  z
    .string()
    .trim()
    .max(maximo)
    .transform((valor) => (valor === '' ? null : valor))
    .nullable();

const exigirAlgunCambio = (excepto: readonly string[] = []) =>
  [
    (objeto: Record<string, unknown>) =>
      Object.entries(objeto).some(
        ([clave, valor]) => !excepto.includes(clave) && valor !== undefined,
      ),
    { message: 'Debe enviar al menos un campo para cambiar' },
  ] as const;

// ───────────── Cooperativa ─────────────

export const esquemaActualizarOrganizacion = z
  .strictObject({
    nombre: z.string().trim().min(3).max(200),
    nombreCorto: textoOpcional(60),
    ruc: z
      .string()
      .trim()
      .regex(/^\d{13}$/, 'El RUC tiene 13 dígitos')
      .or(z.literal('').transform(() => null))
      .nullable(),
    ciudad: textoOpcional(100),
    segmento: textoOpcional(20),
    siglaEnteControl: z.string().trim().min(2).max(20),
    nombreEnteControl: textoOpcional(200),
    referenciaActivos: textoOpcional(200),
    referenciaCartera: textoOpcional(200),
    referenciaMorosidad: textoOpcional(200),
    referenciaSocios: textoOpcional(200),
    referenciaAgencias: textoOpcional(200),
  })
  .partial()
  .refine(...exigirAlgunCambio());
export type EntradaActualizarOrganizacion = z.infer<typeof esquemaActualizarOrganizacion>;

/** Tipos de imagen permitidos para el logo y su tamaño máximo (RF-90). */
export const TIPOS_LOGO = ['image/png', 'image/jpeg', 'image/svg+xml'] as const;
export const TAMANO_MAXIMO_LOGO_BYTES = 400 * 1024;

export const esquemaSubirLogo = z.object({
  nombreArchivo: z.string().trim().min(1).max(200),
  tipoMime: z.enum(TIPOS_LOGO),
  /** El contenido viaja en base64 dentro del JSON: el logo pesa como máximo 400 KB. */
  contenidoBase64: z
    .string()
    .min(1)
    .max(Math.ceil((TAMANO_MAXIMO_LOGO_BYTES * 4) / 3) + 8),
});
export type EntradaSubirLogo = z.infer<typeof esquemaSubirLogo>;

// ───────────── Equipo de auditoría ─────────────

/**
 * Alta de integrante. El código (A1, A2…, o AI para la Jefatura) lo asigna el servidor: no se envía.
 * Con `usuarioId` el integrante es una cuenta del directorio; sin él, es externo.
 */
export const esquemaCrearIntegrante = z.strictObject({
  nombre: z.string().trim().min(3).max(150),
  puesto: z.string().trim().max(100).default(''),
  especialidad: z.string().trim().max(150).default(''),
  usuarioId: esquemaIdentificador.nullable().default(null),
});
export type EntradaCrearIntegrante = z.infer<typeof esquemaCrearIntegrante>;

/** Cuenta activa que todavía no está en el equipo: se elige al agregar un integrante. */
export interface PersonaDelDirectorio {
  readonly id: string;
  readonly nombreCompleto: string;
  readonly correo: string | null;
  readonly origen: 'local' | 'ldap';
  readonly cargo: string | null;
  readonly departamento: string | null;
}

export const esquemaActualizarIntegrante = z
  .strictObject({
    version: z.number().int().min(1),
    nombre: z.string().trim().min(3).max(150),
    puesto: z.string().trim().max(100),
    especialidad: z.string().trim().max(150),
    usuarioId: esquemaIdentificador.nullable(),
    activo: z.boolean(),
  })
  .partial({ nombre: true, puesto: true, especialidad: true, usuarioId: true, activo: true })
  .refine(...exigirAlgunCambio(['version']));
export type EntradaActualizarIntegrante = z.infer<typeof esquemaActualizarIntegrante>;

// ───────────── Metodología de riesgo ─────────────

export const esquemaPuntoEscala = z.strictObject({
  valor: z.number().int().min(1).max(5),
  nombre: z.string().trim().min(1).max(60),
  criterio: z.string().trim().max(400).default(''),
});

export const esquemaNivelRiesgo = z.strictObject({
  nombre: z.string().trim().min(1).max(40),
  desdePuntaje: z.number().int(),
  color: z.enum(COLORES_NIVEL_RIESGO),
  frecuenciaAuditoria: z.string().trim().max(200).default(''),
});
export type EntradaNivelRiesgo = z.infer<typeof esquemaNivelRiesgo>;

/** `niveles` es opcional: al cambiar el tamaño de la escala conviene reenviarlos para que sigan siendo válidos. */
export const esquemaActualizarEscala = z.strictObject({
  tamano: z.number().int(),
  impacto: z.array(esquemaPuntoEscala).max(5),
  probabilidad: z.array(esquemaPuntoEscala).max(5),
  niveles: z.array(esquemaNivelRiesgo).max(25).optional(),
});
export type EntradaActualizarEscala = z.infer<typeof esquemaActualizarEscala>;

export const esquemaActualizarNiveles = z.array(esquemaNivelRiesgo).max(25);

// ───────────── Catálogo normativo e indicadores ─────────────

export const esquemaCrearActividadNormativa = z.strictObject({
  nombre: z.string().trim().min(3).max(200),
  periodicidad: z.string().trim().max(60).default(''),
  horasSugeridas: z.number().int().min(0).max(2000).default(0),
  integranteResponsableId: esquemaIdentificador.nullable().default(null),
});
export type EntradaCrearActividadNormativa = z.infer<typeof esquemaCrearActividadNormativa>;

export const esquemaActualizarActividadNormativa = z
  .strictObject({
    version: z.number().int().min(1),
    nombre: z.string().trim().min(3).max(200),
    periodicidad: z.string().trim().max(60),
    horasSugeridas: z.number().int().min(0).max(2000),
    integranteResponsableId: esquemaIdentificador.nullable(),
    activa: z.boolean(),
  })
  .partial({
    nombre: true,
    periodicidad: true,
    horasSugeridas: true,
    integranteResponsableId: true,
    activa: true,
  })
  .refine(...exigirAlgunCambio(['version']));
export type EntradaActualizarActividadNormativa = z.infer<
  typeof esquemaActualizarActividadNormativa
>;

/** Meta de un indicador, en porcentaje. */
const esquemaMetaIndicador = z.number().int().min(0).max(100);

export const esquemaCrearIndicador = z.strictObject({
  nombre: z.string().trim().min(3).max(150),
  criterio: z.string().trim().max(300).default(''),
  operador: z.enum(OPERADORES_INDICADOR),
  meta: esquemaMetaIndicador,
});
export type EntradaCrearIndicador = z.infer<typeof esquemaCrearIndicador>;

/** En los automáticos solo se cambian nombre, criterio, meta y si están activos; el operador es fijo. */
export const esquemaActualizarIndicador = z
  .strictObject({
    version: z.number().int().min(1),
    nombre: z.string().trim().min(3).max(150),
    criterio: z.string().trim().max(300),
    operador: z.enum(OPERADORES_INDICADOR),
    meta: esquemaMetaIndicador,
    activo: z.boolean(),
  })
  .partial({ nombre: true, criterio: true, operador: true, meta: true, activo: true })
  .refine(...exigirAlgunCambio(['version']));
export type EntradaActualizarIndicador = z.infer<typeof esquemaActualizarIndicador>;

// ───────────── Aprobación y plazos ─────────────

/** Fecha límite de envío al ente de control: `dd/mm`, sin año (RF-95). */
export function esFechaDiaMes(texto: string): boolean {
  const coincidencia = /^(\d{2})\/(\d{2})$/.exec(texto);
  if (!coincidencia) return false;
  const dia = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  // El 29/02 se admite: el límite cae en un año que puede ser bisiesto.
  const fecha = new Date(Date.UTC(2024, mes - 1, dia));
  return fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

/** Marcadores permitidos en los patrones de código de informe. */
export const MARCADORES_CODIGO_INFORME = ['{aaaa}', '{n}'] as const;

export function esPatronCodigoInforme(patron: string): boolean {
  if (!/^[\p{L}\p{N}\-_. {}]{3,60}$/u.test(patron) || !patron.includes('{n}')) return false;
  const sinMarcadores = MARCADORES_CODIGO_INFORME.reduce(
    (resto, marcador) => resto.replaceAll(marcador, ''),
    patron,
  );
  return !/[{}]/.test(sinMarcadores);
}

const esquemaPatronCodigo = z
  .string()
  .trim()
  .refine(esPatronCodigoInforme, 'Use {aaaa} para el año y {n} para el número (obligatorio)');

export const esquemaActualizarAprobacion = z
  .strictObject({
    version: z.number().int().min(1),
    organoAprobador: z.string().trim().min(2).max(100),
    firmaElabora: textoOpcional(150),
    firmaAprueba: textoOpcional(150),
    fechaLimiteEnvio: z
      .string()
      .trim()
      .refine(esFechaDiaMes, 'Use dd/mm, por ejemplo 15/12')
      .or(z.literal('').transform(() => null))
      .nullable(),
    plazoDiasAlto: z.number().int().min(1).max(3650),
    plazoDiasMedio: z.number().int().min(1).max(3650),
    plazoDiasBajo: z.number().int().min(1).max(3650),
    diasPorVencer: z.number().int().min(1).max(365),
    diasVerificacionPosterior: z.number().int().min(1).max(1825),
    /** Cuántos de los niveles de riesgo más altos obligan a programar sus unidades (ADR-028). */
    nivelesCoberturaObligatoria: z.number().int().min(1).max(25),
    patronCodigoInformeInf: esquemaPatronCodigo,
    patronCodigoInformeInt: esquemaPatronCodigo,
    aniosRetencion: z.number().int().min(1).max(50),
  })
  .partial({
    organoAprobador: true,
    firmaElabora: true,
    firmaAprueba: true,
    fechaLimiteEnvio: true,
    plazoDiasAlto: true,
    plazoDiasMedio: true,
    plazoDiasBajo: true,
    diasPorVencer: true,
    diasVerificacionPosterior: true,
    nivelesCoberturaObligatoria: true,
    patronCodigoInformeInf: true,
    patronCodigoInformeInt: true,
    aniosRetencion: true,
  })
  .refine(...exigirAlgunCambio(['version']));
export type EntradaActualizarAprobacion = z.infer<typeof esquemaActualizarAprobacion>;

// ───────────── Respuesta de `GET /configuracion/auditoria` ─────────────

/** Roles que se pueden usar como base de uno nuevo: el Administrador no, porque la Jefatura no puede darse sus permisos. */
export const ROLES_BASE_PARA_NUEVOS = CLAVES_ROL_BASE.filter((clave) => clave !== 'administrador');

export const esquemaCrearRol = z.object({
  nombre: z.string().trim().min(2).max(80),
  descripcion: z.string().trim().max(300).default(''),
  /** Los permisos del rol nuevo son los de este rol base. */
  claveRolBase: z.enum(ROLES_BASE_PARA_NUEVOS as [string, ...string[]]),
});
export type EntradaCrearRol = z.infer<typeof esquemaCrearRol>;

export const esquemaActualizarRol = z.object({
  nombre: z.string().trim().min(2).max(80).optional(),
  descripcion: z.string().trim().max(300).optional(),
  version: z.number().int(),
});
export type EntradaActualizarRol = z.infer<typeof esquemaActualizarRol>;

export const esquemaRespuestaConfiguracionAuditoria = z.object({
  organizacion: z.object({
    nombre: z.string(),
    nombreCorto: z.string().nullable(),
    ruc: z.string().nullable(),
    ciudad: z.string().nullable(),
    segmento: z.string().nullable(),
    siglaEnteControl: z.string(),
    nombreEnteControl: z.string().nullable(),
    referenciaActivos: z.string().nullable(),
    referenciaCartera: z.string().nullable(),
    referenciaMorosidad: z.string().nullable(),
    referenciaSocios: z.string().nullable(),
    referenciaAgencias: z.string().nullable(),
    tieneLogo: z.boolean(),
  }),
  roles: z.array(
    z.object({
      clave: z.string(),
      nombre: z.string(),
      descripcion: z.string(),
      /** Rol del que toma los permisos; en los seis roles base es él mismo. */
      claveBase: z.string(),
      /** Creado por la cooperativa: se puede eliminar si nadie lo usa. */
      personalizado: z.boolean(),
      usuarios: z.number().int(),
      version: z.number().int(),
    }),
  ),
  equipo: z.array(
    z.object({
      id: z.string(),
      codigo: z.string(),
      nombre: z.string(),
      puesto: z.string(),
      especialidad: z.string(),
      usuarioId: z.string().nullable(),
      activo: z.boolean(),
      version: z.number(),
      /** Tiene horas asignadas en alguna actividad o plan: no se puede quitar. */
      conHoras: z.boolean(),
    }),
  ),
  escala: z.object({
    tamano: z.number(),
    impacto: z.array(z.object({ valor: z.number(), nombre: z.string(), criterio: z.string() })),
    probabilidad: z.array(
      z.object({ valor: z.number(), nombre: z.string(), criterio: z.string() }),
    ),
  }),
  niveles: z.array(
    z.object({
      id: z.number(),
      nombre: z.string(),
      desdePuntaje: z.number(),
      color: z.enum(COLORES_NIVEL_RIESGO),
      frecuenciaAuditoria: z.string(),
    }),
  ),
  actividadesNormativas: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      periodicidad: z.string(),
      horasSugeridas: z.number(),
      integranteResponsableId: z.string().nullable(),
      activa: z.boolean(),
      version: z.number(),
    }),
  ),
  indicadores: z.array(
    z.object({
      id: z.string(),
      clave: z.string(),
      nombre: z.string(),
      criterio: z.string(),
      operador: z.enum(OPERADORES_INDICADOR),
      meta: z.number(),
      tipo: z.enum(TIPOS_INDICADOR),
      activo: z.boolean(),
      version: z.number(),
    }),
  ),
  aprobacion: z.object({
    organoAprobador: z.string(),
    firmaElabora: z.string().nullable(),
    firmaAprueba: z.string().nullable(),
    fechaLimiteEnvio: z.string().nullable(),
    plazoDiasAlto: z.number(),
    plazoDiasMedio: z.number(),
    plazoDiasBajo: z.number(),
    diasPorVencer: z.number(),
    diasVerificacionPosterior: z.number(),
    nivelesCoberturaObligatoria: z.number(),
    patronCodigoInformeInf: z.string(),
    patronCodigoInformeInt: z.string(),
    aniosRetencion: z.number(),
    version: z.number(),
  }),
});
export type RespuestaConfiguracionAuditoria = z.infer<
  typeof esquemaRespuestaConfiguracionAuditoria
>;
