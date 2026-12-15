import type { PersonaDelDirectorio, RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import { useAvisos } from '@sigaud/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorApi, solicitar } from '../api/cliente';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';

const RUTA = '/api/v1/configuracion';
export const CLAVE_CONFIGURACION = ['configuracion', 'auditoria'] as const;

export function useConfiguracion() {
  return useQuery({
    queryKey: CLAVE_CONFIGURACION,
    queryFn: () => solicitar<RespuestaConfiguracionAuditoria>('GET', `${RUTA}/auditoria`),
  });
}

/** Cuentas del directorio disponibles para agregar al equipo (solo activas y que aún no integran el equipo). */
export function usePersonasDelDirectorio() {
  return useQuery({
    queryKey: ['configuracion', 'personas-directorio'] as const,
    queryFn: () => solicitar<PersonaDelDirectorio[]>('GET', `${RUTA}/personas-directorio`),
  });
}

interface Cambio {
  metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  ruta: string;
  cuerpo?: unknown;
}

/**
 * Guarda un cambio de configuración y recarga la configuración completa. Si otra persona se adelantó
 * (`CONFLICTO_VERSION`) igual se recarga, para que la pantalla muestre lo vigente y se pueda reintentar.
 * El que llama decide si muestra el aviso «Guardado»; los errores los muestra quien llama o el aviso general.
 */
export function useGuardarConfiguracion() {
  const clienteConsultas = useQueryClient();
  const avisos = useAvisos();
  const mutacion = useMutation({
    mutationFn: ({ metodo, ruta, cuerpo }: Cambio) =>
      solicitar<unknown>(metodo, `${RUTA}${ruta}`, cuerpo === undefined ? {} : { cuerpo }),
    onSettled: async (_datos, error) => {
      if (!error || (error instanceof ErrorApi && error.codigo === 'CONFLICTO_VERSION')) {
        await clienteConsultas.invalidateQueries({ queryKey: CLAVE_CONFIGURACION });
      }
    },
  });

  /** Guarda y avisa «Guardado»; relanza el error para que el campo muestre qué pasó. */
  async function guardar<T = unknown>(
    cambio: Cambio,
    mensaje = t('configuracion.guardado'),
  ): Promise<T> {
    const resultado = (await mutacion.mutateAsync(cambio)) as T;
    avisos.mostrar(mensaje);
    return resultado;
  }

  /** Igual que `guardar`, pero el error se muestra como aviso (para botones sin campo asociado). */
  async function guardarConAviso<T = unknown>(
    cambio: Cambio,
    mensaje?: string,
  ): Promise<T | undefined> {
    try {
      return await guardar<T>(cambio, mensaje);
    } catch (error) {
      avisos.mostrar(textoDeFallo(error), 'error');
      return undefined;
    }
  }

  return { guardar, guardarConAviso, guardando: mutacion.isPending };
}
