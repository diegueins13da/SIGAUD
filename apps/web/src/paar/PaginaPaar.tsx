import { esquemaCrearPlan } from '@sigaud/shared';
import {
  Esqueleto,
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  CampoTexto,
  EstadoVacio,
  Modal,
  Tabla,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, ClipboardList, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { textoDeFallo, textoDeValidacion, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { usePlanes, useCambioPlan, type ResumenPlan } from './api';
import { DialogoEliminar } from './AccionesPlan';
import { EstadoPlan } from './EstadoPlan';
import { ImportarPlan } from './ImportarPlan';
import { PendientesDeAccion } from '../bandeja/PendientesDeAccion';

/** Lista de los planes anuales y «Nuevo plan» (RF-10). */
export default function PaginaPaar() {
  const consulta = usePlanes();
  const sesion = useSesionActiva();
  const puedeCrear = sesion.permisos.includes('plan.crear');
  const puedeEliminar = sesion.permisos.includes('plan.eliminar_borrador');
  const [creando, setCreando] = useState(false);
  const [eliminando, setEliminando] = useState<number | undefined>(undefined);

  const columnas: ColumnaTabla<ResumenPlan>[] = [
    {
      clave: 'anio',
      titulo: t('paar.lista.anio'),
      celda: (fila) => (
        <Link to={`/paar/${String(fila.anio)}`}>
          <strong>{fila.anio}</strong>
        </Link>
      ),
    },
    {
      clave: 'estado',
      titulo: t('paar.lista.estado'),
      celda: (fila) => <EstadoPlan estado={fila.estado} />,
    },
    {
      clave: 'acta',
      titulo: t('paar.lista.acta'),
      celda: (fila) => fila.numeroActaAprobacion ?? t('paar.resumen.sinDato'),
    },
    {
      clave: 'enviado',
      titulo: t('paar.lista.enviado'),
      celda: (fila) => fila.enviadoEn ?? t('paar.resumen.sinDato'),
    },
    {
      clave: 'abrir',
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <span className="paar__acciones-fila">
          <Link
            className="sg-boton sg-boton--secundario sg-boton--tabla asistente__enlace"
            to={`/paar/${String(fila.anio)}`}
          >
            <FolderOpen size={16} aria-hidden="true" /> {t('paar.lista.abrir')}
          </Link>
          {fila.estado === 'borrador' && puedeEliminar ? (
            <Boton
              variante="peligro"
              tamano="tabla"
              icono={<Trash2 size={16} />}
              aria-label={t('paar.lista.eliminarPlan', { anio: fila.anio })}
              onClick={() => {
                setEliminando(fila.anio);
              }}
            >
              {t('paar.lista.eliminar')}
            </Boton>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <CabeceraPagina
        titulo={t('paar.lista.titulo')}
        subtitulo={t('paar.subtitulo')}
        acciones={
          puedeCrear ? (
            <Boton
              icono={<Plus size={16} />}
              onClick={() => {
                setCreando(true);
              }}
            >
              {t('paar.lista.nuevo')}
            </Boton>
          ) : undefined
        }
      />
      <PendientesDeAccion seccion="paar" />
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('paar.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('paar.errorCarga')}
          accion={
            <Boton
              onClick={() => {
                void consulta.refetch();
              }}
            >
              {t('paar.reintentar')}
            </Boton>
          }
        />
      ) : null}
      {consulta.data ? (
        <Tabla
          descripcion={t('paar.lista.tabla')}
          columnas={columnas}
          filas={consulta.data}
          clave={(fila) => String(fila.anio)}
          vacio={
            <EstadoVacio
              icono={<ClipboardList size={32} />}
              titulo={t('paar.lista.vacio')}
              descripcion={
                puedeCrear ? t('paar.lista.vacioDescripcion') : t('paar.lista.vacioSinPermiso')
              }
            />
          }
        />
      ) : null}
      {eliminando !== undefined ? (
        <DialogoEliminar
          plan={{ anio: eliminando }}
          alCerrar={() => {
            setEliminando(undefined);
          }}
        />
      ) : null}
      {puedeCrear ? (
        <NuevoPlan
          abierto={creando}
          anios={(consulta.data ?? []).map((plan) => plan.anio)}
          alCerrar={() => {
            setCreando(false);
          }}
        />
      ) : null}
    </>
  );
}

function NuevoPlan({
  abierto,
  anios,
  alCerrar,
}: {
  abierto: boolean;
  anios: number[];
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const navegar = useNavigate();
  const [anio, setAnio] = useState(String(new Date().getFullYear() + 1));
  const [origen, setOrigen] = useState<'en_blanco' | 'copia' | 'importacion'>('en_blanco');
  const [importando, setImportando] = useState(false);
  const [copiarDesde, setCopiarDesde] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function crear(): Promise<void> {
    setError(undefined);
    if (origen === 'importacion') {
      if (!esquemaCrearPlan.shape.anio.safeParse(Number(anio)).success) {
        setError(t('errores.ERROR_VALIDACION'));
        return;
      }
      setImportando(true);
      return;
    }
    const origenDeCopia = copiarDesde === '' ? (anios[0] ?? 0) : Number(copiarDesde);
    const cuerpo = {
      anio: Number(anio),
      origen,
      ...(origen === 'copia' ? { copiarDesdeAnio: origenDeCopia } : {}),
    };
    const analizado = esquemaCrearPlan.safeParse(cuerpo);
    if (!analizado.success) {
      setError(textoDeValidacion(analizado.error.issues));
      return;
    }
    try {
      await ejecutar({ metodo: 'POST', ruta: '', cuerpo: analizado.data });
      alCerrar();
      void navegar(`/paar/${anio}`);
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <>
      <Modal
        abierto={abierto && !importando}
        alCerrar={alCerrar}
        titulo={t('paar.nuevo.titulo')}
        descripcion={t('paar.nuevo.descripcion')}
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
              {origen === 'importacion' ? t('paar.nuevo.continuar') : t('paar.nuevo.crear')}
            </Boton>
          </>
        }
      >
        <div className="configuracion__campos">
          <CampoTexto
            etiqueta={t('paar.nuevo.anio')}
            type="number"
            min={2000}
            max={2100}
            value={anio}
            error={erroresDeCampo.anio}
            onChange={(evento) => {
              setAnio(evento.target.value);
            }}
          />
          <CampoSeleccion
            etiqueta={t('paar.nuevo.origen')}
            value={origen}
            error={erroresDeCampo.origen}
            opciones={[
              { valor: 'en_blanco', etiqueta: t('paar.nuevo.enBlanco') },
              ...(anios.length > 0 ? [{ valor: 'copia', etiqueta: t('paar.nuevo.copia') }] : []),
              { valor: 'importacion', etiqueta: t('paar.nuevo.importacion') },
            ]}
            onChange={(evento) => {
              setOrigen(
                evento.target.value === 'copia'
                  ? 'copia'
                  : evento.target.value === 'importacion'
                    ? 'importacion'
                    : 'en_blanco',
              );
            }}
          />
          {origen === 'copia' ? (
            <CampoSeleccion
              etiqueta={t('paar.nuevo.copiarDesde')}
              value={copiarDesde === '' ? String(anios[0] ?? '') : copiarDesde}
              opciones={anios.map((valor) => ({ valor: String(valor), etiqueta: String(valor) }))}
              onChange={(evento) => {
                setCopiarDesde(evento.target.value);
              }}
            />
          ) : null}
        </div>
      </Modal>
      {importando ? (
        <ImportarPlan
          anio={Number(anio)}
          modo="completo"
          alCerrar={() => {
            setImportando(false);
          }}
          alTerminar={(resultado) => {
            setImportando(false);
            alCerrar();
            void navegar(`/paar/${String(resultado.anio)}`);
          }}
        />
      ) : null}
    </>
  );
}
