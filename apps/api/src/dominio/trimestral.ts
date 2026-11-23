import type { EstadoInformeTrimestral } from '@sigaud/shared';
import { sumarDias } from './indicadores.js';

/**
 * Reglas del informe trimestral (RF-82, F-11) y de la revisión de accesos (RF-101, F-12). Funciones puras, con
 * pruebas: los servicios las usan antes de tocar la base de datos. Todas las fechas son `AAAA-MM-DD` en la zona
 * horaria de la cooperativa.
 */

const PATRON_PERIODO = /^(\d{4})-Q([1-4])$/;

/** El trimestre de un día, como `AAAA-Qn`. */
export function periodoDe(dia: string): string {
  const [anio = '0', mes = '1'] = dia.split('-');
  return `${anio}-Q${String(Math.floor((Number(mes) - 1) / 3) + 1)}`;
}

function partes(periodo: string): { anio: number; trimestre: number } {
  const coincidencia = PATRON_PERIODO.exec(periodo);
  if (!coincidencia) throw new Error(`Periodo trimestral inválido: ${periodo}`);
  return { anio: Number(coincidencia[1]), trimestre: Number(coincidencia[2]) };
}

/** Primer y último día del trimestre. */
export function limitesDelPeriodo(periodo: string): { desde: string; hasta: string } {
  const { anio, trimestre } = partes(periodo);
  const primerMes = (trimestre - 1) * 3 + 1;
  const ultimoDia = new Date(Date.UTC(anio, primerMes + 2, 0)).getUTCDate();
  const mes = (numero: number): string => String(numero).padStart(2, '0');
  return {
    desde: `${String(anio)}-${mes(primerMes)}-01`,
    hasta: `${String(anio)}-${mes(primerMes + 2)}-${String(ultimoDia).padStart(2, '0')}`,
  };
}

/** Los tres meses del trimestre, como `AAAA-MM` (los de la fotografía mensual de indicadores). */
export function mesesDelPeriodo(periodo: string): [string, string, string] {
  const { anio, trimestre } = partes(periodo);
  const mes = (desplazamiento: number): string =>
    `${String(anio)}-${String((trimestre - 1) * 3 + 1 + desplazamiento).padStart(2, '0')}`;
  return [mes(0), mes(1), mes(2)];
}

export function periodoAnterior(periodo: string): string {
  const { anio, trimestre } = partes(periodo);
  return trimestre === 1 ? `${String(anio - 1)}-Q4` : `${String(anio)}-Q${String(trimestre - 1)}`;
}

/** Lunes a viernes. Los feriados nacionales no se conocen aquí: el informe sale ese día y la Jefatura lo revisa. */
export function esDiaHabil(dia: string): boolean {
  const semana = new Date(`${dia}T00:00:00Z`).getUTCDay();
  return semana !== 0 && semana !== 6;
}

/** El primer día hábil que sigue al cierre del trimestre (F-11, paso 1). */
export function primerDiaHabilTrasElCierre(periodo: string): string {
  let dia = sumarDias(limitesDelPeriodo(periodo).hasta, 1);
  while (!esDiaHabil(dia)) dia = sumarDias(dia, 1);
  return dia;
}

/**
 * El trimestre cuyo informe corresponde generar hoy: el anterior al de `hoy`, desde su primer día hábil. Mientras el
 * informe no exista se sigue ofreciendo (si el servicio estuvo apagado ese día, se genera al volver).
 */
export function periodoQueSeDebeGenerar(hoy: string): string | null {
  const anterior = periodoAnterior(periodoDe(hoy));
  return hoy >= primerDiaHabilTrasElCierre(anterior) ? anterior : null;
}

export const puedeRegenerarse = (estado: EstadoInformeTrimestral): boolean => estado === 'borrador';
export const puedeEnviarse = (estado: EstadoInformeTrimestral): boolean => estado === 'borrador';
export const puedeConocerse = (estado: EstadoInformeTrimestral): boolean => estado === 'enviado';

/** Días sin ingresar a partir de los cuales la revisión de accesos destaca una cuenta. */
export const DIAS_DE_INACTIVIDAD_EN_REVISION = 90;

export function estaInactivo(ultimoIngreso: string | null, hoy: string): boolean {
  if (ultimoIngreso === null) return true;
  return ultimoIngreso < sumarDias(hoy, -DIAS_DE_INACTIVIDAD_EN_REVISION);
}
