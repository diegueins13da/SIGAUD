import {
  describirMeses,
  type ModoImportacionPlan,
  type RespuestaImportacion,
  type ResultadoImportacion,
} from '@sigaud/shared';
import {
  Boton,
  CampoSeleccion,
  Modal,
  Pildora,
  Tabla,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSearch,
  FileUp,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { solicitar } from '../api/cliente';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';

const RUTA = '/api/v1/importaciones';
const AVISOS_VISIBLES = 8;
const FILAS_VISIBLES = 40;

type Actividad = RespuestaImportacion['actividades'][number];

/**
 * Importar el PAAR desde Excel o CSV (RF-14, CA-01.1) en dos pasos: elegir el archivo y ver qué traería (con sus
 * advertencias), y recién entonces confirmar. Hasta confirmar no se guarda nada del plan.
 */
export function ImportarPlan({
  anio,
  modo,
  alCerrar,
  alTerminar,
}: {
  anio: number;
  modo: ModoImportacionPlan;
  alCerrar: () => void;
  alTerminar: (resultado: ResultadoImportacion) => void;
}) {
  const avisos = useAvisos();
  const cliente = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | undefined>(undefined);
  const [vista, setVista] = useState<RespuestaImportacion | undefined>(undefined);
  const [estrategia, setEstrategia] = useState<'agregar' | 'omitir_repetidas'>('omitir_repetidas');
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function analizar(): Promise<void> {
    if (!archivo) {
      setError(t('importacion.falta'));
      return;
    }
    setTrabajando(true);
    setError(undefined);
    try {
      const formulario = new FormData();
      formulario.append('anio', String(anio));
      formulario.append('modo', modo);
      formulario.append('archivo', archivo);
      const analizada = await solicitar<RespuestaImportacion>('POST', `${RUTA}/plan`, {
        formulario,
      });
      setVista(analizada);
      setEstrategia(analizada.resumen.repetidas > 0 ? 'omitir_repetidas' : 'agregar');
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    } finally {
      setTrabajando(false);
    }
  }

  async function confirmar(): Promise<void> {
    if (!vista) return;
    setTrabajando(true);
    setError(undefined);
    try {
      const resultado = await solicitar<ResultadoImportacion>(
        'POST',
        `${RUTA}/${vista.importacionId}/confirmar`,
        { cuerpo: { anioDestino: anio, estrategia } },
      );
      await cliente.invalidateQueries({ queryKey: ['paar'] });
      avisos.mostrar(
        t('importacion.hecho', {
          trabajos: resultado.actividadesCreadas,
          unidades: resultado.unidadesCreadas,
        }),
      );
      alTerminar(resultado);
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
      setTrabajando(false);
    }
  }

  const columnasTrabajos: ColumnaTabla<Actividad>[] = [
    {
      clave: 'codigo',
      titulo: t('importacion.tabla.codigo'),
      celda: (fila) => fila.codigoUnidad ?? '—',
    },
    {
      clave: 'nombre',
      titulo: t('importacion.tabla.trabajo'),
      celda: (fila) => (
        <>
          {fila.nombre}
          <span className="sg-cronograma__detalle">{t(`paar.tipos.${fila.tipo}`)}</span>
        </>
      ),
    },
    {
      clave: 'periodo',
      titulo: t('importacion.tabla.periodo'),
      celda: (fila) =>
        fila.meses.length > 0 ? (
          describirMeses(fila.meses)
        ) : (
          <Pildora tono="por_vencer">{fila.textoPeriodo ?? t('importacion.sinMeses')}</Pildora>
        ),
    },
    {
      clave: 'horas',
      titulo: t('importacion.tabla.horas'),
      alineacion: 'derecha',
      celda: (fila) => fila.totalHoras,
    },
    {
      clave: 'estado',
      titulo: '',
      celda: (fila) =>
        fila.repetida ? <Pildora tono="en_plazo">{t('importacion.yaEsta')}</Pildora> : null,
    },
  ];

  const omitidas = vista?.advertencias.filter((a) => a.omitida) ?? [];
  const avisosSimples = vista?.advertencias.filter((a) => !a.omitida) ?? [];
  const nada = vista?.resumen.unidades === 0 && vista.resumen.actividades === 0;

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={vista ? t('importacion.vistaTitulo') : t(`importacion.titulo.${modo}`, { anio })}
      descripcion={vista ? t('importacion.vistaDescripcion') : t(`importacion.descripcion.${modo}`)}
      error={error}
      pie={
        vista ? (
          <>
            <Boton
              variante="secundario"
              icono={<ArrowLeft size={16} />}
              onClick={() => {
                setVista(undefined);
                setError(undefined);
              }}
            >
              {t('importacion.otroArchivo')}
            </Boton>
            <Boton
              icono={<CheckCircle2 size={16} />}
              cargando={trabajando}
              disabled={nada}
              onClick={() => {
                void confirmar();
              }}
            >
              {t('importacion.importar')}
            </Boton>
          </>
        ) : (
          <>
            <Boton variante="secundario" onClick={alCerrar}>
              {t('comun.cancelar')}
            </Boton>
            <Boton
              icono={<FileSearch size={16} />}
              cargando={trabajando}
              onClick={() => {
                void analizar();
              }}
            >
              {t('importacion.analizar')}
            </Boton>
          </>
        )
      }
    >
      {vista ? (
        <div className="importacion">
          <ul className="importacion__cifras">
            <li>
              <strong>{vista.resumen.unidades}</strong> {t('importacion.cifras.unidades')}
            </li>
            <li>
              <strong>{vista.resumen.actividades}</strong> {t('importacion.cifras.trabajos')}
            </li>
            <li>
              <strong>{vista.resumen.horasTotales.toLocaleString('es-EC')}</strong>{' '}
              {t('importacion.cifras.horas')}
            </li>
            <li>
              <strong>{vista.resumen.sinMeses}</strong> {t('importacion.cifras.sinMeses')}
            </li>
          </ul>
          {nada ? <p role="alert">{t('importacion.vacia')}</p> : null}
          {omitidas.length > 0 ? (
            <ListaAvisos
              titulo={t('importacion.omitidas', { cantidad: omitidas.length })}
              avisos={omitidas}
              icono={<XCircle size={16} aria-hidden="true" />}
              tono="omitida"
            />
          ) : null}
          {avisosSimples.length > 0 ? (
            <ListaAvisos
              titulo={t('importacion.avisos', { cantidad: avisosSimples.length })}
              avisos={avisosSimples}
              icono={<AlertTriangle size={16} aria-hidden="true" />}
              tono="aviso"
            />
          ) : null}
          {vista.planExiste && vista.resumen.repetidas > 0 ? (
            <CampoSeleccion
              etiqueta={t('importacion.estrategia')}
              ayuda={t('importacion.repetidas', { cantidad: vista.resumen.repetidas })}
              value={estrategia}
              error={erroresDeCampo.estrategia}
              opciones={[
                { valor: 'omitir_repetidas', etiqueta: t('importacion.omitirRepetidas') },
                { valor: 'agregar', etiqueta: t('importacion.agregarTodo') },
              ]}
              onChange={(evento) => {
                setEstrategia(evento.target.value === 'agregar' ? 'agregar' : 'omitir_repetidas');
              }}
            />
          ) : null}
          {modo === 'completo' && !vista.planExiste ? (
            <p className="configuracion__ayuda">
              {t('importacion.planNuevo', {
                anio,
                objetivos: vista.resumen.trae.objetivos,
              })}
            </p>
          ) : null}
          <Tabla
            descripcion={t('importacion.tabla.descripcion')}
            columnas={columnasTrabajos}
            filas={vista.actividades.slice(0, FILAS_VISIBLES)}
            clave={(fila) => `${fila.tipo}-${fila.codigoUnidad ?? ''}-${fila.nombre}`}
          />
          {vista.actividades.length > FILAS_VISIBLES ? (
            <p className="configuracion__ayuda">
              {t('importacion.masFilas', { cantidad: vista.actividades.length - FILAS_VISIBLES })}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="importacion">
          <label className="importacion__archivo">
            <FileUp size={28} aria-hidden="true" />
            <span>{archivo ? archivo.name : t('importacion.elegir')}</span>
            <input
              ref={entrada}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-label={t('importacion.archivo')}
              onChange={(evento) => {
                setArchivo(evento.target.files?.[0]);
                setError(undefined);
              }}
            />
          </label>
          <p className="configuracion__ayuda">{t(`importacion.ayuda.${modo}`)}</p>
          {modo === 'actividades' ? (
            <a
              className="sg-boton sg-boton--secundario"
              href={`${RUTA}/plantillas/actividades.csv`}
              download
            >
              <Download size={16} aria-hidden="true" /> {t('importacion.plantilla')}
            </a>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

function ListaAvisos({
  titulo,
  avisos,
  icono,
  tono,
}: {
  titulo: string;
  avisos: RespuestaImportacion['advertencias'];
  icono: React.ReactNode;
  tono: 'omitida' | 'aviso';
}) {
  return (
    <div className={`importacion__avisos importacion__avisos--${tono}`}>
      <h3>{titulo}</h3>
      <ul>
        {avisos.slice(0, AVISOS_VISIBLES).map((aviso, indice) => (
          <li key={`${aviso.codigo}-${String(indice)}`}>
            {icono}
            <span>
              {aviso.mensaje}
              {aviso.hoja && aviso.fila
                ? ` (${aviso.hoja}, fila ${String(aviso.fila)})`
                : aviso.hoja
                  ? ` (${aviso.hoja})`
                  : ''}
            </span>
          </li>
        ))}
      </ul>
      {avisos.length > AVISOS_VISIBLES ? (
        <p>{t('importacion.masAvisos', { cantidad: avisos.length - AVISOS_VISIBLES })}</p>
      ) : null}
    </div>
  );
}
