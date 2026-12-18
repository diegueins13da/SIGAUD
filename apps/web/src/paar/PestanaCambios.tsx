import type { RespuestaCambioPlan, RespuestaPlan } from '@sigaud/shared';
import {
  Boton,
  CampoSeleccion,
  type ColumnaTabla,
  Esqueleto,
  EstadoVacio,
  Pildora,
  Tabla,
  Tarjeta,
} from '@sigaud/ui';
import { AlertCircle, Download } from 'lucide-react';
import { useState } from 'react';
import { t } from '../i18n/textos';
import { TAMANO_PAGINA_CAMBIOS, useCambios } from './api';

type Fase = 'todas' | 'borrador' | 'formal';

const formatoFecha = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * Pestaña «Cambios» (RF-19): el historial inmutable del PAAR, del más reciente al más antiguo. Separa lo
 * hecho mientras era borrador de lo formal (después de aprobarlo) y se descarga como CSV.
 */
export function PestanaCambios({ plan }: { plan: RespuestaPlan }) {
  const [pagina, setPagina] = useState(1);
  const [fase, setFase] = useState<Fase>('todas');
  const consulta = useCambios(plan.anio, pagina, fase);

  const columnas: ColumnaTabla<RespuestaCambioPlan>[] = [
    {
      clave: 'fecha',
      titulo: t('paar.historial.fecha'),
      celda: (fila) => formatoFecha.format(new Date(fila.ocurridoEn)),
    },
    {
      clave: 'persona',
      titulo: t('paar.historial.persona'),
      celda: (fila) => (
        <>
          {fila.nombreActor}
          <span className="sg-cronograma__detalle">{fila.rolActor}</span>
        </>
      ),
    },
    {
      clave: 'cambio',
      titulo: t('paar.historial.cambio'),
      celda: (fila) => (
        <>
          <strong>{fila.objeto}</strong>
          {fila.faseBorrador ? (
            <Pildora tono="neutro">{t('paar.historial.borrador')}</Pildora>
          ) : null}
        </>
      ),
    },
    {
      clave: 'antesDespues',
      titulo: t('paar.historial.antesDespues'),
      celda: (fila) =>
        fila.antes !== null && fila.despues !== null
          ? t('paar.historial.deA', { antes: fila.antes, despues: fila.despues })
          : (fila.despues ?? fila.antes ?? ''),
    },
    {
      clave: 'motivo',
      titulo: t('paar.historial.motivo'),
      celda: (fila) => fila.motivo ?? '',
    },
  ];

  const totalPaginas = Math.max(1, Math.ceil((consulta.data?.total ?? 0) / TAMANO_PAGINA_CAMBIOS));

  return (
    <Tarjeta
      titulo={t('paar.historial.titulo')}
      acciones={
        <a
          className="sg-boton sg-boton--secundario"
          href={`/api/v1/planes/${String(plan.anio)}/cambios?formato=csv${fase === 'todas' ? '' : `&fase=${fase}`}`}
          download
        >
          <Download size={16} aria-hidden="true" /> {t('paar.historial.descargar')}
        </a>
      }
    >
      <p className="configuracion__ayuda">{t('paar.historial.descripcion')}</p>
      <CampoSeleccion
        etiqueta={t('paar.historial.fase')}
        value={fase}
        opciones={[
          { valor: 'todas', etiqueta: t('paar.historial.faseTodas') },
          { valor: 'formal', etiqueta: t('paar.historial.faseFormal') },
          { valor: 'borrador', etiqueta: t('paar.historial.faseBorrador') },
        ]}
        onChange={(e) => {
          const nueva = e.target.value;
          if (nueva === 'todas' || nueva === 'borrador' || nueva === 'formal') {
            setFase(nueva);
            setPagina(1);
          }
        }}
      />
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('paar.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={28} />} titulo={t('paar.errorCarga')} />
      ) : null}
      {consulta.data ? (
        <>
          <Tabla
            descripcion={t('paar.historial.tabla')}
            columnas={columnas}
            filas={consulta.data.datos}
            clave={(fila) => fila.id}
            vacio={<EstadoVacio titulo={t('paar.historial.vacio')} />}
          />
          <nav className="configuracion__acciones" aria-label={t('paar.historial.paginacion')}>
            <Boton
              variante="secundario"
              disabled={pagina <= 1}
              onClick={() => {
                setPagina((actual) => Math.max(1, actual - 1));
              }}
            >
              {t('paar.historial.anterior')}
            </Boton>
            <span role="status">{t('paar.historial.pagina', { pagina, total: totalPaginas })}</span>
            <Boton
              variante="secundario"
              disabled={pagina >= totalPaginas}
              onClick={() => {
                setPagina((actual) => actual + 1);
              }}
            >
              {t('paar.historial.siguiente')}
            </Boton>
          </nav>
        </>
      ) : null}
    </Tarjeta>
  );
}
