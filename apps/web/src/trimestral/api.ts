import type {
  EntradaCertificarRevisionAcceso,
  RespuestaRevisionAcceso,
  RespuestaRevisionPendiente,
  RespuestaTrimestral,
  ResumenTrimestral,
} from '@sigaud/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CLAVE_BANDEJA } from '../bandeja/api';
import { solicitar } from '../api/cliente';

const RUTA = '/api/v1/trimestral';
const CLAVE = ['trimestral'] as const;

export const useInformesTrimestrales = () =>
  useQuery({
    queryKey: [...CLAVE, 'lista'],
    queryFn: () => solicitar<ResumenTrimestral[]>('GET', RUTA),
  });

export const useInformeTrimestral = (periodo: string) =>
  useQuery({
    queryKey: [...CLAVE, periodo],
    queryFn: () => solicitar<RespuestaTrimestral>('GET', `${RUTA}/${periodo}`),
  });

/** Cada cambio recarga el informe, la lista y los pendientes (el menú y la campana cuentan con ellos). */
function useCambio<Entrada>(accion: (entrada: Entrada) => Promise<unknown>) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSettled: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: CLAVE }),
        cliente.invalidateQueries({ queryKey: CLAVE_BANDEJA }),
      ]);
    },
  });
}

export const useGenerarTrimestral = () =>
  useCambio((periodo: string) => solicitar('POST', RUTA, { cuerpo: { periodo } }));

export const useRecalcularTrimestral = () =>
  useCambio((periodo: string) => solicitar('POST', `${RUTA}/${periodo}/recalcular`));

export const useEnviarTrimestral = () =>
  useCambio((periodo: string) => solicitar('POST', `${RUTA}/${periodo}/enviar`));

export const useConocerTrimestral = () =>
  useCambio(({ periodo, acta }: { periodo: string; acta: string }) =>
    solicitar('POST', `${RUTA}/${periodo}/tomar-conocimiento`, { cuerpo: { acta } }),
  );

// ───── Revisión de accesos ─────

const RUTA_REVISION = '/api/v1/revisiones-acceso';
const CLAVE_REVISION = ['revision-accesos'] as const;

export const useRevisionPendiente = () =>
  useQuery({
    queryKey: [...CLAVE_REVISION, 'pendiente'],
    queryFn: () => solicitar<RespuestaRevisionPendiente>('GET', `${RUTA_REVISION}/pendiente`),
  });

export const useRevisionesCertificadas = () =>
  useQuery({
    queryKey: [...CLAVE_REVISION, 'historial'],
    queryFn: () => solicitar<RespuestaRevisionAcceso[]>('GET', RUTA_REVISION),
  });

export function useCertificarRevision() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaCertificarRevisionAcceso) =>
      solicitar<{ id: string }>('POST', RUTA_REVISION, { cuerpo }),
    onSettled: async () => {
      await Promise.all([
        cliente.invalidateQueries({ queryKey: CLAVE_REVISION }),
        cliente.invalidateQueries({ queryKey: CLAVE_BANDEJA }),
        cliente.invalidateQueries({ queryKey: ['administracion', 'usuarios'] }),
      ]);
    },
  });
}
