/**
 * Fechas de negocio (07 §3.8): "hoy" se calcula en la zona horaria configurada de la cooperativa y
 * no en la del servidor, porque un vencimiento cambia de día a medianoche de la cooperativa.
 */

/**
 * Devuelve la fecha civil de `momento` en la zona horaria indicada, como medianoche UTC. Es la
 * forma en que se guardan y comparan las columnas `date` (fecha compromiso, suplencias, etc.).
 */
export function fechaDeNegocio(momento: Date, zonaHoraria: string): Date {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(momento);
  const valor = (tipo: 'year' | 'month' | 'day'): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  return new Date(`${valor('year')}-${valor('month')}-${valor('day')}T00:00:00.000Z`);
}

/** Texto `AAAA-MM-DD` de una fecha de negocio, como lo entrega la API (05 §1). */
export function formatearFechaNegocio(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}
