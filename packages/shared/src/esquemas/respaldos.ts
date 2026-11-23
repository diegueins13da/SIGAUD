import { z } from 'zod';

/** Hora del día (24 h) a partir de la cual corre el respaldo automático. */
export const PATRON_HORA_RESPALDO = /^([01]\d|2[0-3]):[0-5]\d$/;
export const LONGITUD_MINIMA_FRASE_RESPALDO = 12;

/** Lo que el Administrador define de los respaldos (RNF-04, 10 §6). */
export const esquemaConfiguracionRespaldos = z.object({
  activo: z.boolean(),
  hora: z.string().regex(PATRON_HORA_RESPALDO, 'Use el formato HH:MM, de 00:00 a 23:59'),
  /** Cuántos días recientes conservan su respaldo. */
  conservarDiarios: z.number().int().min(1).max(365),
  /** Cuántos meses anteriores conservan el último respaldo del mes. */
  conservarMensuales: z.number().int().min(0).max(120),
  /** Carpeta absoluta donde se guardan; `null` usa la carpeta `respaldos` de los datos de SIGAUD. */
  carpeta: z.string().trim().min(1).max(500).nullable(),
  cifrar: z.boolean(),
  /** Frase para cifrar. Solo se envía al definirla o cambiarla: nunca se devuelve. */
  frase: z.string().min(LONGITUD_MINIMA_FRASE_RESPALDO).max(200).optional(),
});
export type EntradaConfiguracionRespaldos = z.infer<typeof esquemaConfiguracionRespaldos>;

export interface RespuestaConfiguracionRespaldos {
  activo: boolean;
  hora: string;
  conservarDiarios: number;
  conservarMensuales: number;
  carpeta: string | null;
  /** La carpeta donde de verdad se guarda (la indicada o la de por defecto). */
  carpetaEfectiva: string;
  cifrar: boolean;
  tieneFrase: boolean;
  /** `pg_dump` y `pg_restore` se encontraron en el servidor. */
  herramientasDisponibles: boolean;
  /** Versión de `pg_dump`, por ejemplo `pg_dump (PostgreSQL) 17.2`. */
  versionHerramienta: string | null;
}

export type EstadoRespaldo = 'en_curso' | 'correcto' | 'fallido';

export interface ResumenRespaldo {
  id: string;
  iniciadoEn: string;
  terminadoEn: string | null;
  origen: 'automatico' | 'manual';
  estado: EstadoRespaldo;
  archivo: string | null;
  tamanoBytes: number | null;
  sha256: string | null;
  cifrado: boolean;
  incluyeConfiguracion: boolean;
  error: string | null;
  /** El archivo lo borró la retención. */
  eliminado: boolean;
  solicitadoPor: string | null;
}

export interface ResultadoVerificacionRespaldo {
  /** La huella SHA-256 del archivo coincide con la registrada al crearlo. */
  huellaCorrecta: boolean;
  /** `pg_restore` pudo leer el contenido; `null` si no se pudo comprobar. */
  contenidoLegible: boolean | null;
  detalle: string;
}
