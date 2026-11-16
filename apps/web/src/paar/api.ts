import type {
  RespuestaActividad,
  RespuestaCambioPlan,
  RespuestaCargoNotificable,
  RespuestaIndicador,
  RespuestaSolicitudCambio,
  RespuestaAgregarDesdeCatalogo,
  RespuestaCapacidad,
  RespuestaCatalogoNormativo,
  RespuestaMapaCalor,
  RespuestaPlan,
  RespuestaPrioridad,
  RespuestaUnidad,
} from '@sigaud/shared';
import { useAvisos } from '@sigaud/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorApi, solicitar } from '../api/cliente';
import { textoDeFallo } from '../api/mensajes';
import { CLAVE_BANDEJA } from '../bandeja/api';
import { t } from '../i18n/textos';

const RUTA = '/api/v1/planes';

export interface ResumenPlan {
  anio: number;
  estado: 'borrador' | 'aprobado' | 'enviado';
  numeroActaAprobacion: string | null;
  enviadoEn: string | null;
  version: number;
}

/** Todo lo del PAAR cuelga de `['paar']`: una mutación lo invalida entero y se recarga solo lo que está en pantalla. */
const clavePaar = (...resto: (string | number)[]) => ['paar', ...resto] as const;

export function usePlanes() {
  return useQuery({
    queryKey: clavePaar('lista'),
    queryFn: () => solicitar<ResumenPlan[]>('GET', RUTA),
  });
}

export function usePlan(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'plan'),
    queryFn: () => solicitar<RespuestaPlan>('GET', `${RUTA}/${String(anio)}`),
  });
}

export function useUnidades(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'unidades'),
    queryFn: () => solicitar<RespuestaUnidad[]>('GET', `${RUTA}/${String(anio)}/unidades`),
  });
}

export function useActividades(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'actividades'),
    queryFn: () => solicitar<RespuestaActividad[]>('GET', `${RUTA}/${String(anio)}/actividades`),
  });
}

export function useCatalogoNormativo(anio: number, habilitado: boolean) {
  return useQuery({
    queryKey: clavePaar(anio, 'catalogo'),
    queryFn: () =>
      solicitar<RespuestaCatalogoNormativo[]>('GET', `${RUTA}/${String(anio)}/catalogo-normativo`),
    enabled: habilitado,
  });
}

export type ResultadoCatalogo = RespuestaAgregarDesdeCatalogo;

export function useCargos() {
  return useQuery({
    queryKey: ['cargos'],
    queryFn: () => solicitar<RespuestaCargoNotificable[]>('GET', '/api/v1/cargos'),
  });
}

export function useIndicadores(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'indicadores'),
    queryFn: () => solicitar<RespuestaIndicador[]>('GET', `${RUTA}/${String(anio)}/indicadores`),
  });
}

export function useSolicitudes(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'solicitudes'),
    queryFn: () =>
      solicitar<RespuestaSolicitudCambio[]>('GET', `${RUTA}/${String(anio)}/solicitudes-cambio`),
  });
}

export interface PaginaCambios {
  datos: RespuestaCambioPlan[];
  pagina: number;
  tamanoPagina: number;
  total: number;
}

export function useCambios(anio: number, pagina: number, fase: 'todas' | 'borrador' | 'formal') {
  return useQuery({
    queryKey: clavePaar(anio, 'cambios', pagina, fase),
    queryFn: () =>
      solicitar<PaginaCambios>(
        'GET',
        `${RUTA}/${String(anio)}/cambios?pagina=${String(pagina)}&tamanoPagina=${String(TAMANO_PAGINA_CAMBIOS)}${fase === 'todas' ? '' : `&fase=${fase}`}`,
        { cuerpoCompleto: true },
      ),
    // Al cambiar de página se sigue viendo la anterior hasta que llega la nueva: la tabla no parpadea ni desaparece.
    placeholderData: keepPreviousData,
  });
}

export const TAMANO_PAGINA_CAMBIOS = 20;

export function useMapaCalor(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'mapa'),
    queryFn: () => solicitar<RespuestaMapaCalor>('GET', `${RUTA}/${String(anio)}/mapa-calor`),
  });
}

export function usePrioridad(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'prioridad'),
    queryFn: () => solicitar<RespuestaPrioridad>('GET', `${RUTA}/${String(anio)}/prioridad`),
  });
}

export function useCapacidad(anio: number) {
  return useQuery({
    queryKey: clavePaar(anio, 'capacidad'),
    queryFn: () => solicitar<RespuestaCapacidad>('GET', `${RUTA}/${String(anio)}/capacidad`),
  });
}

interface Cambio {
  metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Ruta relativa a `/api/v1/planes`, por ejemplo `''` o `/2027/aprobar`. */
  ruta: string;
  cuerpo?: unknown;
}

/**
 * Ejecuta un cambio del PAAR y recarga lo que está en pantalla. Si otra persona se adelantó
 * (`CONFLICTO_VERSION`) igual se recarga, para mostrar lo vigente. `ejecutar` relanza el error para que
 * el formulario lo muestre; `ejecutarConAviso` lo muestra como aviso y devuelve si salió bien (botones sin formulario).
 */
export function useCambioPlan() {
  const clienteConsultas = useQueryClient();
  const avisos = useAvisos();
  const mutacion = useMutation({
    mutationFn: ({ metodo, ruta, cuerpo }: Cambio) =>
      solicitar<unknown>(metodo, `${RUTA}${ruta}`, cuerpo === undefined ? {} : { cuerpo }),
    onSettled: async (_datos, error) => {
      if (!error || (error instanceof ErrorApi && error.codigo === 'CONFLICTO_VERSION')) {
        await Promise.all([
          clienteConsultas.invalidateQueries({ queryKey: ['paar'] }),
          clienteConsultas.invalidateQueries({ queryKey: CLAVE_BANDEJA }),
          clienteConsultas.invalidateQueries({ queryKey: ['notificaciones'] }),
        ]);
      }
    },
  });

  async function ejecutar<T = unknown>(
    cambio: Cambio,
    mensaje: string | ((resultado: T) => string) = t('paar.guardado'),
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
