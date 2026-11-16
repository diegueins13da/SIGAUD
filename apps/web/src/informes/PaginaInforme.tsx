/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import type { RespuestaDetalleInforme, RespuestaPapelTrabajo } from '@sigaud/shared';
import {
  Esqueleto,
  Boton,
  CabeceraPagina,
  DialogoConfirmacion,
  EstadoVacio,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import {
  AlertCircle,
  CheckCircle2,
  CircleDashed,
  Download,
  ExternalLink,
  Link2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import { direccionDeArchivo, useCambioInforme, useInforme } from './api';
import { DialogoEditarInforme, DialogoEnlace, DialogoReunion, DialogoTexto } from './Dialogos';
import { EstadoInforme } from './EstadoInforme';
import { TarjetaHallazgos } from './TarjetaHallazgos';

/** Lo que falta para poder emitir, dicho con cifras («2 papeles sin visto bueno»). */
function motivosParaEmitir(preparacion: {
  faltantes: readonly string[];
  papelesTotal: number;
  papelesRevisados: number;
  reunionCierre: boolean;
}): string[] {
  const motivos: string[] = [];
  if (preparacion.faltantes.includes('papeles')) {
    motivos.push(
      preparacion.papelesTotal === 0
        ? t('informes.acciones.faltaPapeles')
        : t('informes.acciones.faltanVistosBuenos', {
            cantidad: preparacion.papelesTotal - preparacion.papelesRevisados,
          }),
    );
  }
  if (!preparacion.reunionCierre) motivos.push(t('informes.acciones.faltaReunion'));
  return motivos;
}

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });
const formatoFechaHora = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

type Dialogo =
  | 'editar'
  | 'eliminar'
  | 'enviar'
  | 'retirar'
  | 'devolver'
  | 'emitir'
  | 'revertir'
  | 'reunion'
  | 'acuse'
  | 'enlace'
  | undefined;

/** Un error de subida con el texto propio de los papeles (los códigos genéricos hablan de otros archivos). */
function textoDeSubida(error: unknown): string {
  if (error instanceof ErrorApi) {
    if (error.codigo === 'TIPO_ARCHIVO_NO_PERMITIDO') return t('informes.papeles.tipoNoPermitido');
    if (error.codigo === 'ARCHIVO_MUY_GRANDE') return t('informes.papeles.muyGrande');
  }
  return textoDeFallo(error);
}

/** Informe: sus datos, el control de emisión, los papeles de trabajo, la reunión de cierre y la distribución (F-04). */
export default function PaginaInforme() {
  const { id = '' } = useParams();
  const consulta = useInforme(id);
  useMigas(consulta.data ? [{ texto: consulta.data.codigo }] : []);

  if (consulta.isPending) {
    return <Esqueleto forma="lineas" etiqueta={t('informes.detalle.cargando')} />;
  }
  if (consulta.isError) {
    return (
      <EstadoVacio
        icono={<AlertCircle size={32} />}
        titulo={t('informes.detalle.errorCarga')}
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
    );
  }
  return <DetalleInforme informe={consulta.data} />;
}

