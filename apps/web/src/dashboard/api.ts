import type { RespuestaTablero } from '@sigaud/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

/** `origen` vacío es «todos». El dashboard se recalcula en cada consulta: no se guarda nada (RNF-03: menos de 2 s). */
export function useTablero(origen: string) {
  return useQuery({
    queryKey: ['tablero', origen],
    queryFn: () =>
      solicitar<RespuestaTablero>('GET', `/api/v1/tablero${origen ? `?origen=${origen}` : ''}`),
    placeholderData: keepPreviousData,
  });
}
