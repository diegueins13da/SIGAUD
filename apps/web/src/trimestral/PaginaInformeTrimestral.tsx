import type { InstantaneaTrimestral, RespuestaTrimestral } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoTexto,
  DialogoConfirmacion,
  EstadoVacio,
  Esqueleto,
  Modal,
  Pasos,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Download,
  FileSignature,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import {
  useConocerTrimestral,
  useEnviarTrimestral,
  useInformeTrimestral,
  useRecalcularTrimestral,
} from './api';
import { etiquetaDePeriodo } from './periodos';

const porcentaje = (valor: number | null): string =>
  valor === null ? t('trimestral.sinDato') : `${String(Math.round(valor * 1000) / 10)} %`;

const ETAPA = { borrador: 0, enviado: 1, conocido: 2 } as const;

type Instantanea = InstantaneaTrimestral;

/**
 * Un informe trimestral (RF-82, F-11): las cifras congeladas al generarlo, con lo que le toca hacer a cada rol —la
 * Jefatura lo revisa, lo recalcula y lo envía; el órgano aprobador registra el acta en que lo conoció—.
 */
export default function PaginaInformeTrimestral() {
  const { periodo = '' } = useParams();
  const consulta = useInformeTrimestral(periodo);
  useMigas(consulta.data ? [{ texto: etiquetaDePeriodo(periodo) }] : []);
  const volver = (
    <Link className="sg-boton sg-boton--secundario" to="/trimestral">
      <ArrowLeft size={16} aria-hidden="true" /> {t('trimestral.volver')}
    </Link>
  );

  if (consulta.isPending) return <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} />;
  if (consulta.isError) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.estado === 404;
    return (
      <>
        <CabeceraPagina titulo={t('trimestral.titulo')} acciones={volver} />
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={noExiste ? t('trimestral.noExiste') : t('trimestral.error')}
        />
      </>
    );
  }
  return <Informe informe={consulta.data} volver={volver} />;
}

function Informe({ informe, volver }: { informe: RespuestaTrimestral; volver: ReactNode }) {
  const permisos = useSesionActiva().permisos;
  const avisos = useAvisos();
  const recalcular = useRecalcularTrimestral();
  const [dialogo, setDialogo] = useState<'enviar' | 'conocer' | undefined>(undefined);
  const datos = informe.instantanea;
  const puedeEnviar = informe.estado === 'borrador' && permisos.includes('trimestral.enviar');
  const puedeConocer =
    informe.estado === 'enviado' && permisos.includes('trimestral.tomar_conocimiento');

  async function recalcularCifras(): Promise<void> {
    try {
      await recalcular.mutateAsync(informe.periodo);
      avisos.mostrar(t('trimestral.recalculado'));
    } catch (fallo) {
      avisos.mostrar(textoDeFallo(fallo), 'error');
    }
  }

  return (
    <>
      <CabeceraPagina
        titulo={t('trimestral.tituloDe', { periodo: etiquetaDePeriodo(informe.periodo) })}
        subtitulo={t('trimestral.subtituloDe', {
          organo: datos.organoAprobador,
          desde: informe.desde,
          hasta: informe.hasta,
        })}
        acciones={
          <>
            {volver}
            <a
              className="sg-boton sg-boton--secundario"
              href={`/api/v1/trimestral/${informe.periodo}/pdf`}
              download
            >
              <Download size={16} aria-hidden="true" /> {t('trimestral.pdf')}
            </a>
            {puedeEnviar ? (
              <>
                <Boton
                  variante="secundario"
                  icono={<RefreshCw size={16} />}
                  cargando={recalcular.isPending}
                  onClick={() => {
                    void recalcularCifras();
                  }}
                >
                  {t('trimestral.recalcular')}
                </Boton>
                <Boton
                  icono={<Send size={16} />}
                  onClick={() => {
                    setDialogo('enviar');
                  }}
                >
                  {t('trimestral.enviar')}
                </Boton>
              </>
            ) : null}
            {puedeConocer ? (
              <Boton
                icono={<FileSignature size={16} />}
                onClick={() => {
                  setDialogo('conocer');
                }}
              >
                {t('trimestral.conocer')}
              </Boton>
            ) : null}
          </>
        }
      />
      <div className="paar__pasos">
        <Pasos
          descripcion={t('trimestral.pasos.descripcion')}
          actual={ETAPA[informe.estado]}
          pasos={[
            {
              titulo: t('trimestral.pasos.borrador'),
              subtitulo: t('trimestral.pasos.borradorSub'),
            },
            {
              titulo: t('trimestral.pasos.enviado'),
              subtitulo: informe.enviadoPor
                ? t('trimestral.pasos.enviadoPor', { nombre: informe.enviadoPor })
                : t('trimestral.pasos.enviadoSub'),
            },
            {
              titulo: t('trimestral.pasos.conocido'),
              subtitulo: informe.actaOrgano
                ? t('trimestral.pasos.acta', { acta: informe.actaOrgano })
                : t('trimestral.pasos.conocidoSub'),
            },
          ]}
        />
      </div>
      <p className="configuracion__ayuda">
        {t('trimestral.congelado', { fecha: datos.generadoEn.slice(0, 10) })}
      </p>

      <ul className="trimestral__cifras">
        <Cifra
          valor={datos.vencidos.total}
          titulo={t('trimestral.cifras.vencidos')}
          alerta={datos.vencidos.total > 0}
        />
        <Cifra
          valor={datos.vencidos.alOrgano}
          titulo={t('trimestral.cifras.alOrgano')}
          alerta={datos.vencidos.alOrgano > 0}
        />
        <Cifra
          valor={datos.reprogramacionesTercerNivel.length}
          titulo={t('trimestral.cifras.reprogramaciones')}
        />
        <Cifra valor={datos.riesgosAsumidos.length} titulo={t('trimestral.cifras.riesgos')} />
      </ul>

      <div className="trimestral__dos">
        <Tarjeta titulo={t('trimestral.conclusiones')}>
          <Lista items={datos.conclusiones} vacio={t('trimestral.sinConclusiones')} />
        </Tarjeta>
        <Tarjeta titulo={t('trimestral.recomendaciones')}>
          <Lista items={datos.recomendaciones} vacio={t('trimestral.sinRecomendaciones')} />
        </Tarjeta>
      </div>

      <SeccionPlan datos={datos} />
      <SeccionTablero datos={datos} />
      <SeccionHallazgos datos={datos} />

      {dialogo === 'enviar' ? (
        <DialogoEnviar
          periodo={informe.periodo}
          alCerrar={() => {
            setDialogo(undefined);
          }}
        />
      ) : null}
      {dialogo === 'conocer' ? (
        <DialogoConocer
          periodo={informe.periodo}
          alCerrar={() => {
            setDialogo(undefined);
          }}
        />
      ) : null}
    </>
  );
}

