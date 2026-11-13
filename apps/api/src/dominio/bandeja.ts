import { diasEntre, type ItemBandeja, type TonoItemBandeja } from '@sigaud/shared';

/**
 * Urgencia de un pendiente por su fecha (RF-72). Sin fecha no hay urgencia que medir. Un pendiente que vence
 * hoy o dentro de `diasPorVencer` días ya es «por vencer»: la misma regla de la alerta del hallazgo (RF-50).
 */
export function tonoDeFecha(
  fecha: string | null,
  hoy: string,
  diasPorVencer: number,
): TonoItemBandeja {
  if (fecha === null) return 'neutro';
  const faltan = diasEntre(hoy, fecha);
  if (faltan < 0) return 'vencido';
  return faltan <= diasPorVencer ? 'por_vencer' : 'en_plazo';
}

const PESO_DEL_TONO: Readonly<Record<TonoItemBandeja, number>> = {
  vencido: 0,
  por_vencer: 1,
  en_plazo: 2,
  neutro: 3,
};

/**
 * Orden de la bandeja: primero lo vencido, luego lo que vence pronto, luego lo que tiene plazo y al final lo
 * que no lo tiene. Dentro de cada grupo, la fecha más cercana primero y, a igualdad, el código (resultado estable).
 */
export function ordenarBandeja(items: readonly ItemBandeja[]): ItemBandeja[] {
  return [...items].sort((a, b) => {
    const porTono = PESO_DEL_TONO[a.tono] - PESO_DEL_TONO[b.tono];
    if (porTono !== 0) return porTono;
    if (a.fecha !== b.fecha) {
      if (a.fecha === null) return 1;
      if (b.fecha === null) return -1;
      return a.fecha < b.fecha ? -1 : 1;
    }
    return a.referencia.localeCompare(b.referencia) || a.id.localeCompare(b.id);
  });
}
