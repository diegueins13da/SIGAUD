import {
  esquemaAgregarEnlacePapel,
  esquemaActualizarAvance,
  type RespuestaDetalleHallazgo,
} from '@sigaud/shared';
import {
  Boton,
  CampoTexto,
  DialogoConfirmacion,
  EstadoVacio,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import { Link2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { ErrorApi } from '../api/cliente';
import { textoDeFallo, textoDeValidacion, camposDeFallo, erroresPorCampo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useCambioHallazgo } from './api';

type Entregable = NonNullable<RespuestaDetalleHallazgo['entregable']>;
type Evidencia = Entregable['evidencias'][number];

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });

/** Un error de subida con el texto propio de las evidencias (los códigos genéricos hablan de otros archivos). */
function textoDeSubida(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.codigo === 'TIPO_ARCHIVO_NO_PERMITIDO')
      return t('hallazgos.evidencias.tipoNoPermitido');
    if (error.codigo === 'ARCHIVO_MUY_GRANDE') return t('hallazgos.evidencias.muyGrande');
  }
  return textoDeFallo(error);
}

/**
 * Avance y evidencias del entregable (RF-45, RF-46). El área registra su avance, sube archivos o enlaces,
 * los quita mientras el entregable esté abierto, los envía a revisión y retira el envío. Cada apertura de una
 * evidencia pasa por la API, que deja el rastro.
 */
