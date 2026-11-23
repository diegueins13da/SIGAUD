import type { RespuestaPanelArea, RespuestaTablero, RespuestaVistaHallazgos } from '@sigaud/shared';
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

/** Vista de hallazgos (H2 a H7): se recalcula en cada consulta con las fechas guardadas. */
export function useVistaHallazgos(origen: string) {
  return useQuery({
    queryKey: ['tablero', 'hallazgos', origen],
    queryFn: () =>
      solicitar<RespuestaVistaHallazgos>(
        'GET',
        `/api/v1/tablero/hallazgos${origen ? `?origen=${origen}` : ''}`,
      ),
    placeholderData: keepPreviousData,
  });
}

/** El panel del Auditado: solo los hallazgos de sus cargos. */
export const useMiPanel = () =>
  useQuery({
    queryKey: ['tablero', 'mi-area'],
    queryFn: () => solicitar<RespuestaPanelArea>('GET', '/api/v1/tablero/mi-area'),
  });
