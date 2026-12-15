import { z } from 'zod';
import { esquemaFecha } from '../comunes.js';

const texto = (maximo: number) => z.string().trim().min(1).max(maximo);

/**
 * Persona que ocupa un cargo o lo suple. Las áreas solo **relacionan**: la persona se elige de las cuentas y su nombre y
 * correo salen de su cuenta, que es el único lugar donde se escriben (ADR-071).
 */
const esquemaPersona = z.object({ usuarioId: z.uuid() });

export const esquemaCrearCargo = z.object({
  area: texto(120),
  denominacion: z.string().trim().max(200).default(''),
  aliasCorreo: z.email().max(200).optional(),
  /** Cuenta de quien dirige el área (cualquier rol); su nombre y correo salen de la cuenta. */
  jefeUsuarioId: z.uuid().optional(),
  /** Si se indica, la persona queda como titular desde esa fecha. */
  titular: esquemaPersona.extend({ desde: esquemaFecha }).optional(),
});
export type EntradaCrearCargo = z.infer<typeof esquemaCrearCargo>;

export const esquemaActualizarCargo = z.object({
  area: texto(120).optional(),
  denominacion: z.string().trim().max(200).optional(),
  aliasCorreo: z.email().max(200).nullable().optional(),
  /** `null` quita al jefe del área. */
  jefeUsuarioId: z.uuid().nullable().optional(),
  /** Apagar un área impide que reciba hallazgos nuevos; los existentes no cambian. */
  usaParaHallazgos: z.boolean().optional(),
  version: z.number().int(),
});
export type EntradaActualizarCargo = z.infer<typeof esquemaActualizarCargo>;

/** Área habitual en una cooperativa, ofrecida como sugerencia al crear un cargo (no es un cargo hasta que se crea). */
export const esquemaAreaSugerida = z.object({
  id: z.string(),
  nombre: z.string(),
  /** Nombre habitual del puesto que encabeza el área, por ejemplo «Contador General». */
  denominacion: z.string(),
  /** Qué cubre el área, para que quien administra elija con criterio. */
  descripcion: z.string(),
  /** Ya existe un cargo con este nombre: no se vuelve a ofrecer. */
  existe: z.boolean(),
});
export type RespuestaAreaSugerida = z.infer<typeof esquemaAreaSugerida>;

export const esquemaEliminarCargo = z.object({ motivo: texto(500) });
export type EntradaEliminarCargo = z.infer<typeof esquemaEliminarCargo>;

export const esquemaCambioDeTitular = esquemaPersona.extend({ desde: esquemaFecha });
export type EntradaCambioDeTitular = z.infer<typeof esquemaCambioDeTitular>;

export const esquemaSuplencia = esquemaPersona.extend({ desde: esquemaFecha, hasta: esquemaFecha });
export type EntradaSuplencia = z.infer<typeof esquemaSuplencia>;

export const esquemaRespuestaCargo = z.object({
  id: z.string(),
  area: z.string(),
  denominacion: z.string(),
  aliasCorreo: z.string().nullable(),
  nombreJefe: z.string().nullable(),
  correoJefe: z.string().nullable(),
  /** Si el área puede recibir responsables de hallazgos (plan de áreas). */
  usaParaHallazgos: z.boolean(),
  /** De dónde nació: el departamento del directorio activo ("directorio") o una creación local (ADR-088). */
  origen: z.enum(['directorio', 'local']),
  version: z.number().int(),
  titular: z
    .object({
      id: z.string(),
      nombre: z.string(),
      correo: z.string(),
      desde: z.string(),
    })
    .nullable(),
  suplencias: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      correo: z.string(),
      desde: z.string(),
      hasta: z.string(),
      estado: z.enum(['vigente', 'proxima', 'vencida']),
    }),
  ),
  hallazgosAbiertos: z.number().int(),
  hallazgosTotales: z.number().int(),
});
export type RespuestaCargo = z.infer<typeof esquemaRespuestaCargo>;

/** Lo que se le avisa al nuevo titular, para que quien registra el cambio lo revise antes de enviarlo. */
export const esquemaPrevisualizacionTraspaso = z.object({
  asunto: z.string(),
  destinatarios: z.array(z.string()),
  conCopia: z.array(z.string()),
  hallazgos: z.array(
    z.object({
      codigo: z.string(),
      titulo: z.string(),
      estado: z.string(),
      fechaCompromiso: z.string().nullable(),
    }),
  ),
});
export type PrevisualizacionTraspaso = z.infer<typeof esquemaPrevisualizacionTraspaso>;