export function TarjetaEvidencias({
  hallazgo,
  entregable,
}: {
  hallazgo: RespuestaDetalleHallazgo;
  entregable: Entregable;
}) {
  const { ejecutar, ejecutarConAviso, ejecutando } = useCambioHallazgo();
  const [errorAvance, setErrorAvance] = useState<string | undefined>(undefined);
  const avisos = useAvisos();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [avance, setAvance] = useState(String(hallazgo.porcentajeAvance));
  const [dialogo, setDialogo] = useState<'enlace' | 'enviar' | 'retirar' | undefined>(undefined);
  const [porQuitar, setPorQuitar] = useState<Evidencia | undefined>(undefined);
  const { acciones } = hallazgo;
  const ruta = (accion: string) => `/${hallazgo.id}/${accion}`;
  const cerrar = () => {
    setDialogo(undefined);
  };

  async function guardarAvance(): Promise<void> {
    const analizado = esquemaActualizarAvance.safeParse({ porcentajeAvance: Number(avance) });
    if (!analizado.success || avance.trim() === '') {
      const porCampo = analizado.success ? {} : erroresPorCampo(analizado.error.issues);
      setErrorAvance(porCampo.porcentajeAvance ?? t('errores.ERROR_VALIDACION'));
      return;
    }
    setErrorAvance(undefined);
    try {
      await ejecutar(
        { metodo: 'PATCH', ruta: ruta('avance'), cuerpo: analizado.data },
        t('hallazgos.evidencias.avanceGuardado'),
      );
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErrorAvance(campos.porcentajeAvance ?? textoDeFallo(fallo));
    }
  }

  async function subir(archivos: FileList | null): Promise<void> {
    if (!archivos || archivos.length === 0) return;
    const formulario = new FormData();
    for (const archivo of Array.from(archivos)) formulario.append('archivo', archivo);
    setSubiendo(true);
    try {
      await ejecutar(
        { metodo: 'POST', ruta: ruta('evidencias'), formulario },
        t('hallazgos.evidencias.subido'),
      );
    } catch (fallo) {
      avisos.mostrar(textoDeSubida(fallo), 'error');
    } finally {
      setSubiendo(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function confirmar(accion: string, mensaje: string): Promise<void> {
    const { exito } = await ejecutarConAviso({ metodo: 'POST', ruta: ruta(accion) }, mensaje);
    if (exito) cerrar();
  }

  const columnas: ColumnaTabla<Evidencia>[] = [
    {
      clave: 'nombre',
      titulo: t('hallazgos.evidencias.nombre'),
      celda: (fila) => (
        <>
          <strong>{fila.nombre}</strong>
          {fila.tipo === 'nas' ? (
            <span className="sg-cronograma__detalle">
              {t('hallazgos.evidencias.tamano', {
                tamano: Math.max(1, Math.round(fila.tamanoBytes / 1024)),
              })}
            </span>
          ) : null}
        </>
      ),
    },
    {
      clave: 'version',
      titulo: t('hallazgos.evidencias.version'),
      alineacion: 'derecha',
      celda: (fila) => `v${String(fila.version)}`,
    },
    {
      clave: 'huella',
      titulo: t('hallazgos.evidencias.huella'),
      celda: (fila) =>
        fila.sha256 ? (
          <code title={fila.sha256}>{fila.sha256.slice(0, 12)}…</code>
        ) : (
          t('hallazgos.evidencias.sinHuella')
        ),
    },
    {
      clave: 'subidoEn',
      titulo: t('hallazgos.evidencias.subidoEn'),
      celda: (fila) => formatoFecha.format(new Date(fila.subidoEn)),
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <div className="informes__acciones-fila">
          <a
            className="sg-boton sg-boton--secundario sg-boton--tabla asistente__enlace"
            href={`/api/v1/evidencias/${fila.id}/abrir`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t('hallazgos.evidencias.abrir')}: ${fila.nombre} v${String(fila.version)}`}
          >
            {t('hallazgos.evidencias.abrir')}
          </a>
          {acciones.gestionarEvidencias ? (
            <Boton
              variante="secundario"
              aria-label={`${t('hallazgos.evidencias.quitar')}: ${fila.nombre} v${String(fila.version)}`}
              onClick={() => {
                setPorQuitar(fila);
              }}
            >
              {t('hallazgos.evidencias.quitar')}
            </Boton>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <Tarjeta
        titulo={t('hallazgos.evidencias.titulo')}
        acciones={
          <div className="informes__acciones">
            <Pildora tono="neutro">
              {t(`hallazgos.evidencias.estados.${entregable.estado}`)}
            </Pildora>
            {acciones.gestionarEvidencias ? (
              <>
                <input
                  ref={entrada}
                  type="file"
                  multiple
                  hidden
                  aria-label={t('hallazgos.evidencias.subir')}
                  onChange={(evento) => {
                    void subir(evento.target.files);
                  }}
                />
                <Boton
                  variante="secundario"
                  icono={<Upload size={16} />}
                  cargando={subiendo}
                  onClick={() => entrada.current?.click()}
                >
                  {subiendo ? t('hallazgos.evidencias.subiendo') : t('hallazgos.evidencias.subir')}
                </Boton>
                <Boton
                  variante="secundario"
                  icono={<Link2 size={16} />}
                  onClick={() => {
                    setDialogo('enlace');
                  }}
                >
                  {t('hallazgos.evidencias.agregarEnlace')}
                </Boton>
              </>
            ) : null}
            {acciones.enviarEvidencias ? (
              <Boton
                disabled={entregable.evidencias.length === 0}
                onClick={() => {
                  setDialogo('enviar');
                }}
              >
                {t('hallazgos.evidencias.enviar')}
              </Boton>
            ) : null}
            {acciones.retirarEnvio ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('retirar');
                }}
              >
                {t('hallazgos.evidencias.retirar')}
              </Boton>
            ) : null}
          </div>
        }
      >
        {entregable.notaDevolucion ? (
          <p role="status">
            <strong>{t('hallazgos.evidencias.notaDevolucion')}:</strong> {entregable.notaDevolucion}
          </p>
        ) : null}
        {acciones.gestionarEvidencias ? (
          <div className="informes__filtros">
            <CampoTexto
              etiqueta={t('hallazgos.evidencias.avance')}
              type="number"
              min={0}
              max={100}
              value={avance}
              error={errorAvance}
              onChange={(evento) => {
                setAvance(evento.target.value);
                setErrorAvance(undefined);
              }}
            />
            <div>
              <Boton
                variante="secundario"
                onClick={() => {
                  void guardarAvance();
                }}
              >
                {t('hallazgos.evidencias.guardarAvance')}
              </Boton>
            </div>
          </div>
        ) : null}
        <Tabla
          descripcion={t('hallazgos.evidencias.tabla')}
          columnas={columnas}
          filas={entregable.evidencias}
          clave={(fila) => fila.id}
          vacio={<EstadoVacio titulo={t('hallazgos.evidencias.vacio')} />}
        />
      </Tarjeta>

      {dialogo === 'enlace' ? (
        <DialogoEnlaceEvidencia hallazgoId={hallazgo.id} alCerrar={cerrar} />
      ) : null}
      <DialogoConfirmacion
        abierto={dialogo === 'enviar'}
        alCerrar={cerrar}
        titulo={t('hallazgos.evidencias.enviarTitulo')}
        descripcion={t('hallazgos.evidencias.enviarDescripcion')}
        textoConfirmar={t('hallazgos.evidencias.enviar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('evidencias/enviar', t('hallazgos.evidencias.enviado'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'retirar'}
        alCerrar={cerrar}
        titulo={t('hallazgos.evidencias.retirarTitulo')}
        descripcion={t('hallazgos.evidencias.retirarDescripcion')}
        textoConfirmar={t('hallazgos.evidencias.retirar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('evidencias/retirar', t('hallazgos.evidencias.retirado'));
        }}
      />
      <DialogoConfirmacion
        abierto={porQuitar !== undefined}
        alCerrar={() => {
          setPorQuitar(undefined);
        }}
        titulo={t('hallazgos.evidencias.quitarTitulo')}
        descripcion={`${porQuitar?.nombre ?? ''} (v${String(porQuitar?.version ?? '')}). ${t('hallazgos.evidencias.quitarDescripcion')}`}
        textoConfirmar={t('hallazgos.evidencias.quitar')}
        peligro
        cargando={ejecutando}
        alConfirmar={() => {
          if (!porQuitar) return;
          void (async () => {
            const { exito } = await ejecutarConAviso(
              {
                metodo: 'DELETE',
                ruta: '',
                rutaCompleta: `/api/v1/evidencias/${porQuitar.id}`,
              },
              t('hallazgos.evidencias.quitado'),
            );
            if (exito) setPorQuitar(undefined);
          })();
        }}
      />
    </>
  );
}

/** Registra un enlace de SharePoint como evidencia. */
function DialogoEnlaceEvidencia({
  hallazgoId,
  alCerrar,
}: {
  hallazgoId: string;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioHallazgo();
  const [nombre, setNombre] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function agregar(): Promise<void> {
    setError(undefined);
    const analizado = esquemaAgregarEnlacePapel.safeParse({ nombre, url: url.trim() });
    if (!analizado.success) {
      setError(textoDeValidacion(analizado.error.issues));
      return;
    }
    try {
      await ejecutar(
        { metodo: 'POST', ruta: `/${hallazgoId}/evidencias`, cuerpo: analizado.data },
        t('hallazgos.evidencias.enlace.agregado'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('hallazgos.evidencias.enlace.titulo')}
      descripcion={t('hallazgos.evidencias.enlace.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void agregar();
            }}
          >
            {t('hallazgos.evidencias.enlace.agregar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('hallazgos.evidencias.enlace.nombre')}
          value={nombre}
          error={erroresDeCampo.nombre}
          maxLength={200}
          onChange={(evento) => {
            setNombre(evento.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('hallazgos.evidencias.enlace.url')}
          type="url"
          value={url}
          error={erroresDeCampo.url}
          onChange={(evento) => {
            setUrl(evento.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
