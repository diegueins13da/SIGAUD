import type { InformeReportable } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  EstadoVacio,
  Esqueleto,
  Paginador,
  Tabla,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, BarChart3, FileBarChart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { useInformesReportables } from './api';

const TAMANO_PAGINA = 15;
const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' });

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

  return (
    <>
      <CabeceraPagina titulo={t('reportes.titulo')} subtitulo={t('reportes.subtitulo')} />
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
