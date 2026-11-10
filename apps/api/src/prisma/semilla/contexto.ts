import type { PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import type { CodigoEquipo } from './datos-plan-2027.js';

/** Datos compartidos entre los pasos de la semilla: la conexión, "hoy" y los identificadores creados. */
export interface ContextoSemilla {
  readonly prisma: PrismaClient;
  /** Fecha de referencia de la demostración; los vencimientos se calculan respecto a ella. */
  readonly hoy: Date;
  /** Identificador de cada usuario, por nombre de usuario (`pvega`, `amolina`…). */
  readonly usuarios: Record<string, string>;
  /** Identificador de cada integrante del equipo de auditoría, por código (`JA`, `A1`, `A2`, `AI`). */
  readonly integrantes: Record<CodigoEquipo, string>;
  /** Identificador de cada cargo, por su área (`Jefatura de TI`…). */
  readonly cargos: Record<string, string>;
}

/** Convierte `AAAA-MM-DD` en una fecha de negocio (medianoche UTC). */
export function fecha(texto: string): Date {
  return new Date(`${texto}T00:00:00.000Z`);
}

/** Suma (o resta) días a una fecha de negocio. */
export function sumarDias(base: Date, dias: number): Date {
  return new Date(base.getTime() + dias * 24 * 60 * 60 * 1000);
}

/** Momento del día (UTC) para las marcas de tiempo de la demostración. */
export function momento(base: Date, horas = 15): Date {
  return new Date(base.getTime() + horas * 60 * 60 * 1000);
}

export function sha256De(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}

/** Dominio de correo reservado para pruebas (RFC 2606): nunca llega a una persona real. */
export const DOMINIO_CORREO_DEMO = 'horizonteandino.test';

export function correoDemo(usuario: string): string {
  return `${usuario}@${DOMINIO_CORREO_DEMO}`;
}