function Cifra({
  valor,
  titulo,
  alerta = false,
}: {
  valor: number;
  titulo: string;
  alerta?: boolean;
}) {
  return (
    <li className={alerta ? 'trimestral__cifra trimestral__cifra--alerta' : 'trimestral__cifra'}>
      <strong>{valor}</strong>
      <span>{titulo}</span>
    </li>
  );
}

function Lista({ items, vacio }: { items: readonly string[]; vacio: string }) {
  if (items.length === 0) return <p className="configuracion__ayuda">{vacio}</p>;
  return (
    <ul className="trimestral__frases">
      {items.map((frase) => (
        <li key={frase}>
          <ArrowRight size={14} aria-hidden="true" /> {frase}
        </li>
      ))}
    </ul>
  );
}

function SeccionPlan({ datos }: { datos: Instantanea }) {
  const plan = datos.plan;
  const columnasIndicadores: ColumnaTabla<Instantanea['indicadoresDelPlan'][number]>[] = [
    { clave: 'nombre', titulo: t('trimestral.tabla.indicador'), celda: (fila) => fila.nombre },
    {
      clave: 'meta',
      titulo: t('trimestral.tabla.meta'),
      alineacion: 'derecha',
      celda: (fila) => `${fila.operador === '>=' ? '≥' : '≤'} ${porcentaje(fila.meta)}`,
    },
    {
      clave: 'real',
      titulo: t('trimestral.tabla.real'),
      alineacion: 'derecha',
      celda: (fila) => porcentaje(fila.valor),
    },
    {
      clave: 'estado',
      titulo: t('trimestral.tabla.estado'),
      celda: (fila) =>
        fila.cumple === null ? (
          <Pildora tono="neutro">{t('trimestral.pendiente')}</Pildora>
        ) : fila.cumple ? (
          <Pildora tono="completado">
            <CheckCircle2 size={14} aria-hidden="true" /> {t('trimestral.cumple')}
          </Pildora>
        ) : (
          <Pildora tono="vencido">
            <XCircle size={14} aria-hidden="true" /> {t('trimestral.noCumple')}
          </Pildora>
        ),
    },
  ];
  return (
    <Tarjeta titulo={t('trimestral.plan.titulo')}>
      {plan ? (
        <>
          <p>
            <strong>PAAR {plan.anio}</strong> ·{' '}
            {t(`paar.estado.${plan.estado as 'borrador' | 'aprobado' | 'enviado'}`)}
            {plan.numeroActa ? ` · ${t('trimestral.plan.acta', { acta: plan.numeroActa })}` : ''}
          </p>
          <div
            className="trimestral__avance"
            role="img"
            aria-label={t('trimestral.plan.avanceEtiqueta', {
              ejecutadas: plan.ejecutadas,
              planificadas: plan.planificadas,
            })}
          >
            <span
              style={{
                width: `${String(Math.min(100, Math.round((plan.porcentaje ?? 0) * 100)))}%`,
              }}
            />
          </div>
          <p className="configuracion__ayuda">
            {t('trimestral.plan.avance', {
              ejecutadas: plan.ejecutadas,
              planificadas: plan.planificadas,
              porcentaje: porcentaje(plan.porcentaje),
              meta: porcentaje(plan.meta),
            })}
          </p>
          <p className="configuracion__ayuda">
            {t('trimestral.plan.pendientes', {
              solicitudes: plan.solicitudesPendientes,
              obligatorias: plan.obligatoriasSinTrabajo,
            })}
          </p>
          {plan.cambios.length > 0 ? (
            <Tabla
              descripcion={t('trimestral.plan.cambios')}
              columnas={[
                { clave: 'fecha', titulo: t('trimestral.tabla.fecha'), celda: (c) => c.fecha },
                { clave: 'objeto', titulo: t('trimestral.tabla.sobre'), celda: (c) => c.objeto },
                { clave: 'accion', titulo: t('trimestral.tabla.cambio'), celda: (c) => c.accion },
                {
                  clave: 'motivo',
                  titulo: t('trimestral.tabla.motivo'),
                  celda: (c) => c.motivo ?? '—',
                },
              ]}
              filas={plan.cambios}
              clave={(c) => `${c.fecha}-${c.objeto}-${c.accion}`}
            />
          ) : (
            <p className="configuracion__ayuda">{t('trimestral.plan.sinCambios')}</p>
          )}
          <Tabla
            descripcion={t('trimestral.plan.indicadores')}
            columnas={columnasIndicadores}
            filas={datos.indicadoresDelPlan}
            clave={(fila) => fila.clave}
          />
        </>
      ) : (
        <p>{t('trimestral.plan.sinPlan')}</p>
      )}
    </Tarjeta>
  );
}