function DetalleInforme({ informe }: { informe: RespuestaDetalleInforme }) {
  const navegar = useNavigate();
  const { ejecutar, ejecutarConAviso, ejecutando } = useCambioInforme();
  const avisos = useAvisos();
  const [dialogo, setDialogo] = useState<Dialogo>(undefined);
  const [papelPorQuitar, setPapelPorQuitar] = useState<RespuestaPapelTrabajo | undefined>(
    undefined,
  );
  const [subiendo, setSubiendo] = useState(false);
  const entradaArchivos = useRef<HTMLInputElement>(null);
  const { acciones } = informe;
  const cerrar = () => {
    setDialogo(undefined);
  };
  const ruta = (accion: string) => `/${informe.id}/${accion}`;

  async function confirmar(accion: string, mensaje: string): Promise<void> {
    const { exito } = await ejecutarConAviso({ metodo: 'POST', ruta: ruta(accion) }, mensaje);
    if (exito) cerrar();
  }

  async function subir(archivos: FileList | null): Promise<void> {
    if (!archivos || archivos.length === 0) return;
    const formulario = new FormData();
    for (const archivo of Array.from(archivos)) formulario.append('archivo', archivo);
    setSubiendo(true);
    try {
      await ejecutar(
        { metodo: 'POST', ruta: ruta('papeles-trabajo'), formulario },
        t('informes.papeles.subido'),
      );
    } catch (fallo) {
      avisos.mostrar(textoDeSubida(fallo), 'error');
    } finally {
      setSubiendo(false);
      if (entradaArchivos.current) entradaArchivos.current.value = '';
    }
  }

  const columnas: ColumnaTabla<RespuestaPapelTrabajo>[] = [
    {
      clave: 'nombre',
      titulo: t('informes.papeles.nombre'),
      celda: (fila) => (
        <>
          <strong>{fila.nombre}</strong>
          {fila.tamanoBytes === null ? null : (
            <span className="sg-cronograma__detalle">
              {t('informes.papeles.tamano', {
                tamano: Math.max(1, Math.round(fila.tamanoBytes / 1024)),
              })}
            </span>
          )}
        </>
      ),
    },
    {
      clave: 'tipo',
      titulo: t('informes.papeles.tipo'),
      celda: (fila) =>
        fila.tipo === 'nas' ? t('informes.papeles.tipoNas') : t('informes.papeles.tipoSharepoint'),
    },
    {
      clave: 'subidoPor',
      titulo: t('informes.papeles.subidoPor'),
      celda: (fila) => (
        <>
          {fila.subidoPor}
          <span className="sg-cronograma__detalle">
            {formatoFecha.format(new Date(fila.subidoEn))}
          </span>
        </>
      ),
    },
    {
      clave: 'visto',
      titulo: t('informes.papeles.visto'),
      celda: (fila) =>
        fila.revisado ? (
          <Pildora tono="completado">
            {t('informes.papeles.vistoPor', {
              persona: fila.revisadoPor ?? '',
              fecha: fila.revisadoEn ? formatoFecha.format(new Date(fila.revisadoEn)) : '',
            })}
          </Pildora>
        ) : (
          <Pildora tono="por_vencer">{t('informes.papeles.sinVisto')}</Pildora>
        ),
    },
    {
      clave: 'acciones',
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <div className="informes__acciones-fila">
          {fila.tipo === 'nas' && fila.archivoId ? (
            <a
              className="sg-boton sg-boton--secundario sg-boton--tabla asistente__enlace"
              href={direccionDeArchivo(fila.archivoId)}
              download
              aria-label={`${t('informes.papeles.descargar')}: ${fila.nombre}`}
            >
              <Download size={16} aria-hidden="true" /> {t('informes.papeles.descargar')}
            </a>
          ) : null}
          {fila.tipo === 'sharepoint' && fila.url ? (
            <a
              className="sg-boton sg-boton--secundario sg-boton--tabla asistente__enlace"
              href={fila.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t('informes.papeles.abrirEnlace')}: ${fila.nombre}`}
            >
              <ExternalLink size={16} aria-hidden="true" /> {t('informes.papeles.abrirEnlace')}
            </a>
          ) : null}
          {acciones.revisarPapeles && !fila.revisado ? (
            <Boton
              variante="secundario"
              aria-label={`${t('informes.papeles.revisar')}: ${fila.nombre}`}
              onClick={() => {
                void ejecutarConAviso(
                  {
                    metodo: 'POST',
                    ruta: '',
                    rutaCompleta: `/api/v1/papeles-trabajo/${fila.id}/revisar`,
                  },
                  t('informes.papeles.revisado'),
                );
              }}
            >
              {t('informes.papeles.revisar')}
            </Boton>
          ) : null}
          {acciones.subirPapeles && !fila.revisado ? (
            <Boton
              variante="secundario"
              aria-label={`${t('informes.papeles.quitar')}: ${fila.nombre}`}
              onClick={() => {
                setPapelPorQuitar(fila);
              }}
            >
              {t('informes.papeles.quitar')}
            </Boton>
          ) : null}
        </div>
      ),
    },
  ];

  const { preparacion } = informe;

  return (
    <>
      <p className="informes__migas">
        <Link to="/informes">{t('informes.detalle.volver')}</Link>
      </p>
      <CabeceraPagina
        titulo={informe.codigo}
        subtitulo={informe.asunto}
        acciones={
          <div className="informes__acciones">
            <EstadoInforme estado={informe.estado} />
            {acciones.editar ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('editar');
                }}
              >
                {t('informes.acciones.editar')}
              </Boton>
            ) : null}
            {acciones.enviarRevision ? (
              <Boton
                onClick={() => {
                  setDialogo('enviar');
                }}
              >
                {t('informes.acciones.enviarRevision')}
              </Boton>
            ) : null}
            {acciones.retirar ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('retirar');
                }}
              >
                {t('informes.acciones.retirar')}
              </Boton>
            ) : null}
            {acciones.devolver ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('devolver');
                }}
              >
                {t('informes.acciones.devolver')}
              </Boton>
            ) : null}
            {acciones.emitir ? (
              <>
                <Boton
                  aria-disabled={preparacion.listo ? undefined : true}
                  aria-describedby={preparacion.listo ? undefined : 'motivo-emitir'}
                  onClick={() => {
                    // Con requisitos pendientes el botón sigue enfocable (para que se lea el motivo) pero no actúa.
                    if (preparacion.listo) setDialogo('emitir');
                  }}
                >
                  {t('informes.acciones.emitir')}
                </Boton>
                {preparacion.listo ? null : (
                  <p id="motivo-emitir" className="informes__bloqueo">
                    {t('informes.acciones.emitirBloqueado', {
                      motivos: motivosParaEmitir(preparacion).join(' y '),
                    })}
                  </p>
                )}
              </>
            ) : null}
            {acciones.revertirEmision ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('revertir');
                }}
              >
                {t('informes.acciones.revertirEmision')}
              </Boton>
            ) : null}
            {acciones.darAcuse ? (
              <Boton
                onClick={() => {
                  setDialogo('acuse');
                }}
              >
                {t('informes.acciones.darAcuse')}
              </Boton>
            ) : null}
            {acciones.eliminar ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('eliminar');
                }}
              >
                {t('informes.acciones.eliminar')}
              </Boton>
            ) : null}
          </div>
        }
      />

      {informe.estado === 'devuelto' && informe.notaDevolucion ? (
        <div className="paar__alerta paar__alerta--orden" role="status">
          <h3>{t('informes.detalle.devueltoTitulo')}</h3>
          <p>{informe.notaDevolucion}</p>
        </div>
      ) : null}

      <div className="informes__rejilla">
        <Tarjeta titulo={t('informes.detalle.datos')}>
          <dl className="paar__datos">
            <div>
              <dt>{t('informes.detalle.tipo')}</dt>
              <dd>{t(`informes.origen.${informe.origen}`)}</dd>
            </div>
            <div>
              <dt>{t('informes.detalle.dueno')}</dt>
              <dd>{informe.dueno?.nombre ?? t('informes.detalle.sinDato')}</dd>
            </div>
            <div>
              <dt>{t('informes.detalle.actividad')}</dt>
              <dd>
                {informe.actividad
                  ? `${informe.actividad.codigo} · ${informe.actividad.nombre}`
                  : t('informes.detalle.sinActividad')}
              </dd>
            </div>
            <div>
              <dt>{t('informes.detalle.hallazgos')}</dt>
              <dd>{informe.cantidadHallazgos}</dd>
            </div>
            <div>
              <dt>{t('informes.detalle.emitidoEn')}</dt>
              <dd>
                {informe.emitidoEn
                  ? formatoFechaHora.format(new Date(informe.emitidoEn))
                  : t('informes.detalle.sinDato')}
              </dd>
            </div>
            <div>
              <dt>{t('informes.detalle.carpeta')}</dt>
              <dd>{informe.carpetaNas ?? t('informes.detalle.sinCarpeta')}</dd>
            </div>
          </dl>
        </Tarjeta>

        <Tarjeta titulo={t('informes.control.titulo')}>
          <p className="informes__resumen-control">
            {preparacion.listo ? t('informes.control.listo') : t('informes.control.pendiente')}
          </p>
          <ul className="informes__requisitos">
            <li>
              {preparacion.faltantes.includes('papeles') ? (
                <CircleDashed size={18} aria-label={t('informes.control.falta')} />
              ) : (
                <CheckCircle2 size={18} aria-label={t('informes.control.cumple')} />
              )}
              {preparacion.papelesTotal === 0
                ? t('informes.control.papelesSin')
                : t('informes.control.papeles', {
                    revisados: preparacion.papelesRevisados,
                    total: preparacion.papelesTotal,
                  })}
            </li>
            <li>
              {preparacion.reunionCierre ? (
                <CheckCircle2 size={18} aria-label={t('informes.control.cumple')} />
              ) : (
                <CircleDashed size={18} aria-label={t('informes.control.falta')} />
              )}
              {t('informes.control.reunion')}
            </li>
          </ul>
        </Tarjeta>
      </div>

      <TarjetaHallazgos informe={informe} />

      {informe.papelesTrabajo.length > 0 || acciones.subirPapeles ? (
        <Tarjeta
          titulo={t('informes.papeles.titulo')}
          acciones={
            acciones.subirPapeles ? (
              <div className="informes__acciones">
                <input
                  ref={entradaArchivos}
                  type="file"
                  multiple
                  hidden
                  aria-label={t('informes.papeles.subir')}
                  onChange={(evento) => {
                    void subir(evento.target.files);
                  }}
                />
                <Boton
                  variante="secundario"
                  icono={<Upload size={16} />}
                  cargando={subiendo}
                  onClick={() => entradaArchivos.current?.click()}
                >
                  {subiendo ? t('informes.papeles.subiendo') : t('informes.papeles.subir')}
                </Boton>
                <Boton
                  variante="secundario"
                  icono={<Link2 size={16} />}
                  onClick={() => {
                    setDialogo('enlace');
                  }}
                >
                  {t('informes.papeles.agregarEnlace')}
                </Boton>
              </div>
            ) : undefined
          }
        >
          <Tabla
            descripcion={t('informes.papeles.tabla')}
            columnas={columnas}
            filas={informe.papelesTrabajo}
            clave={(fila) => fila.id}
            vacio={<EstadoVacio titulo={t('informes.papeles.vacio')} />}
          />
        </Tarjeta>
      ) : null}

      <Tarjeta
        titulo={t('informes.reunion.titulo')}
        acciones={
          acciones.registrarReunion ? (
            <Boton
              variante="secundario"
              onClick={() => {
                setDialogo('reunion');
              }}
            >
              {informe.reunionCierre
                ? t('informes.reunion.editar')
                : t('informes.reunion.registrar')}
            </Boton>
          ) : undefined
        }
      >
        {informe.reunionCierre ? (
          <dl className="paar__datos">
            <div>
              <dt>{t('informes.reunion.fecha')}</dt>
              <dd>
                {formatoFecha.format(new Date(`${informe.reunionCierre.realizadaEl}T00:00:00`))}
              </dd>
            </div>
            <div>
              <dt>{t('informes.reunion.acta')}</dt>
              <dd>{informe.reunionCierre.numeroActa}</dd>
            </div>
            <div>
              <dt>{t('informes.reunion.asistentes')}</dt>
              <dd>{informe.reunionCierre.asistentes || t('informes.detalle.sinDato')}</dd>
            </div>
            <div>
              <dt>{t('informes.reunion.respuestaEscrita')}</dt>
              <dd>
                {informe.reunionCierre.respuestaEscrita
                  ? t('informes.reunion.si')
                  : t('informes.reunion.no')}
              </dd>
            </div>
          </dl>
        ) : (
          <p>{t('informes.reunion.sin')}</p>
        )}
      </Tarjeta>

      {informe.encuesta ? (
        <Tarjeta titulo={t('informes.encuesta.resultado')}>
          <p>
            {t('informes.encuesta.respondidas', {
              respondidas: informe.encuesta.respondidas,
              total: informe.encuesta.total,
            })}
          </p>
          {informe.encuesta.promedios ? (
            <>
              <dl className="paar__datos">
                {(['claridad', 'utilidad', 'conducta'] as const).map((criterio) => (
                  <div key={criterio}>
                    <dt>{t(`informes.encuesta.${criterio}`)}</dt>
                    <dd>
                      {t('informes.encuesta.promedio', {
                        valor: informe.encuesta?.promedios?.[criterio] ?? 0,
                      })}
                    </dd>
                  </div>
                ))}
              </dl>
              {informe.encuesta.comentarios.length > 0 ? (
                <>
                  <h3>{t('informes.encuesta.comentarios')}</h3>
                  <ul className="paar__lista">
                    {informe.encuesta.comentarios.map((comentario, indice) => (
                      <li key={indice}>{comentario}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          ) : (
            <p>{t('informes.encuesta.sinRespuestas')}</p>
          )}
        </Tarjeta>
      ) : null}

      <Tarjeta titulo={t('informes.distribucion.titulo')}>
        {informe.distribuciones.length === 0 ? (
          <p>{t('informes.distribucion.sin')}</p>
        ) : (
          <Tabla
            descripcion={t('informes.distribucion.tabla')}
            columnas={[
              {
                clave: 'destinatario',
                titulo: t('informes.distribucion.destinatario'),
                celda: (fila) => t(`informes.distribucion.${fila.destinatario}`),
              },
              {
                clave: 'acuse',
                titulo: t('informes.distribucion.acuse'),
                celda: (fila) =>
                  fila.acuseEn ? (
                    formatoFechaHora.format(new Date(fila.acuseEn))
                  ) : (
                    <Pildora tono="por_vencer">{t('informes.distribucion.pendiente')}</Pildora>
                  ),
              },
            ]}
            filas={informe.distribuciones}
            clave={(fila) => fila.destinatario}
          />
        )}
      </Tarjeta>

      {dialogo === 'editar' ? <DialogoEditarInforme informe={informe} alCerrar={cerrar} /> : null}
      {dialogo === 'reunion' ? <DialogoReunion informe={informe} alCerrar={cerrar} /> : null}
      {dialogo === 'enlace' ? <DialogoEnlace informeId={informe.id} alCerrar={cerrar} /> : null}
      {dialogo === 'devolver' ? (
        <DialogoTexto
          titulo={t('informes.revision.devolverTitulo')}
          descripcion={t('informes.revision.devolverDescripcion')}
          etiqueta={t('informes.revision.nota')}
          textoAccion={t('informes.revision.devolverConfirmar')}
          alCerrar={cerrar}
          alEnviar={async (nota) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('devolver'), cuerpo: { nota } },
              t('informes.revision.devuelto'),
            );
          }}
        />
      ) : null}
      {dialogo === 'revertir' ? (
        <DialogoTexto
          titulo={t('informes.emision.revertirTitulo')}
          descripcion={t('informes.emision.revertirDescripcion')}
          etiqueta={t('informes.emision.motivo')}
          textoAccion={t('informes.emision.revertirConfirmar')}
          alCerrar={cerrar}
          alEnviar={async (motivo) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('revertir-emision'), cuerpo: { motivo } },
              t('informes.emision.revertido'),
            );
          }}
        />
      ) : null}
      {dialogo === 'eliminar' ? (
        <DialogoTexto
          titulo={t('informes.eliminar.titulo')}
          descripcion={t('informes.eliminar.descripcion')}
          etiqueta={t('informes.eliminar.motivo')}
          textoAccion={t('informes.eliminar.confirmar')}
          alCerrar={cerrar}
          alEnviar={async (motivo) => {
            await ejecutar(
              { metodo: 'DELETE', ruta: `/${informe.id}`, cuerpo: { motivo } },
              t('informes.eliminar.hecho'),
            );
            void navegar('/informes');
          }}
        />
      ) : null}

      <DialogoConfirmacion
        abierto={dialogo === 'acuse'}
        alCerrar={cerrar}
        titulo={t('informes.acuse.titulo')}
        descripcion={t('informes.acuse.descripcion')}
        textoConfirmar={t('informes.acuse.confirmar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('acuse', t('informes.acuse.hecho'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'enviar'}
        alCerrar={cerrar}
        titulo={t('informes.revision.enviarTitulo')}
        descripcion={t('informes.revision.enviarDescripcion')}
        textoConfirmar={t('informes.revision.enviar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('enviar-revision', t('informes.revision.enviado'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'retirar'}
        alCerrar={cerrar}
        titulo={t('informes.revision.retirarTitulo')}
        descripcion={t('informes.revision.retirarDescripcion')}
        textoConfirmar={t('informes.revision.retirar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('retirar', t('informes.revision.retirado'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'emitir'}
        alCerrar={cerrar}
        titulo={t('informes.emision.titulo')}
        descripcion={t('informes.emision.descripcion')}
        textoConfirmar={t('informes.emision.confirmar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('emitir', t('informes.emision.hecho'));
        }}
      />
      <DialogoConfirmacion
        abierto={papelPorQuitar !== undefined}
        alCerrar={() => {
          setPapelPorQuitar(undefined);
        }}
        titulo={t('informes.papeles.quitarTitulo')}
        descripcion={`${papelPorQuitar?.nombre ?? ''}. ${t('informes.papeles.quitarDescripcion')}`}
        textoConfirmar={t('informes.papeles.quitar')}
        peligro
        cargando={ejecutando}
        alConfirmar={() => {
          if (!papelPorQuitar) return;
          void (async () => {
            const { exito } = await ejecutarConAviso(
              {
                metodo: 'DELETE',
                ruta: '',
                rutaCompleta: `/api/v1/papeles-trabajo/${papelPorQuitar.id}`,
              },
              t('informes.papeles.quitado'),
            );
            if (exito) setPapelPorQuitar(undefined);
          })();
        }}
      />
    </>
  );
}
