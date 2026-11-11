import {
  ESTADOS_INFORME,
  ORIGENES_INFORME,
  esquemaCrearInforme,
  type RespuestaResumenInforme,
} from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  CampoTexto,
  EstadoVacio,
  Modal,
  Tabla,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, FileText, FolderOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { textoDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useActividades } from '../paar/api';
import { TAMANO_PAGINA_INFORMES, useCambioInforme, useInformes, type FiltroInformes } from './api';
import { EstadoInforme } from './EstadoInforme';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });

/** Lista de informes con filtros y «Nuevo informe» (RF-30). */
export default function PaginaInformes() {
  const sesion = useSesionActiva();
  const puedeCrear = sesion.permisos.includes('informe.crear');
  const [filtro, setFiltro] = useState<FiltroInformes>({ estado: '', origen: '', pagina: 1 });
  const consulta = useInformes(filtro);
  const [creando, setCreando] = useState(false);

  const paginas = consulta.data
    ? Math.max(1, Math.ceil(consulta.data.total / TAMANO_PAGINA_INFORMES))
    : 1;
  const filtrado = filtro.estado !== '' || filtro.origen !== '';

  const columnas: ColumnaTabla<RespuestaResumenInforme>[] = [
    {
      clave: 'codigo',
      titulo: t('informes.lista.codigo'),
      celda: (fila) => (
        <Link to={`/informes/${fila.id}`}>
          <strong>{fila.codigo}</strong>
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
      clave: 'estado',
      titulo: t('informes.lista.estado'),
      celda: (fila) => <EstadoInforme estado={fila.estado} />,
    },
    {
      clave: 'emitido',
      titulo: t('informes.lista.emitido'),
      celda: (fila) =>
        fila.emitidoEn
          ? formatoFecha.format(new Date(fila.emitidoEn))
          : t('informes.detalle.sinDato'),
    },
    {
      clave: 'abrir',
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <Link
          className="sg-boton sg-boton--secundario sg-boton--tabla asistente__enlace"
          to={`/informes/${fila.id}`}
        >
          <FolderOpen size={16} aria-hidden="true" /> {t('informes.lista.abrir')}
        </Link>
      ),
    },
  ];

  return (
    <>
      <CabeceraPagina
        titulo={t('informes.titulo')}
        subtitulo={t('informes.subtitulo')}
        acciones={
          puedeCrear ? (
            <Boton
              icono={<Plus size={16} />}
              onClick={() => {
                setCreando(true);
              }}
            >
              {t('informes.lista.nuevo')}
            </Boton>
          ) : undefined
        }
      />
      <div className="informes__filtros">
        <CampoSeleccion
          etiqueta={t('informes.lista.filtroEstado')}
          value={filtro.estado}
          opciones={[
            { valor: '', etiqueta: t('informes.lista.todos') },
            ...ESTADOS_INFORME.map((estado) => ({
              valor: estado,
              etiqueta: t(`informes.estado.${estado}`),
            })),
          ]}
          onChange={(evento) => {
            setFiltro({ ...filtro, estado: evento.target.value, pagina: 1 });
          }}
        />
        <CampoSeleccion
          etiqueta={t('informes.lista.filtroOrigen')}
          value={filtro.origen}
          opciones={[
            { valor: '', etiqueta: t('informes.lista.todos') },
            ...ORIGENES_INFORME.map((origen) => ({
              valor: origen,
              etiqueta: t(`informes.origen.${origen}`),
            })),
          ]}
          onChange={(evento) => {
            setFiltro({ ...filtro, origen: evento.target.value, pagina: 1 });
          }}
        />
      </div>
      {consulta.isPending ? (
        <p role="status" className="pantalla-carga">
          {t('informes.cargando')}
        </p>
      ) : null}
      {consulta.isError ? (
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('informes.errorCarga')}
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
            descripcion={t('informes.lista.tabla')}
            columnas={columnas}
            filas={consulta.data.datos}
            clave={(fila) => fila.id}
            vacio={
              <EstadoVacio
                icono={<FileText size={32} />}
                titulo={filtrado ? t('informes.lista.vacioFiltro') : t('informes.lista.vacio')}
                {...(!filtrado && puedeCrear
                  ? { descripcion: t('informes.lista.vacioDescripcion') }
                  : {})}
              />
            }
          />
          {paginas > 1 ? (
            <nav className="informes__paginas" aria-label={t('informes.lista.tabla')}>
              <Boton
                variante="secundario"
                disabled={filtro.pagina <= 1}
                onClick={() => {
                  setFiltro({ ...filtro, pagina: filtro.pagina - 1 });
                }}
              >
                {t('informes.lista.anterior')}
              </Boton>
              <span>
                {t('informes.lista.pagina', {
                  pagina: filtro.pagina,
                  paginas,
                })}
              </span>
              <Boton
                variante="secundario"
                disabled={filtro.pagina >= paginas}
                onClick={() => {
                  setFiltro({ ...filtro, pagina: filtro.pagina + 1 });
                }}
              >
                {t('informes.lista.siguiente')}
              </Boton>
            </nav>
          ) : null}
        </>
      ) : null}
      {puedeCrear && creando ? (
        <NuevoInforme
          alCerrar={() => {
            setCreando(false);
          }}
        />
      ) : null}
    </>
  );
}

function NuevoInforme({ alCerrar }: { alCerrar: () => void }) {
  const { ejecutar, ejecutando } = useCambioInforme();
  const navegar = useNavigate();
  const anio = new Date().getFullYear();
  const actividades = useActividades(anio);
  const [asunto, setAsunto] = useState('');
  const [origen, setOrigen] = useState<string>(ORIGENES_INFORME[0]);
  const [codigo, setCodigo] = useState('');
  const [actividadId, setActividadId] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  async function crear(): Promise<void> {
    setError(undefined);
    const analizado = esquemaCrearInforme.safeParse({
      asunto,
      origen,
      ...(codigo.trim() !== '' ? { codigo } : {}),
      ...(actividadId !== '' ? { actividadId } : {}),
    });
    if (!analizado.success) {
      setError(t('errores.ERROR_VALIDACION'));
      return;
    }
    try {
      const creado = await ejecutar<{ id: string; codigo: string }>(
        { metodo: 'POST', ruta: '', cuerpo: analizado.data },
        (resultado) => t('informes.nuevo.creado', { codigo: resultado.codigo }),
      );
      alCerrar();
      void navegar(`/informes/${creado.id}`);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('informes.nuevo.titulo')}
      descripcion={t('informes.nuevo.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void crear();
            }}
          >
            {t('informes.nuevo.crear')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('informes.nuevo.asunto')}
          value={asunto}
          maxLength={300}
          onChange={(evento) => {
            setAsunto(evento.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('informes.nuevo.origen')}
          value={origen}
          opciones={ORIGENES_INFORME.map((valor) => ({
            valor,
            etiqueta: t(`informes.origen.${valor}`),
          }))}
          onChange={(evento) => {
            setOrigen(evento.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('informes.nuevo.actividad')}
          value={actividadId}
          opciones={[
            { valor: '', etiqueta: t('informes.nuevo.sinActividad') },
            ...(actividades.data ?? []).map((actividad) => ({
              valor: actividad.id,
              etiqueta: `${actividad.codigo} · ${actividad.nombre}`,
            })),
          ]}
          onChange={(evento) => {
            setActividadId(evento.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('informes.nuevo.codigo')}
          ayuda={t('informes.nuevo.codigoAyuda')}
          value={codigo}
          maxLength={60}
          onChange={(evento) => {
            setCodigo(evento.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
