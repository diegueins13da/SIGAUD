import type {
  RespuestaAccesoEvidencia,
  RespuestaDetalleHallazgo,
  RespuestaResumenHallazgo,
} from '@sigaud/shared';
import { useAvisos } from '@sigaud/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorApi, solicitar } from '../api/cliente';
import { CLAVE_BANDEJA } from '../bandeja/api';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';

const RUTA = '/api/v1/hallazgos';

export const TAMANO_PAGINA_HALLAZGOS = 20;

export interface FiltroHallazgos {
  estado: string;
  riesgo: string;
  origen: string;
  alerta: string;
  pagina: number;
}

export interface PaginaHallazgos {
  datos: RespuestaResumenHallazgo[];
  pagina: number;
  tamanoPagina: number;
  total: number;
}

/** Los hallazgos de la lista y el detalle se recargan juntos con los informes: un cambio toca a ambos. */
const claveHallazgos = (...resto: (string | number)[]) => ['hallazgos', ...resto] as const;

function parametrosDe(filtro: Partial<FiltroHallazgos>): URLSearchParams {
  const parametros = new URLSearchParams();
  for (const clave of ['estado', 'riesgo', 'origen', 'alerta'] as const) {
    // eslint-disable-next-line security/detect-object-injection -- la clave sale de una lista fija del código
    const valor = filtro[clave];
    if (valor) parametros.set(clave, valor);
  }
  return parametros;
}

export function useHallazgos(filtro: FiltroHallazgos) {
  const parametros = parametrosDe(filtro);
  parametros.set('pagina', String(filtro.pagina));
  parametros.set('tamanoPagina', String(TAMANO_PAGINA_HALLAZGOS));
  return useQuery({
    queryKey: claveHallazgos('lista', ...[...parametros.values()]),
    queryFn: () =>
      solicitar<PaginaHallazgos>('GET', `${RUTA}?${parametros.toString()}`, {
        cuerpoCompleto: true,
      }),
    placeholderData: keepPreviousData,
  });
}

/** Dirección de la exportación a Excel con el mismo filtro de la pantalla. */
export function direccionDeExportacion(filtro: Partial<FiltroHallazgos>): string {
  const parametros = parametrosDe(filtro);
  parametros.set('formato', 'csv');
  return `${RUTA}?${parametros.toString()}`;
}

export function useHallazgosDelInforme(informeId: string) {
  return useQuery({
    queryKey: claveHallazgos('informe', informeId),
    queryFn: () =>
      solicitar<PaginaHallazgos>('GET', `${RUTA}?informeId=${informeId}&tamanoPagina=100`, {
        cuerpoCompleto: true,
      }),
  });
}

export function useHallazgo(id: string, habilitado: boolean) {
  return useQuery({
    queryKey: claveHallazgos('detalle', id),
    queryFn: () => solicitar<RespuestaDetalleHallazgo>('GET', `${RUTA}/${id}`),
    enabled: habilitado,
  });
}

/** Quién abrió cada evidencia del hallazgo (RF-46, RF-52). Para el equipo de auditoría. */
export function useAccesosEvidencias(id: string) {
  return useQuery({
    queryKey: claveHallazgos('accesos', id),
    queryFn: () => solicitar<RespuestaAccesoEvidencia[]>('GET', `${RUTA}/${id}/accesos-evidencias`),
  });
}

interface Cambio {
  metodo: 'POST' | 'PATCH' | 'DELETE';
  /** Ruta relativa a `/api/v1/hallazgos`, por ejemplo `''` o `/{id}`. */
  ruta: string;
  /** Ruta completa de la API, para lo que no cuelga de `/hallazgos` (por ejemplo, `/api/v1/evidencias/{id}`). */
  rutaCompleta?: string;
  cuerpo?: unknown;
  /** Archivos a subir (*multipart*). */
  formulario?: FormData;
}

/** Ejecuta un cambio y recarga los hallazgos y los informes (el detalle de un informe cuenta sus hallazgos). */
export function useCambioHallazgo() {
  const clienteConsultas = useQueryClient();
  const avisos = useAvisos();
  const mutacion = useMutation({
    mutationFn: ({ metodo, ruta, rutaCompleta, cuerpo, formulario }: Cambio) =>
      solicitar<unknown>(metodo, rutaCompleta ?? `${RUTA}${ruta}`, {
        ...(cuerpo === undefined ? {} : { cuerpo }),
        ...(formulario ? { formulario } : {}),
      }),
    onSettled: async (_datos, error) => {
      if (!error || (error instanceof ErrorApi && error.codigo === 'CONFLICTO_VERSION')) {
        await Promise.all([
          clienteConsultas.invalidateQueries({ queryKey: ['hallazgos'] }),
          clienteConsultas.invalidateQueries({ queryKey: ['informes'] }),
          // Un cambio mueve pendientes de una persona a otra: la bandeja y la campana se recargan.
          clienteConsultas.invalidateQueries({ queryKey: CLAVE_BANDEJA }),
          clienteConsultas.invalidateQueries({ queryKey: ['notificaciones'] }),
        ]);
      }
    },
  });

  async function ejecutar<T = unknown>(
    cambio: Cambio,
    mensaje: string | ((resultado: T) => string) = t('hallazgos.formulario.guardado'),
  ): Promise<T> {
    const resultado = (await mutacion.mutateAsync(cambio)) as T;
    avisos.mostrar(typeof mensaje === 'function' ? mensaje(resultado) : mensaje);
    return resultado;
  }

  async function ejecutarConAviso(cambio: Cambio, mensaje?: string): Promise<{ exito: boolean }> {
    try {
      await ejecutar(cambio, mensaje);
      return { exito: true };
    } catch (error) {
      avisos.mostrar(textoDeFallo(error), 'error');
      return { exito: false };
    }
  }

  return { ejecutar, ejecutarConAviso, ejecutando: mutacion.isPending };
}
