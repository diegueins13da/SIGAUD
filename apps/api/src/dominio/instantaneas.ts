/**
 * Fotografía mensual de los indicadores. Un indicador describe un estado, no un evento (cuántos hallazgos están
 * vencidos hoy), así que su valor de hace un mes solo se conoce si ese día se guardó. Estas funciones puras deciden a
 * qué mes pertenece la foto y con cuál se compara.
 */

/** El mes que la foto tomada en `hoy` cierra: el anterior al de `hoy`, como `AAAA-MM`. */
export function periodoQueCierra(hoy: string): string {
  const [anio = 0, mes = 1] = hoy.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 2, 1));
  return `${String(fecha.getUTCFullYear())}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface FotoDeIndicador {
  readonly clave: string;
  readonly valor: number | null;
  /** `AAAA-MM-DD`: el día en que se tomó la foto. */
  readonly corteEl: string;
}

/**
 * La foto más reciente de cada indicador tomada **antes** de `hoy`. La del mismo día no sirve para comparar: daría
 * siempre «sin cambios». Con varias fotos de un mismo indicador gana la de corte más reciente.
 */
export function fotosParaComparar(
  fotos: readonly FotoDeIndicador[],
  hoy: string,
): Map<string, FotoDeIndicador> {
  const elegidas = new Map<string, FotoDeIndicador>();
  for (const foto of fotos) {
    if (foto.corteEl >= hoy) continue;
    const actual = elegidas.get(foto.clave);
    if (!actual || foto.corteEl > actual.corteEl) elegidas.set(foto.clave, foto);
  }
  return elegidas;
}

/** `valor - anterior`, redondeado a un decimal para que los porcentajes no arrastren ruido de coma flotante. */
export function variacionDe(valor: number | null, anterior: number | null): number | null {
  if (valor === null || anterior === null) return null;
  return Math.round((valor - anterior) * 10) / 10;
}