function SeccionTablero({ datos }: { datos: Instantanea }) {
  if (datos.tablero.length === 0) return null;
  return (
    <Tarjeta titulo={t('trimestral.tablero.titulo')}>
      <ul className="trimestral__tablero">
        {datos.tablero.map((fila) => {
          const variacion =
            fila.valor !== null && fila.anterior !== null ? fila.valor - fila.anterior : null;
          const Icono =
            variacion === null || variacion === 0
              ? ArrowRight
              : variacion > 0
                ? ArrowUp
                : ArrowDown;
          return (
            <li key={fila.clave}>
              <span>{t(`dashboard.indicador.${fila.clave}.nombre`)}</span>
              <strong>
                {fila.valor === null
                  ? t('trimestral.sinDato')
                  : String(Math.round(fila.valor * 10) / 10)}
              </strong>
              <span className="trimestral__variacion">
                <Icono size={14} aria-hidden="true" />
                {fila.anterior === null
                  ? t('trimestral.sinAnterior')
                  : t('trimestral.antes', { valor: Math.round(fila.anterior * 10) / 10 })}
              </span>
            </li>
          );
        })}
      </ul>
    </Tarjeta>
  );
}

/** Las columnas que comparten todas las tablas de hallazgos del informe: código, título con su informe, y área. */
function columnasBase<
  T extends { codigo: string; titulo: string; informe: string; area: string },
>(): ColumnaTabla<T>[] {
  return [
    {
      clave: 'codigo',
      titulo: t('trimestral.tabla.codigo'),
      celda: (fila) => <strong>{fila.codigo}</strong>,
    },
    {
      clave: 'titulo',
      titulo: t('trimestral.tabla.hallazgo'),
      celda: (fila) => (
        <>
          {fila.titulo}
          <span className="sg-cronograma__detalle">{fila.informe}</span>
        </>
      ),
    },
    { clave: 'area', titulo: t('trimestral.tabla.area'), celda: (fila) => fila.area },
  ];
}

type Vencido = Instantanea['vencidos']['filas'][number];
type Reprogramado = Instantanea['reprogramacionesTercerNivel'][number];
type RiesgoAsumido = Instantanea['riesgosAsumidos'][number];
type Descargo = Instantanea['descargosAceptados'][number];

const vacio = (texto: string) => <EstadoVacio icono={<CheckCircle2 size={28} />} titulo={texto} />;

