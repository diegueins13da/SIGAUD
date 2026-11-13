import {
  ALERTAS_HALLAZGO,
  ESTADOS_HALLAZGO,
  ORIGENES_INFORME,
  RIESGOS_HALLAZGO,
  type RespuestaResumenHallazgo,
} from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  EstadoVacio,
  Tabla,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, Download, ListChecks } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import {
  TAMANO_PAGINA_HALLAZGOS,
  direccionDeExportacion,
  useHallazgos,
  type FiltroHallazgos,
} from './api';
import { AlertaDeHallazgo, RiesgoDeHallazgo, textoDeEstado } from './Etiquetas';
import { PanelHallazgo } from './PanelHallazgo';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });

const opciones = (valores: readonly string[], texto: (valor: string) => string) => [
  { valor: '', etiqueta: t('hallazgos.lista.todos') },
  ...valores.map((valor) => ({ valor, etiqueta: texto(valor) })),
];

/** Lista de hallazgos con filtros, alertas y exportación a Excel (RF-50, RF-53). */
export default function PaginaHallazgos() {
  const [filtro, setFiltro] = useState<FiltroHallazgos>({
    estado: '',
    riesgo: '',
    origen: '',
    alerta: '',
    pagina: 1,
  });
  const consulta = useHallazgos(filtro);
  const [abierto, setAbierto] = useState<string | undefined>(undefined);
  const cambiar = (cambios: Partial<FiltroHallazgos>) => {
    setFiltro({ ...filtro, ...cambios, pagina: 1 });
  };
  const paginas = consulta.data
    ? Math.max(1, Math.ceil(consulta.data.total / TAMANO_PAGINA_HALLAZGOS))
    : 1;
  const filtrado = [filtro.estado, filtro.riesgo, filtro.origen, filtro.alerta].some(
    (valor) => valor !== '',
  );

  const columnas: ColumnaTabla<RespuestaResumenHallazgo>[] = [
    {
      clave: 'codigo',
      titulo: t('hallazgos.lista.codigo'),
      celda: (fila) => (
        <Link to={`/hallazgos/${fila.id}`}>
          <strong>{fila.codigo}</strong>
        </Link>
      ),
    },
    {
      clave: 'titulo',
      titulo: t('hallazgos.lista.titulo'),
      celda: (fila) => (
        <>
          {fila.titulo}
          <span className="sg-cronograma__detalle">
            {t('hallazgos.lista.informe')}:{' '}
            <Link to={`/informes/${fila.informe.id}`}>{fila.informe.codigo}</Link>
          </span>
        </>
      ),
    },
    {
      clave: 'riesgo',
      titulo: t('hallazgos.lista.riesgo'),
      celda: (fila) => <RiesgoDeHallazgo riesgo={fila.riesgo} />,
    },
    { clave: 'area', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.cargo.area },
    {
      clave: 'estado',
      titulo: t('hallazgos.lista.estado'),
      celda: (fila) => textoDeEstado(fila.estado),
    },
    {
      clave: 'alerta',
      titulo: t('hallazgos.lista.alerta'),
      celda: (fila) => <AlertaDeHallazgo alerta={fila.alerta} />,
    },
    {
      clave: 'fecha',
      titulo: t('hallazgos.lista.fecha'),
      celda: (fila) =>
        fila.fechaCompromiso
          ? formatoFecha.format(new Date(`${fila.fechaCompromiso}T00:00:00`))
          : '—',
    },
    {
      clave: 'detalle',
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <Boton
          variante="secundario"
          aria-label={`${t('hallazgos.lista.verDetalle')}: ${fila.codigo}`}
          onClick={() => {
            setAbierto(fila.id);
          }}
        >
          {t('hallazgos.lista.verDetalle')}
        </Boton>
      ),
    },
    {
      clave: 'avance',
      titulo: t('hallazgos.lista.avance'),
      alineacion: 'derecha',
      celda: (fila) => `${String(fila.porcentajeAvance)} %`,
    },
  ];

  return (
    <>
      <CabeceraPagina
        titulo={t('hallazgos.titulo')}
        subtitulo={t('hallazgos.subtitulo')}
        acciones={
          <a
            className="sg-boton sg-boton--secundario asistente__enlace"
            href={direccionDeExportacion(filtro)}
            download
          >
            <Download size={16} aria-hidden="true" /> {t('hallazgos.exportar')}
          </a>
        }
      />
      <div className="informes__filtros">
        <CampoSeleccion
          etiqueta={t('hallazgos.lista.filtroEstado')}
          value={filtro.estado}
          opciones={opciones(ESTADOS_HALLAZGO, (valor) => t(`hallazgos.estado.${valor}`))}
          onChange={(evento) => {
            cambiar({ estado: evento.target.value });
          }}
        />
        <CampoSeleccion
          etiqueta={t('hallazgos.lista.filtroRiesgo')}
          value={filtro.riesgo}
          opciones={opciones(RIESGOS_HALLAZGO, (valor) => t(`hallazgos.riesgo.${valor}`))}
          onChange={(evento) => {
            cambiar({ riesgo: evento.target.value });
          }}
        />
        <CampoSeleccion
          etiqueta={t('hallazgos.lista.filtroOrigen')}
          value={filtro.origen}
          opciones={opciones(ORIGENES_INFORME, (valor) => t(`informes.origen.${valor}`))}
          onChange={(evento) => {
            cambiar({ origen: evento.target.value });
          }}
        />
        <CampoSeleccion
          etiqueta={t('hallazgos.lista.filtroAlerta')}
          value={filtro.alerta}
          opciones={opciones(ALERTAS_HALLAZGO, (valor) => t(`hallazgos.alerta.${valor}`))}
          onChange={(evento) => {
            cambiar({ alerta: evento.target.value });
          }}
        />
      </div>
      {consulta.isPending ? (
        <p role="status" className="pantalla-carga">
          {t('hallazgos.cargando')}
        </p>
      ) : null}
      {consulta.isError ? (
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('hallazgos.errorCarga')}
          accion={
            <Boton
              onClick={() => {
                void consulta.refetch();
              }}
            >
              {t('hallazgos.reintentar')}
            </Boton>
          }
        />
      ) : null}
      {consulta.data ? (
        <>
          <Tabla
            descripcion={t('hallazgos.lista.tabla')}
            columnas={columnas}
            filas={consulta.data.datos}
            clave={(fila) => fila.id}
            vacio={
              <EstadoVacio
                icono={<ListChecks size={32} />}
                titulo={filtrado ? t('hallazgos.lista.vacioFiltro') : t('hallazgos.lista.vacio')}
              />
            }
          />
          {paginas > 1 ? (
            <nav className="informes__paginas" aria-label={t('hallazgos.lista.tabla')}>
              <Boton
                variante="secundario"
                disabled={filtro.pagina <= 1}
                onClick={() => {
                  setFiltro({ ...filtro, pagina: filtro.pagina - 1 });
                }}
              >
                {t('hallazgos.lista.anterior')}
              </Boton>
              <span>{t('hallazgos.lista.pagina', { pagina: filtro.pagina, paginas })}</span>
              <Boton
                variante="secundario"
                disabled={filtro.pagina >= paginas}
                onClick={() => {
                  setFiltro({ ...filtro, pagina: filtro.pagina + 1 });
                }}
              >
                {t('hallazgos.lista.siguiente')}
              </Boton>
            </nav>
          ) : null}
        </>
      ) : null}
      {abierto ? (
        <PanelHallazgo
          id={abierto}
          alCerrar={() => {
            setAbierto(undefined);
          }}
        />
      ) : null}
    </>
  );
}
