import { z } from 'zod';
import { esquemaIdentificador } from '../comunes.js';
import { ESTADOS_HALLAZGO, ORIGENES_INFORME, RIESGOS_HALLAZGO } from '../enumeraciones.js';
import { ALERTAS_HALLAZGO } from '../reglas-hallazgo.js';

/** Esquemas de los hallazgos (05 §4.6, RF-40, RF-51). Los usan la API y la interfaz. */

const texto = (maximo: number) => z.string().trim().max(maximo);

const camposDelHallazgo = {
  titulo: texto(300).min(1),
  condicion: texto(5000).min(1),
  criterio: texto(5000),
  causaRaiz: texto(5000),
  recomendacion: texto(5000),
  riesgo: z.enum(RIESGOS_HALLAZGO),
  /** Área responsable (cargo). */
  cargoId: esquemaIdentificador,
  /** Lo que el área debe entregar como evidencia (un único entregable por hallazgo, RF-45). */
  entregable: texto(1000).min(1),
};

export const esquemaCrearHallazgo = z.strictObject({
  informeId: esquemaIdentificador,
  ...camposDelHallazgo,
  criterio: camposDelHallazgo.criterio.default(''),
  causaRaiz: camposDelHallazgo.causaRaiz.default(''),
  recomendacion: camposDelHallazgo.recomendacion.default(''),
});
export type EntradaCrearHallazgo = z.infer<typeof esquemaCrearHallazgo>;

export const esquemaActualizarHallazgo = z
  .strictObject({
    titulo: camposDelHallazgo.titulo.optional(),
    condicion: camposDelHallazgo.condicion.optional(),
    criterio: camposDelHallazgo.criterio.optional(),
    causaRaiz: camposDelHallazgo.causaRaiz.optional(),
    recomendacion: camposDelHallazgo.recomendacion.optional(),
    riesgo: camposDelHallazgo.riesgo.optional(),
    cargoId: camposDelHallazgo.cargoId.optional(),
    entregable: camposDelHallazgo.entregable.optional(),
    version: z.number().int().min(1),
  })
  .refine((datos) => Object.keys(datos).some((clave) => clave !== 'version'), {
    message: 'Indique al menos un dato para cambiar',
  });
export type EntradaActualizarHallazgo = z.infer<typeof esquemaActualizarHallazgo>;

/** Eliminar un hallazgo exige el motivo, que queda en la bitácora y en su historial. */
export const esquemaEliminarHallazgo = z.strictObject({ motivo: texto(1000).min(1) });
export type EntradaEliminarHallazgo = z.infer<typeof esquemaEliminarHallazgo>;

export const esquemaRespuestaResumenHallazgo = z.object({
  id: z.string(),
  codigo: z.string(),
  titulo: z.string(),
  riesgo: z.enum(RIESGOS_HALLAZGO),
  estado: z.enum(ESTADOS_HALLAZGO),
  origen: z.enum(ORIGENES_INFORME),
  informe: z.object({ id: z.string(), codigo: z.string() }),
  cargo: z.object({ id: z.string(), area: z.string() }),
  fechaCompromiso: z.string().nullable(),
  porcentajeAvance: z.number(),
  cantidadReprogramaciones: z.number(),
  version: z.number(),
  alerta: z.enum(ALERTAS_HALLAZGO).nullable(),
  /** Qué puede hacer con este hallazgo quien consulta (dueño y estado del informe). */
  acciones: z.object({ editar: z.boolean(), eliminar: z.boolean() }),
});
export type RespuestaResumenHallazgo = z.infer<typeof esquemaRespuestaResumenHallazgo>;
