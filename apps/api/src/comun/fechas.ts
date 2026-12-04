/**
 * Fechas de negocio (07 §3.8): "hoy" se calcula en la zona horaria configurada de la cooperativa y
 * no en la del servidor, porque un vencimiento cambia de día a medianoche de la cooperativa.
 */

/**
 * Crear un `Intl.DateTimeFormat` cuesta cientos de microsegundos; el dashboard y la bandeja convierten decenas de miles
 * de fechas por petición. Se crea uno por zona horaria y se reutiliza (T-707).
 */
const formateadoresDeDia = new Map<string, Intl.DateTimeFormat>();
const formateadoresDeHora = new Map<string, Intl.DateTimeFormat>();

function formateadorDeDia(zonaHoraria: string): Intl.DateTimeFormat {
  let formateador = formateadoresDeDia.get(zonaHoraria);
  if (!formateador) {
    formateador = new Intl.DateTimeFormat('en-CA', {
      timeZone: zonaHoraria,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formateadoresDeDia.set(zonaHoraria, formateador);
  }
  return formateador;
}

function formateadorDeHora(zonaHoraria: string): Intl.DateTimeFormat {
  let formateador = formateadoresDeHora.get(zonaHoraria);
  if (!formateador) {
    formateador = new Intl.DateTimeFormat('en-GB', {
      timeZone: zonaHoraria,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formateadoresDeHora.set(zonaHoraria, formateador);
  }
  return formateador;
}

/**
 * Día civil (`AAAA-MM-DD`) de cada tramo de 15 minutos, por zona horaria. Todos los desfases horarios vigentes son
 * múltiplos de 15 minutos, así que la medianoche local cae siempre en el borde de un tramo y un tramo nunca cruza dos
 * días: basta calcularlo una vez por tramo. Con 10 000 hallazgos el dashboard convierte decenas de miles de fechas que
 * caen en pocos tramos (T-707).
 */
const TRAMO_MS = 15 * 60 * 1000;
const MAXIMO_TRAMOS_POR_ZONA = 50_000;
const diasPorTramo = new Map<string, Map<number, string>>();

function diaCivil(momento: Date, zonaHoraria: string): string {
  const tramo = Math.floor(momento.getTime() / TRAMO_MS);
  let delTramo = diasPorTramo.get(zonaHoraria);
  if (!delTramo) {
    delTramo = new Map();
    diasPorTramo.set(zonaHoraria, delTramo);
  }
  const guardado = delTramo.get(tramo);
  if (guardado !== undefined) return guardado;
  const partes = formateadorDeDia(zonaHoraria).formatToParts(momento);
  const valor = (tipo: 'year' | 'month' | 'day'): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  const dia = `${valor('year')}-${valor('month')}-${valor('day')}`;
  // La memoria no crece sin límite: al llenarse se vacía y se vuelve a llenar con lo que se use.
  if (delTramo.size >= MAXIMO_TRAMOS_POR_ZONA) delTramo.clear();
  delTramo.set(tramo, dia);
  return dia;
}

/**
 * Devuelve la fecha civil de `momento` en la zona horaria indicada, como medianoche UTC. Es la
 * forma en que se guardan y comparan las columnas `date` (fecha compromiso, suplencias, etc.).
 */
export function fechaDeNegocio(momento: Date, zonaHoraria: string): Date {
  return new Date(`${diaCivil(momento, zonaHoraria)}T00:00:00.000Z`);
}

/** Texto `AAAA-MM-DD` de una fecha de negocio, como lo entrega la API (05 §1). */
export function formatearFechaNegocio(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/** Hora del día (`HH:MM`, 24 h) de `momento` en la zona horaria indicada. */
export function horaDeNegocio(momento: Date, zonaHoraria: string): string {
  const partes = formateadorDeHora(zonaHoraria).formatToParts(momento);
  const valor = (tipo: 'hour' | 'minute'): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? '00';
  return `${valor('hour')}:${valor('minute')}`;
}
