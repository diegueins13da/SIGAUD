import type { RespuestaBandeja, ResumenPersonal } from '@sigaud/shared';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

/** La bandeja y el contador de la barra lateral comparten esta consulta, y se recargan al hacer cualquier cambio. */
export const CLAVE_BANDEJA = ['bandeja'] as const;
const REFRESCO_MS = 60_000;

export function useBandeja() {
  return useQuery({
    queryKey: CLAVE_BANDEJA,
    queryFn: () => solicitar<RespuestaBandeja>('GET', '/api/v1/bandeja', { cuerpoCompleto: true }),
    refetchInterval: REFRESCO_MS,
    refetchOnWindowFocus: true,
  });
}

/** Lo propio de quien abre la bandeja; cuelga de `['bandeja']`, así que se recarga con cualquier cambio. */
export function useResumenPersonal() {
  return useQuery({
    queryKey: [...CLAVE_BANDEJA, 'resumen'],
    queryFn: () => solicitar<ResumenPersonal>('GET', '/api/v1/bandeja/resumen'),
  });
}
