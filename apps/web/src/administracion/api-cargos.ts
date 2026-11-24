import type {
  DatosDelTraspaso,
  EntradaCambioDeTitular,
  EntradaCrearCargo,
  EntradaSuplencia,
  PrevisualizacionTraspaso,
  RespuestaAreaSugerida,
  RespuestaCargo,
} from '@sigaud/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

const RUTA = '/api/v1/administracion/cargos';
const CLAVE = ['administracion', 'cargos'] as const;

export function useCargosAdministracion() {
  return useQuery({
    queryKey: CLAVE,
    queryFn: () => solicitar<RespuestaCargo[]>('GET', RUTA),
  });
}

/** Áreas habituales de una cooperativa (ADR-069). Cuelga de la misma clave: crear un cargo la recarga. */
export function useAreasSugeridas() {
  return useQuery({
    queryKey: [...CLAVE, 'sugeridas'],
    queryFn: () => solicitar<RespuestaAreaSugerida[]>('GET', `${RUTA}/areas-sugeridas`),
  });
}

/** Cualquier cambio sobre los cargos recarga el listado completo (los contadores y la suplencia vigente cambian juntos). */
function useCambio<Entrada, Salida = unknown>(accion: (entrada: Entrada) => Promise<Salida>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSettled: async () => {
      await cliente.invalidateQueries({ queryKey: CLAVE });
      // Las áreas que representa cada persona salen de los titulares de los cargos.
      await cliente.invalidateQueries({ queryKey: ['administracion', 'usuarios'] });
    },
  });
}

export const useCrearCargo = () =>
  useCambio((entrada: EntradaCrearCargo) => solicitar('POST', RUTA, { cuerpo: entrada }));

export const useActualizarCargo = () =>
  useCambio(({ id, ...cuerpo }: { id: string; version: number } & Record<string, unknown>) =>
    solicitar('PATCH', `${RUTA}/${id}`, { cuerpo }),
  );

export const useEliminarCargo = () =>
  useCambio(({ id, motivo }: { id: string; motivo: string }) =>
    solicitar('DELETE', `${RUTA}/${id}`, { cuerpo: { motivo } }),
  );

export const useCambiarTitular = () =>
  useCambio(({ id, ...cuerpo }: { id: string } & EntradaCambioDeTitular) =>
    solicitar('POST', `${RUTA}/${id}/cambio-titular`, { cuerpo }),
  );

export const usePrevisualizarTraspaso = () =>
  useMutation({
    mutationFn: ({ id, ...cuerpo }: { id: string } & EntradaCambioDeTitular) =>
      solicitar<PrevisualizacionTraspaso>('POST', `${RUTA}/${id}/cambio-titular/previsualizar`, {
        cuerpo,
      }),
  });

export const useAgregarSuplencia = () =>
  useCambio(({ id, ...cuerpo }: { id: string } & EntradaSuplencia) =>
    solicitar('POST', `${RUTA}/${id}/suplencias`, { cuerpo }),
  );

export const useTerminarSuplencia = () =>
  useCambio((id: string) => solicitar('DELETE', `/api/v1/administracion/suplencias/${id}`));

// ───── Enlace público de traspaso ─────

export const verTraspaso = (token: string) =>
  solicitar<DatosDelTraspaso>('GET', `/api/v1/traspaso/${encodeURIComponent(token)}`, {
    sinAvisoDeExpiracion: true,
  });

export const confirmarTraspaso = (token: string) =>
  solicitar<unknown>('POST', `/api/v1/traspaso/${encodeURIComponent(token)}/confirmar`, {
    sinAvisoDeExpiracion: true,
  });
