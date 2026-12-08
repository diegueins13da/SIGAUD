import type { RespuestaDetalleInforme, RespuestaResumenInforme } from '@sigaud/shared';
import { useAvisos } from '@sigaud/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorApi, solicitar } from '../api/cliente';
import { textoDeFallo } from '../api/mensajes';
import { CLAVE_BANDEJA } from '../bandeja/api';
import { t } from '../i18n/textos';

const RUTA = '/api/v1/informes';

export const TAMANO_PAGINA_INFORMES = 20;

export interface FiltroInformes {
  estado: string;
  origen: string;
  pagina: number;
}

export interface PaginaInformes {
  datos: RespuestaResumenInforme[];
  pagina: number;
  tamanoPagina: number;
  total: number;
}

/** Todo lo de informes cuelga de `['informes']`: una mutación lo invalida entero. */
const claveInformes = (...resto: (string | number)[]) => ['informes', ...resto] as const;

export function useInformes(filtro: FiltroInformes) {
  const parametros = new URLSearchParams({
    pagina: String(filtro.pagina),
    tamanoPagina: String(TAMANO_PAGINA_INFORMES),
  });
  if (filtro.estado !== '') parametros.set('estado', filtro.estado);
  if (filtro.origen !== '') parametros.set('origen', filtro.origen);
  return useQuery({
    queryKey: claveInformes('lista', filtro.estado, filtro.origen, filtro.pagina),
    queryFn: () =>
      solicitar<PaginaInformes>('GET', `${RUTA}?${parametros.toString()}`, {
        cuerpoCompleto: true,
      }),
    placeholderData: keepPreviousData,
  });
}

/** Un identificador de informe es un UUID; otra cosa (p. ej. «nuevo») no puede ser un informe. */
export const IDENTIFICADOR_INFORME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useInforme(id: string) {
  return useQuery({
    queryKey: claveInformes('detalle', id),
    queryFn: () => solicitar<RespuestaDetalleInforme>('GET', `${RUTA}/${id}`),
    // Sin consulta cuando el identificador no es un UUID: no hay nada que pedir a la API.
    enabled: IDENTIFICADOR_INFORME.test(id),
  });
}

interface Cambio {
  metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Ruta relativa a `/api/v1/informes`, por ejemplo `''` o `/{id}/emitir`. */
  ruta: string;
  /** Ruta completa de la API, para lo que no cuelga de `/informes` (por ejemplo, `/api/v1/papeles-trabajo/{id}`). */
  rutaCompleta?: string;
  cuerpo?: unknown;
  formulario?: FormData;
}

/**
 * Ejecuta un cambio sobre los informes y recarga lo que está en pantalla. `ejecutar` relanza el error para
 * que el formulario lo muestre; `ejecutarConAviso` lo muestra como aviso y devuelve si salió bien.
 */
export function useCambioInforme() {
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
          clienteConsultas.invalidateQueries({ queryKey: ['informes'] }),
          clienteConsultas.invalidateQueries({ queryKey: CLAVE_BANDEJA }),
          clienteConsultas.invalidateQueries({ queryKey: ['notificaciones'] }),
        ]);
      }
    },
  });

  async function ejecutar<T = unknown>(
    cambio: Cambio,
    mensaje: string | ((resultado: T) => string) = t('informes.editar.guardado'),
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

/** Dirección de descarga de un archivo: pasa siempre por la API, que controla el acceso (03 §7). */
export const direccionDeArchivo = (archivoId: string): string => `/api/v1/archivos/${archivoId}`;
