import type { InformeReportable, RespuestaReporteInforme } from '@sigaud/shared';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

const RUTA = '/api/v1/reportes/informes';

/** Los informes emitidos que se pueden reportar. */
export function useInformesReportables() {
  return useQuery({
    queryKey: ['reportes', 'informes'],
    queryFn: () => solicitar<InformeReportable[]>('GET', RUTA),
  });
}

/** El reporte de un informe se recalcula en cada consulta: refleja el estado de los hallazgos de hoy. */
export function useReporteInforme(id: string) {
  return useQuery({
    queryKey: ['reportes', 'informe', id],
    queryFn: () => solicitar<RespuestaReporteInforme>('GET', `${RUTA}/${encodeURIComponent(id)}`),
    // Un informe que no existe o que no se puede ver responde 404: reintentar no lo cambia.
    retry: false,
  });
}

/** Dirección de descarga del reporte en Excel o PDF; el navegador la baja con la sesión abierta. */
export const rutaDeDescarga = (id: string, formato: 'xlsx' | 'pdf'): string =>
  `${RUTA}/${encodeURIComponent(id)}?formato=${formato}`;
