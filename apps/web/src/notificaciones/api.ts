import type { RespuestaListaNotificaciones } from '@sigaud/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

const RUTA = '/api/v1/notificaciones';
const CLAVE = ['notificaciones'] as const;
/** La campana se refresca sola cada minuto y al volver a la ventana. */
const REFRESCO_MS = 60_000;

export function useNotificaciones() {
  return useQuery({
    queryKey: CLAVE,
    queryFn: () => solicitar<RespuestaListaNotificaciones>('GET', RUTA, { cuerpoCompleto: true }),
    refetchInterval: REFRESCO_MS,
    refetchOnWindowFocus: true,
  });
}

export function useMarcarLeida() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => solicitar<undefined>('POST', `${RUTA}/${id}/leer`),
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVE }),
  });
}

export function useMarcarTodasLeidas() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: () => solicitar<undefined>('POST', `${RUTA}/leer-todas`),
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVE }),
  });
}
