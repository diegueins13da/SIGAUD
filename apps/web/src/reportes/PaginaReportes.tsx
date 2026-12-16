import type { InformeReportable } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  EstadoVacio,
  Esqueleto,
  Paginador,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, BarChart3, FileBarChart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useSesionActiva } from '../autenticacion/sesion';
import { usePlanes } from '../paar/api';
import { t } from '../i18n/textos';
import { useInformesReportables } from './api';

const TAMANO_PAGINA = 15;
const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' });

/**
 * El plan al que lleva el atajo del resumen mensual: entre los ya aprobados (un borrador casi no tiene qué reportar),
 * el del año en curso o el más reciente anterior; si todos son futuros, el más próximo.
 */
export function planDelReporte(
  planes: readonly { anio: number; estado: string }[],
  anioActual: number,
): number | null {
  const aprobados = planes.filter((plan) => plan.estado !== 'borrador');
  const candidatos = (aprobados.length > 0 ? aprobados : planes).map((plan) => plan.anio);
  const hastaHoy = candidatos.filter((anio) => anio <= anioActual);
  if (hastaHoy.length > 0) return Math.max(...hastaHoy);
  return candidatos.length > 0 ? Math.min(...candidatos) : null;
}

/** `AAAA-MM-DD` como «10 mar 2027», sin que la zona horaria del navegador mueva el día. */
const fechaLegible = (texto: string | null): string =>
  texto === null
    ? t('informes.detalle.sinDato')
    : formatoFecha.format(new Date(`${texto}T00:00:00Z`));

/**
 * Reportes (RF-81): los informes emitidos de los que se puede sacar el reporte de seguimiento. Un borrador no
 * aparece: todavía no tiene seguimiento que reportar.
 */
export default function PaginaReportes() {
  const consulta = useInformesReportables();
  const [pagina, setPagina] = useState(1);
  const filas = consulta.data ?? [];
  const paginas = Math.max(1, Math.ceil(filas.length / TAMANO_PAGINA));
  const paginaActual = Math.min(pagina, paginas);
  const visibles = filas.slice((paginaActual - 1) * TAMANO_PAGINA, paginaActual * TAMANO_PAGINA);

  const columnas: ColumnaTabla<InformeReportable>[] = [
    {
      clave: 'codigo',
      titulo: t('informes.lista.codigo'),
      celda: (fila) => (
        <Link className="sg-codigo sg-codigo--enlace" to={`/reportes/informes/${fila.id}`}>
          {fila.codigo}
        </Link>
      ),
    },
    { clave: 'asunto', titulo: t('informes.lista.asunto'), celda: (fila) => fila.asunto },
    {
      clave: 'origen',
      titulo: t('informes.lista.origen'),
      celda: (fila) => t(`informes.origen.${fila.origen}`),
    },
    {
      clave: 'emitido',
      titulo: t('informes.lista.emitido'),
      celda: (fila) => fechaLegible(fila.emitidoEn),
    },
    {
      clave: 'hallazgos',
      titulo: t('reportes.lista.hallazgos'),
      alineacion: 'derecha',
      celda: (fila) => fila.hallazgos,
    },
    {
      clave: 'ver',
      fijada: true,
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <Link
          className="sg-boton sg-boton--secundario sg-boton--tabla"
          to={`/reportes/informes/${fila.id}`}
          aria-label={t('reportes.lista.verDe', { codigo: fila.codigo })}
        >
          <FileBarChart size={16} aria-hidden="true" /> {t('reportes.lista.ver')}
        </Link>
      ),
    },
  ];

  const sesion = useSesionActiva();
  const planes = usePlanes();
  const puedeVerPlan = sesion.permisos.includes('plan.ver');
  const puedeVerTablero = sesion.permisos.includes('tablero.ver');
  const anioDelPlan = planDelReporte(planes.data ?? [], new Date().getFullYear());

  return (
    <>
      <CabeceraPagina titulo={t('reportes.titulo')} subtitulo={t('reportes.subtitulo')} />
      <Tarjeta titulo={t('reportes.gestion.titulo')}>
        <p className="configuracion__ayuda">{t('reportes.gestion.descripcion')}</p>
        <ul className="reporte__atajos">
          {puedeVerTablero ? (
            <li>
              <Link className="reporte__atajo" to="/reportes/vencidos">
                <strong>{t('reportes.gestion.vencidos.nombre')}</strong>
                <span>{t('reportes.gestion.vencidos.descripcion')}</span>
              </Link>
            </li>
          ) : null}
          {puedeVerPlan ? (
            <li>
              {anioDelPlan ? (
                <Link className="reporte__atajo" to={`/reportes/paar/${String(anioDelPlan)}`}>
                  <strong>{t('reportes.gestion.paar.nombre')}</strong>
                  <span>{t('reportes.gestion.paar.descripcion')}</span>
                </Link>
              ) : (
                <span className="reporte__atajo reporte__atajo--inactivo">
                  <strong>{t('reportes.gestion.paar.nombre')}</strong>
                  <span>
                    {planes.isPending ? t('comun.cargando') : t('reportes.gestion.paar.sinPlan')}
                  </span>
                </span>
              )}
            </li>
          ) : null}
        </ul>
      </Tarjeta>
      <h2 className="reporte__subtitulo">{t('reportes.porInforme.titulo')}</h2>
      <p className="configuracion__ayuda">{t('reportes.porInforme.descripcion')}</p>
      {consulta.isPending ? (
        <Esqueleto forma="tabla" etiqueta={t('reportes.lista.cargando')} />
      ) : null}
      {consulta.isError ? (
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('reportes.lista.error')}
          accion={
            <Boton
              onClick={() => {
                void consulta.refetch();
              }}
            >
              {t('informes.reintentar')}
            </Boton>
          }
        />
      ) : null}
      {consulta.data ? (
        <>
          <Tabla
            descripcion={t('reportes.lista.tabla')}
            columnas={columnas}
            filas={visibles}
            clave={(fila) => fila.id}
            vacio={
              <EstadoVacio
                icono={<BarChart3 size={32} />}
                titulo={t('reportes.lista.vacio')}
                descripcion={t('reportes.lista.vacioDescripcion')}
              />
            }
          />
          <Paginador
            pagina={paginaActual}
            paginas={paginas}
            total={filas.length}
            etiqueta={t('reportes.lista.tabla')}
            alCambiar={setPagina}
          />
        </>
      ) : null}
    </>
  );
}