function SeccionHallazgos({ datos }: { datos: Instantanea }) {
  return (
    <>
      <Tarjeta titulo={t('trimestral.vencidos.titulo', { cantidad: datos.vencidos.total })}>
        <Tabla
          descripcion={t('trimestral.vencidos.tabla')}
          columnas={[
            ...columnasBase<Vencido>(),
            {
              clave: 'riesgo',
              titulo: t('trimestral.tabla.riesgo'),
              celda: (f) => t(`hallazgos.riesgo.${f.riesgo}`),
            },
            {
              clave: 'dias',
              titulo: t('trimestral.tabla.dias'),
              alineacion: 'derecha',
              celda: (f) => f.diasVencido,
            },
          ]}
          filas={datos.vencidos.filas}
          clave={(fila) => fila.codigo}
          vacio={vacio(t('trimestral.vencidos.vacio'))}
        />
      </Tarjeta>
      <Tarjeta titulo={t('trimestral.reprogramaciones.titulo')}>
        <Tabla
          descripcion={t('trimestral.reprogramaciones.tabla')}
          columnas={[
            ...columnasBase<Reprogramado>(),
            {
              clave: 'veces',
              titulo: t('trimestral.tabla.veces'),
              alineacion: 'derecha',
              celda: (f) => f.reprogramaciones,
            },
            {
              clave: 'estado',
              titulo: t('trimestral.tabla.estado'),
              celda: (f) => t(`trimestral.reprogramaciones.estado.${f.estado}`),
            },
          ]}
          filas={datos.reprogramacionesTercerNivel}
          clave={(fila) => `${fila.codigo}-${fila.estado}`}
          vacio={vacio(t('trimestral.reprogramaciones.vacio'))}
        />
      </Tarjeta>
      <Tarjeta titulo={t('trimestral.riesgos.titulo')}>
        <Tabla
          descripcion={t('trimestral.riesgos.tabla')}
          columnas={[
            ...columnasBase<RiesgoAsumido>(),
            {
              clave: 'situacion',
              titulo: t('trimestral.tabla.situacion'),
              celda: (f) =>
                f.conocidoEn
                  ? t('trimestral.riesgos.conocido', {
                      fecha: f.conocidoEn,
                      acta: f.actaOrgano ?? '—',
                    })
                  : t(`trimestral.riesgos.estado.${f.estado}`),
            },
          ]}
          filas={datos.riesgosAsumidos}
          clave={(fila) => `${fila.codigo}-${fila.estado}`}
          vacio={vacio(t('trimestral.riesgos.vacio'))}
        />
      </Tarjeta>
      <Tarjeta titulo={t('trimestral.descargos.titulo')}>
        <Tabla
          descripcion={t('trimestral.descargos.tabla')}
          columnas={[
            ...columnasBase<Descargo>(),
            {
              clave: 'cierre',
              titulo: t('trimestral.tabla.cierre'),
              celda: (f) => f.cerradoEl ?? '—',
            },
          ]}
          filas={datos.descargosAceptados}
          clave={(fila) => fila.codigo}
          vacio={vacio(t('trimestral.descargos.vacio'))}
        />
      </Tarjeta>
    </>
  );
}

function DialogoEnviar({ periodo, alCerrar }: { periodo: string; alCerrar: () => void }) {
  const avisos = useAvisos();
  const enviar = useEnviarTrimestral();
  return (
    <DialogoConfirmacion
      abierto
      alCerrar={alCerrar}
      titulo={t('trimestral.enviarTitulo', { periodo: etiquetaDePeriodo(periodo) })}
      descripcion={t('trimestral.enviarDescripcion')}
      textoConfirmar={t('trimestral.enviar')}
      textoCancelar={t('comun.cancelar')}
      cargando={enviar.isPending}
      alConfirmar={() => {
        enviar
          .mutateAsync(periodo)
          .then(() => {
            avisos.mostrar(t('trimestral.enviado'));
            alCerrar();
          })
          .catch((fallo: unknown) => {
            avisos.mostrar(textoDeFallo(fallo), 'error');
            alCerrar();
          });
      }}
    />
  );
}

function DialogoConocer({ periodo, alCerrar }: { periodo: string; alCerrar: () => void }) {
  const avisos = useAvisos();
  const conocer = useConocerTrimestral();
  const [acta, setActa] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function confirmar(): Promise<void> {
    if (acta.trim() === '') {
      setError(t('trimestral.actaRequerida'));
      return;
    }
    setError(undefined);
    try {
      await conocer.mutateAsync({ periodo, acta: acta.trim() });
      avisos.mostrar(t('trimestral.conocidoAviso'));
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
      titulo={t('trimestral.conocerTitulo', { periodo: etiquetaDePeriodo(periodo) })}
      descripcion={t('trimestral.conocerDescripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            icono={<FileSignature size={16} />}
            cargando={conocer.isPending}
            onClick={() => {
              void confirmar();
            }}
          >
            {t('trimestral.conocerConfirmar')}
          </Boton>
        </>
      }
    >
      <CampoTexto
        etiqueta={t('trimestral.acta')}
        ayuda={t('trimestral.actaAyuda')}
        value={acta}
        error={erroresDeCampo.acta}
        onChange={(evento) => {
          setActa(evento.target.value);
        }}
      />
    </Modal>
  );
}
