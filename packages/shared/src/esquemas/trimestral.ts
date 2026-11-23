import { z } from 'zod';
import {
  DECISIONES_REVISION_ACCESO,
  ESTADOS_INFORME_TRIMESTRAL,
  RIESGOS_HALLAZGO,
} from '../enumeraciones.js';

/**
 * Informe trimestral de seguimiento para el órgano aprobador (RF-82, F-11) y revisión trimestral de accesos (RF-101,
 * F-12). Las cifras del informe se **congelan** al generarlo: lo que el órgano lee es lo que la Jefatura envió, aunque
 * después cambien los hallazgos.
 */

/** `AAAA-Qn`, por ejemplo `2026-Q3`. */
export const esquemaPeriodoTrimestral = z.string().regex(/^\d{4}-Q[1-4]$/);

const esquemaHallazgoDelInforme = z.object({
  codigo: z.string(),
  informe: z.string(),
  titulo: z.string(),
  area: z.string(),
  riesgo: z.enum(RIESGOS_HALLAZGO),
});

export const esquemaInstantaneaTrimestral = z.object({
  periodo: z.string(),
  /** `AAAA-MM-DD`, primer y último día del trimestre. */
  desde: z.string(),
  hasta: z.string(),
  generadoEn: z.string(),
  organizacion: z.string(),
  organoAprobador: z.string(),
  /** El PAAR del año del trimestre; `null` si ese año no tiene plan. */
  plan: z
    .object({
      anio: z.number().int(),
      estado: z.string(),
      numeroActa: z.string().nullable(),
      planificadas: z.number().int(),
      ejecutadas: z.number().int(),
      porcentaje: z.number().nullable(),
      meta: z.number().nullable(),
      semaforo: z.string(),
      solicitudesPendientes: z.number().int(),
      obligatoriasSinTrabajo: z.number().int(),
      /** Cambios formales al plan durante el trimestre. */
      cambios: z.array(
        z.object({
          fecha: z.string(),
          accion: z.string(),
          objeto: z.string(),
          motivo: z.string().nullable(),
        }),
      ),
    })
    .nullable(),
  indicadoresDelPlan: z.array(
    z.object({
      clave: z.string(),
      nombre: z.string(),
      operador: z.enum(['>=', '<=']),
      meta: z.number(),
      valor: z.number().nullable(),
      cumple: z.boolean().nullable(),
      detalle: z.string().nullable(),
    }),
  ),
  /** Los indicadores del dashboard al cierre del trimestre y del anterior (de la fotografía mensual). */
  tablero: z.array(
    z.object({
      clave: z.string(),
      valor: z.number().nullable(),
      anterior: z.number().nullable(),
    }),
  ),
  vencidos: z.object({
    abiertos: z.number().int(),
    total: z.number().int(),
    alOrgano: z.number().int(),
    riesgoAlto: z.number().int(),
    filas: z.array(
      esquemaHallazgoDelInforme.extend({
        diasVencido: z.number().int(),
        reprogramaciones: z.number().int(),
      }),
    ),
  }),
  reprogramacionesTercerNivel: z.array(
    esquemaHallazgoDelInforme.extend({
      reprogramaciones: z.number().int(),
      fechaCompromiso: z.string().nullable(),
      estado: z.string(),
      decididaEn: z.string().nullable(),
    }),
  ),
  riesgosAsumidos: z.array(
    esquemaHallazgoDelInforme.extend({
      estado: z.string(),
      aprobadoEn: z.string().nullable(),
      conocidoEn: z.string().nullable(),
      actaOrgano: z.string().nullable(),
    }),
  ),
  /** Hallazgos que se desestimaron en el trimestre por el descargo del área, con la fecha del cierre. */
  descargosAceptados: z.array(
    esquemaHallazgoDelInforme.extend({ cerradoEl: z.string().nullable() }),
  ),
  conclusiones: z.array(z.string()),
  recomendaciones: z.array(z.string()),
});
export type InstantaneaTrimestral = z.infer<typeof esquemaInstantaneaTrimestral>;

export const esquemaResumenTrimestral = z.object({
  periodo: z.string(),
  estado: z.enum(ESTADOS_INFORME_TRIMESTRAL),
  desde: z.string(),
  hasta: z.string(),
  enviadoEn: z.string().nullable(),
  conocidoEn: z.string().nullable(),
  actaOrgano: z.string().nullable(),
});
export type ResumenTrimestral = z.infer<typeof esquemaResumenTrimestral>;

export const esquemaRespuestaTrimestral = esquemaResumenTrimestral.extend({
  enviadoPor: z.string().nullable(),
  instantanea: esquemaInstantaneaTrimestral,
});
export type RespuestaTrimestral = z.infer<typeof esquemaRespuestaTrimestral>;

export const esquemaCrearTrimestral = z.strictObject({ periodo: esquemaPeriodoTrimestral });

export const esquemaTomarConocimientoTrimestral = z.strictObject({
  /** Número o referencia del acta de la sesión en que el órgano conoció el informe. */
  acta: z.string().trim().min(1).max(200),
});
export type EntradaTomarConocimientoTrimestral = z.infer<typeof esquemaTomarConocimientoTrimestral>;

// ───── Revisión de accesos ─────

export const esquemaCertificarRevisionAcceso = z.strictObject({
  detalles: z
    .array(
      z.strictObject({
        usuarioId: z.uuid(),
        decision: z.enum(DECISIONES_REVISION_ACCESO),
      }),
    )
    .min(1)
    .max(2000),
});
export type EntradaCertificarRevisionAcceso = z.infer<typeof esquemaCertificarRevisionAcceso>;

export const esquemaRespuestaRevisionPendiente = z.object({
  /** El trimestre que se revisa (el actual). */
  periodo: z.string(),
  /** Ya se certificó la revisión de este trimestre. */
  certificada: z.boolean(),
  usuarios: z.array(
    z.object({
      id: z.string(),
      nombreUsuario: z.string(),
      nombreCompleto: z.string(),
      rol: z.string(),
      nombreRol: z.string(),
      origen: z.string(),
      dobleFactor: z.boolean(),
      ultimoIngresoEn: z.string().nullable(),
      /** Sin ingreso en los últimos 90 días: la revisión lo destaca. */
      inactivo: z.boolean(),
    }),
  ),
});
export type RespuestaRevisionPendiente = z.infer<typeof esquemaRespuestaRevisionPendiente>;

export const esquemaRespuestaRevisionAcceso = z.object({
  id: z.string(),
  periodo: z.string().nullable(),
  certificadoPor: z.string(),
  certificadoEn: z.string(),
  mantenidos: z.number().int(),
  revocados: z.number().int(),
  revocadas: z.array(z.object({ nombreUsuario: z.string(), nombreCompleto: z.string() })),
});
export type RespuestaRevisionAcceso = z.infer<typeof esquemaRespuestaRevisionAcceso>;
