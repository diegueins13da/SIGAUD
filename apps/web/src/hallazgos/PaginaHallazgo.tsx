import type { RespuestaDetalleHallazgo } from '@sigaud/shared';
import {
  Esqueleto,
  Boton,
  CabeceraPagina,
  DialogoConfirmacion,
  EstadoVacio,
  PanelLateral,
  Pildora,
  Tarjeta,
  Pestanas,
} from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';

type PestanaHallazgo = 'detalle' | 'seguimiento' | 'historial';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { DialogoTexto } from '../informes/Dialogos';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import { useSesionActiva } from '../autenticacion/sesion';
import { useAccesosEvidencias, useCambioHallazgo, useHallazgo } from './api';
import { DialogoResponder } from './DialogoResponder';
import { TarjetaEvidencias } from './TarjetaEvidencias';
import { TarjetaReprogramaciones } from './TarjetaReprogramaciones';
import { TarjetaVerificacion } from './TarjetaVerificacion';
import { AlertaDeHallazgo, RiesgoDeHallazgo, textoDeEstado } from './Etiquetas';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });
const formatoFechaHora = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const enFecha = (fecha: string | null): string =>
  fecha ? formatoFecha.format(new Date(`${fecha}T00:00:00`)) : t('hallazgos.detalle.sinDato');

type Dialogo =
  | 'responder'
  | 'aprobar'
  | 'devolver'
  | 'mantener'
  | 'descargo'
  | 'aprobarRiesgo'
  | 'rechazarRiesgo'
  | 'conocimiento'
  | 'validar'
  | 'devolverEvidencias'
  | 'aprobarCierre'
  | 'devolverCierre'
  | 'reabrir'
  | undefined;

/** Texto del tipo de movimiento; si es uno que esta pantalla no conoce, el propio código. */
function textoDeEvento(tipo: string): string {
  const texto = t(`hallazgos.evento.${tipo}`);
  return texto.startsWith('hallazgos.evento.') ? tipo : texto;
}

/** Los datos de un movimiento que se muestran en la bitácora; el resto es interno. */
const DATOS_VISIBLES = new Set([
  'motivo',
  'nota',
  'nivel',
  'resultado',
  'fechaNueva',
  'fechaOrigen',
  'fechaPropuesta',
  'nombre',
  'version',
  'acta',
  'cantidad',
  'hallazgoNuevo',
  'reincidenciaDe',
  'postura',
  'excedePlazo',
]);

/** El detalle de un movimiento para la bitácora, con sus etiquetas: «Motivo: …, Versión: 2». */
function detalleDeEvento(datos: Record<string, string | number | boolean | null>): string {
  return Object.entries(datos)
    .flatMap(([clave, valor]) => {
      if (!DATOS_VISIBLES.has(clave) || valor === null || valor === '') return [];
      const texto =
        typeof valor === 'boolean' ? (valor ? t('comun.si') : t('comun.no')) : String(valor);
      return [`${t(`hallazgos.bitacora.datos.${clave}`)}: ${texto}`];
    })
    .join(' · ');
}

/** Quién abrió cada evidencia y cuándo (RF-46, RF-52). */
function AccesosAEvidencias({ hallazgoId }: { hallazgoId: string }) {
  const consulta = useAccesosEvidencias(hallazgoId);
  return (
    <Tarjeta titulo={t('hallazgos.accesos.titulo')}>
      {consulta.data && consulta.data.length > 0 ? (
        <ol className="paar__lista" aria-label={t('hallazgos.accesos.titulo')}>
          {consulta.data.map((acceso) => (
            <li key={acceso.id}>
              <strong>
                {acceso.evidencia.nombre} (v{acceso.evidencia.version})
              </strong>{' '}
              · {acceso.usuario} · {formatoFechaHora.format(new Date(acceso.ocurridoEn))}
              {acceso.ip ? <span className="sg-cronograma__detalle">{acceso.ip}</span> : null}
            </li>
          ))}
        </ol>
      ) : (
        <p>{consulta.isPending ? t('comun.cargando') : t('hallazgos.accesos.vacio')}</p>
      )}
    </Tarjeta>
  );
}

/** Hallazgo: sus datos, la respuesta del área, el plan de acción, el historial y los accesos a las evidencias (F-05, RF-52). */
export default function PaginaHallazgo() {
  const { id = '' } = useParams();
  const consulta = useHallazgo(id, true);
  useMigas(consulta.data ? [{ texto: consulta.data.codigo }] : []);

  if (consulta.isPending) {
    return <Esqueleto forma="lineas" etiqueta={t('hallazgos.detalle.cargando')} />;
  }
  if (consulta.isError) {
    return (
      <EstadoVacio
        icono={<AlertCircle size={32} />}
        titulo={
          consulta.error instanceof ErrorApi && consulta.error.codigo === 'NO_ENCONTRADO'
            ? t('hallazgos.detalle.noEncontrado')
            : t('hallazgos.detalle.errorCarga')
        }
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
    );
  }
  return <DetalleHallazgo hallazgo={consulta.data} />;
}

/**
 * El detalle del hallazgo. En la página lleva su propia cabecera; en el panel lateral (`enPanel`) la cabecera es la
 * del panel y se ofrece abrir la pantalla completa (06 §4).
 */
export function DetalleHallazgo({
  hallazgo,
  enPanel,
}: {
  hallazgo: RespuestaDetalleHallazgo;
  enPanel?: { alCerrar: () => void };
}) {
  const { ejecutar, ejecutarConAviso, ejecutando } = useCambioHallazgo();
  const permisos = useSesionActiva().permisos;
  // Los papeles de trabajo y los accesos a las evidencias son del equipo de auditoría.
  const veLosPapeles = permisos.includes('papel_trabajo.subir');
  const [dialogo, setDialogo] = useState<Dialogo>(undefined);
  const { acciones, planAccion, riesgoAsumido, entregable } = hallazgo;
  const cerrar = () => {
    setDialogo(undefined);
  };
  const ruta = (accion: string) => `/${hallazgo.id}/${accion}`;

  async function confirmar(accion: string, mensaje: string): Promise<void> {
    const { exito } = await ejecutarConAviso({ metodo: 'POST', ruta: ruta(accion) }, mensaje);
    if (exito) cerrar();
  }

  const botones = (
    <div className="informes__acciones">
      <RiesgoDeHallazgo riesgo={hallazgo.riesgo} />
      {/* «Cerrado» ya lo dice el estado de abajo («Completado», «Desestimado»…): no se repite. */}
      {hallazgo.alerta === 'cerrado' ? null : <AlertaDeHallazgo alerta={hallazgo.alerta} />}
      {acciones.responder ? (
        <Boton
          onClick={() => {
            setDialogo('responder');
          }}
        >
          {t('hallazgos.acciones.responder')}
        </Boton>
      ) : null}
      {acciones.revisarPlan ? (
        <>
          <Boton
            onClick={() => {
              setDialogo('aprobar');
            }}
          >
            {t('hallazgos.acciones.aprobarPlan')}
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setDialogo('devolver');
            }}
          >
            {t('hallazgos.acciones.devolverPlan')}
          </Boton>
        </>
      ) : null}
      {acciones.validarEvidencias ? (
        <>
          <Boton
            onClick={() => {
              setDialogo('validar');
            }}
          >
            {t('hallazgos.acciones.validarEvidencias')}
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setDialogo('devolverEvidencias');
            }}
          >
            {t('hallazgos.acciones.devolverEvidencias')}
          </Boton>
        </>
      ) : null}
      {acciones.aprobarCierre ? (
        <>
          <Boton
            onClick={() => {
              setDialogo('aprobarCierre');
            }}
          >
            {t('hallazgos.acciones.aprobarCierre')}
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setDialogo('devolverCierre');
            }}
          >
            {t('hallazgos.acciones.devolverCierre')}
          </Boton>
        </>
      ) : null}
      {acciones.reabrir ? (
        <Boton
          variante="secundario"
          onClick={() => {
            setDialogo('reabrir');
          }}
        >
          {t('hallazgos.acciones.reabrir')}
        </Boton>
      ) : null}
      {acciones.decidirRiesgo ? (
        <>
          <Boton
            onClick={() => {
              setDialogo('aprobarRiesgo');
            }}
          >
            {t('hallazgos.acciones.aprobarRiesgo')}
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setDialogo('rechazarRiesgo');
            }}
          >
            {t('hallazgos.acciones.rechazarRiesgo')}
          </Boton>
        </>
      ) : null}
      {acciones.tomarConocimiento ? (
        <Boton
          onClick={() => {
            setDialogo('conocimiento');
          }}
        >
          {t('hallazgos.acciones.tomarConocimiento')}
        </Boton>
      ) : null}
      {acciones.decidirDiscrepancia ? (
        <>
          <Boton
            onClick={() => {
              setDialogo('mantener');
            }}
          >
            {t('hallazgos.acciones.mantener')}
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setDialogo('descargo');
            }}
          >
            {t('hallazgos.acciones.aceptarDescargo')}
          </Boton>
        </>
      ) : null}
    </div>
  );

  const [pestana, setPestana] = useState<PestanaHallazgo>('detalle');
  const cuerpo = (
    <>
      {planAccion?.notaRevision && hallazgo.estado === 'plan_devuelto' ? (
        <div className="paar__alerta paar__alerta--orden" role="status">
          <h3>{t('hallazgos.plan.nota')}</h3>
          <p>{planAccion.notaRevision}</p>
        </div>
      ) : null}

      <Pestanas
        descripcion={t('hallazgos.pestanas.descripcion')}
        valor={pestana}
        alCambiar={(valor) => {
          setPestana(valor as PestanaHallazgo);
        }}
        elementos={[
          {
            valor: 'detalle',
            etiqueta: t('hallazgos.pestanas.detalle'),
            contenido: (
              <>
                <div className="informes__rejilla">
                  <Tarjeta titulo={t('hallazgos.detalle.datos')}>
                    <dl className="paar__datos">
                      <div>
                        <dt>{t('hallazgos.lista.estado')}</dt>
                        <dd>{textoDeEstado(hallazgo.estado)}</dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.informe')}</dt>
                        <dd>
                          <Link to={`/informes/${hallazgo.informe.id}`}>
                            {hallazgo.informe.codigo}
                          </Link>
                        </dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.area')}</dt>
                        <dd>{hallazgo.cargo.area}</dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.levantadoPor')}</dt>
                        <dd>{hallazgo.levantadoPor}</dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.fechaCompromiso')}</dt>
                        <dd>{enFecha(hallazgo.fechaCompromiso)}</dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.fechaOriginal')}</dt>
                        <dd>{enFecha(hallazgo.fechaCompromisoOriginal)}</dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.avance')}</dt>
                        <dd>{`${String(hallazgo.porcentajeAvance)} %`}</dd>
                      </div>
                      <div>
                        <dt>{t('hallazgos.detalle.plazoMaximo')}</dt>
                        <dd>
                          {t('hallazgos.detalle.plazoMaximoValor', {
                            dias: hallazgo.plazoMaximo.dias,
                            fecha: enFecha(hallazgo.plazoMaximo.fechaLimite),
                          })}
                        </dd>
                      </div>
                      {hallazgo.cerradoEl ? (
                        <div>
                          <dt>{t('hallazgos.detalle.cerradoEl')}</dt>
                          <dd>{enFecha(hallazgo.cerradoEl)}</dd>
                        </div>
                      ) : null}
                      {hallazgo.reincidenciaDe ? (
                        <div>
                          <dt>{t('hallazgos.detalle.reincidencia')}</dt>
                          <dd>
                            <Link to={`/hallazgos/${hallazgo.reincidenciaDe.id}`}>
                              {hallazgo.reincidenciaDe.codigo}
                            </Link>
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  </Tarjeta>

                  <Tarjeta titulo={t('hallazgos.detalle.descripcion')}>
                    <dl className="paar__datos">
                      <div>
                        <dt>{t('hallazgos.detalle.condicion')}</dt>
                        <dd>{hallazgo.condicion}</dd>
                      </div>
                      {hallazgo.criterio ? (
                        <div>
                          <dt>{t('hallazgos.detalle.criterio')}</dt>
                          <dd>{hallazgo.criterio}</dd>
                        </div>
                      ) : null}
                      {hallazgo.causaRaiz ? (
                        <div>
                          <dt>{t('hallazgos.detalle.causaRaiz')}</dt>
                          <dd>{hallazgo.causaRaiz}</dd>
                        </div>
                      ) : null}
                      {hallazgo.recomendacion ? (
                        <div>
                          <dt>{t('hallazgos.detalle.recomendacion')}</dt>
                          <dd>{hallazgo.recomendacion}</dd>
                        </div>
                      ) : null}
                      {entregable ? (
                        <div>
                          <dt>{t('hallazgos.detalle.entregable')}</dt>
                          <dd>{entregable.descripcion}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </Tarjeta>
                </div>
              </>
            ),
          },
          {
            valor: 'seguimiento',
            etiqueta: t('hallazgos.pestanas.seguimiento'),
            contenido: (
              <>
                <Tarjeta titulo={t('hallazgos.plan.titulo')}>
                  {planAccion ? (
                    <dl className="paar__datos">
                      <div>
                        <dt>{t('hallazgos.plan.postura')}</dt>
                        <dd>
                          {t(`hallazgos.plan.posturas.${planAccion.postura}`)}{' '}
                          <Pildora tono="neutro">
                            {t(`hallazgos.plan.estados.${planAccion.estado}`)}
                          </Pildora>
                        </dd>
                      </div>
                      {planAccion.accion ? (
                        <div>
                          <dt>{t('hallazgos.plan.accion')}</dt>
                          <dd>{planAccion.accion}</dd>
                        </div>
                      ) : null}
                      {planAccion.ejecutor ? (
                        <div>
                          <dt>{t('hallazgos.plan.ejecutor')}</dt>
                          <dd>{planAccion.ejecutor}</dd>
                        </div>
                      ) : null}
                      {planAccion.fechaPropuesta ? (
                        <div>
                          <dt>{t('hallazgos.plan.fechaPropuesta')}</dt>
                          <dd>{enFecha(planAccion.fechaPropuesta)}</dd>
                        </div>
                      ) : null}
                      {planAccion.argumento ? (
                        <div>
                          <dt>{t('hallazgos.plan.argumento')}</dt>
                          <dd>{planAccion.argumento}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                  {planAccion?.excedePlazo ? <p>{t('hallazgos.plan.excedePlazo')}</p> : null}
                  {riesgoAsumido ? (
                    <>
                      <h3>{t('hallazgos.plan.riesgoAsumido')}</h3>
                      <p>{riesgoAsumido.justificacion}</p>
                      <p>
                        <Pildora tono="neutro">
                          {t(`hallazgos.riesgoAsumido.estados.${riesgoAsumido.estado}`)}
                        </Pildora>
                      </p>
                      {riesgoAsumido.motivoRechazo ? (
                        <p>
                          <strong>{t('hallazgos.riesgoAsumido.motivoRechazo')}:</strong>{' '}
                          {riesgoAsumido.motivoRechazo}
                        </p>
                      ) : null}
                      {riesgoAsumido.actaOrgano ? (
                        <p>
                          <strong>{t('hallazgos.riesgoAsumido.acta')}:</strong>{' '}
                          {riesgoAsumido.actaOrgano}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  {!planAccion && !riesgoAsumido ? <p>{t('hallazgos.plan.sinRespuesta')}</p> : null}
                </Tarjeta>

                {entregable && hallazgo.planAccion?.estado === 'aprobado' ? (
                  <TarjetaEvidencias hallazgo={hallazgo} entregable={entregable} />
                ) : null}

                {hallazgo.planAccion?.estado === 'aprobado' ||
                hallazgo.reprogramaciones.length > 0 ? (
                  <TarjetaReprogramaciones hallazgo={hallazgo} />
                ) : null}

                {hallazgo.verificacionPosterior ? (
                  <TarjetaVerificacion
                    hallazgo={hallazgo}
                    verificacion={hallazgo.verificacionPosterior}
                  />
                ) : null}

                {veLosPapeles ? (
                  <>
                    <AccesosAEvidencias hallazgoId={hallazgo.id} />
                    <p>
                      <Link
                        className="sg-boton sg-boton--secundario"
                        to={`/informes/${hallazgo.informe.id}`}
                      >
                        {t('hallazgos.papeles.boton', { informe: hallazgo.informe.codigo })}
                      </Link>
                    </p>
                  </>
                ) : null}
              </>
            ),
          },
          {
            valor: 'historial',
            etiqueta: t('hallazgos.pestanas.historial'),
            contenido: (
              <>
                <Tarjeta titulo={t('hallazgos.historial.titulo')}>
                  {hallazgo.eventos.length === 0 ? (
                    <p>{t('hallazgos.historial.vacio')}</p>
                  ) : (
                    <ol className="paar__lista">
                      {hallazgo.eventos.map((evento) => (
                        <li key={evento.id}>
                          <strong>{textoDeEvento(evento.tipo)}</strong> · {evento.nombreActor} ·{' '}
                          {formatoFechaHora.format(new Date(evento.ocurridoEn))}
                          {detalleDeEvento(evento.datos) ? (
                            <span className="sg-cronograma__detalle">
                              {detalleDeEvento(evento.datos)}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  )}
                </Tarjeta>
              </>
            ),
          },
        ]}
      />
    </>
  );

  const dialogos = (
    <>
      {dialogo === 'responder' ? <DialogoResponder hallazgo={hallazgo} alCerrar={cerrar} /> : null}
      {dialogo === 'devolver' ? (
        <DialogoTexto
          titulo={t('hallazgos.revision.devolverTitulo')}
          descripcion={t('hallazgos.revision.devolverDescripcion')}
          etiqueta={t('hallazgos.revision.nota')}
          textoAccion={t('hallazgos.revision.devolver')}
          alCerrar={cerrar}
          alEnviar={async (nota) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('plan-accion/devolver'), cuerpo: { nota } },
              t('hallazgos.revision.devuelto'),
            );
          }}
        />
      ) : null}
      {dialogo === 'mantener' ? (
        <DialogoTexto
          titulo={t('hallazgos.revision.mantenerTitulo')}
          descripcion={t('hallazgos.revision.mantenerDescripcion')}
          etiqueta={t('hallazgos.revision.nota')}
          textoAccion={t('hallazgos.revision.mantener')}
          alCerrar={cerrar}
          alEnviar={async (nota) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('discrepancia/mantener'), cuerpo: { nota } },
              t('hallazgos.revision.mantenido'),
            );
          }}
        />
      ) : null}
      {dialogo === 'devolverEvidencias' || dialogo === 'devolverCierre' ? (
        <DialogoTexto
          titulo={
            dialogo === 'devolverCierre'
              ? t('hallazgos.cierre.devolverCierreTitulo')
              : t('hallazgos.cierre.devolverEvidenciasTitulo')
          }
          descripcion={t('hallazgos.cierre.devolverDescripcion')}
          etiqueta={t('hallazgos.cierre.nota')}
          textoAccion={t('hallazgos.cierre.devolver')}
          alCerrar={cerrar}
          alEnviar={async (nota) => {
            await ejecutar(
              {
                metodo: 'POST',
                ruta: ruta(
                  dialogo === 'devolverCierre' ? 'cierre/devolver' : 'evidencias/devolver',
                ),
                cuerpo: { nota },
              },
              t('hallazgos.cierre.devuelto'),
            );
          }}
        />
      ) : null}
      {dialogo === 'reabrir' ? (
        <DialogoTexto
          titulo={t('hallazgos.cierre.reabrirTitulo')}
          descripcion={t('hallazgos.cierre.reabrirDescripcion')}
          etiqueta={t('hallazgos.cierre.motivo')}
          textoAccion={t('hallazgos.cierre.reabrirConfirmar')}
          alCerrar={cerrar}
          alEnviar={async (motivo) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('reabrir'), cuerpo: { motivo } },
              t('hallazgos.cierre.reabierto'),
            );
          }}
        />
      ) : null}
      <DialogoConfirmacion
        abierto={dialogo === 'validar'}
        alCerrar={cerrar}
        titulo={t('hallazgos.cierre.validarTitulo')}
        descripcion={t('hallazgos.cierre.validarDescripcion')}
        textoConfirmar={t('hallazgos.cierre.validar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('evidencias/validar', t('hallazgos.cierre.validado'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'aprobarCierre'}
        alCerrar={cerrar}
        titulo={t('hallazgos.cierre.aprobarTitulo')}
        descripcion={t('hallazgos.cierre.aprobarDescripcion')}
        textoConfirmar={t('hallazgos.cierre.aprobar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('cierre/aprobar', t('hallazgos.cierre.aprobado'));
        }}
      />
      {dialogo === 'rechazarRiesgo' ? (
        <DialogoTexto
          titulo={t('hallazgos.riesgoAsumido.rechazarTitulo')}
          descripcion={t('hallazgos.riesgoAsumido.rechazarDescripcion')}
          etiqueta={t('hallazgos.riesgoAsumido.motivo')}
          textoAccion={t('hallazgos.riesgoAsumido.rechazar')}
          alCerrar={cerrar}
          alEnviar={async (motivo) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('riesgo-asumido/rechazar'), cuerpo: { motivo } },
              t('hallazgos.riesgoAsumido.rechazado'),
            );
          }}
        />
      ) : null}
      {dialogo === 'conocimiento' ? (
        <DialogoTexto
          titulo={t('hallazgos.riesgoAsumido.conocimientoTitulo')}
          descripcion={t('hallazgos.riesgoAsumido.conocimientoDescripcion')}
          etiqueta={t('hallazgos.riesgoAsumido.numeroActa')}
          textoAccion={t('hallazgos.riesgoAsumido.registrar')}
          alCerrar={cerrar}
          alEnviar={async (acta) => {
            await ejecutar(
              { metodo: 'POST', ruta: ruta('riesgo-asumido/tomar-conocimiento'), cuerpo: { acta } },
              t('hallazgos.riesgoAsumido.conocimientoHecho'),
            );
          }}
        />
      ) : null}
      <DialogoConfirmacion
        abierto={dialogo === 'aprobarRiesgo'}
        alCerrar={cerrar}
        titulo={t('hallazgos.riesgoAsumido.aprobarTitulo')}
        descripcion={t('hallazgos.riesgoAsumido.aprobarDescripcion')}
        textoConfirmar={t('hallazgos.riesgoAsumido.aprobar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('riesgo-asumido/aprobar', t('hallazgos.riesgoAsumido.aprobado'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'aprobar'}
        alCerrar={cerrar}
        titulo={t('hallazgos.revision.aprobarTitulo')}
        descripcion={t('hallazgos.revision.aprobarDescripcion')}
        textoConfirmar={t('hallazgos.revision.aprobar')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('plan-accion/aprobar', t('hallazgos.revision.aprobado'));
        }}
      />
      <DialogoConfirmacion
        abierto={dialogo === 'descargo'}
        alCerrar={cerrar}
        titulo={t('hallazgos.revision.descargoTitulo')}
        descripcion={t('hallazgos.revision.descargoDescripcion')}
        textoConfirmar={t('hallazgos.revision.descargo')}
        cargando={ejecutando}
        alConfirmar={() => {
          void confirmar('discrepancia/aceptar', t('hallazgos.revision.descargoHecho'));
        }}
      />
    </>
  );

  if (enPanel) {
    return (
      <>
        <PanelLateral
          abierto
          alCerrar={enPanel.alCerrar}
          titulo={hallazgo.titulo}
          codigo={hallazgo.codigo}
          estado={<AlertaDeHallazgo alerta={hallazgo.alerta} />}
          acciones={botones}
        >
          <p>
            <Link to={`/hallazgos/${hallazgo.id}`}>{t('hallazgos.detalle.abrirCompleto')}</Link>
          </p>
          {cuerpo}
        </PanelLateral>
        {dialogos}
      </>
    );
  }

  return (
    <>
      <p className="informes__migas">
        <Link to="/hallazgos">{t('hallazgos.detalle.volver')}</Link>
      </p>
      <CabeceraPagina titulo={hallazgo.codigo} subtitulo={hallazgo.titulo} acciones={botones} />
      {cuerpo}
      {dialogos}
    </>
  );
}
