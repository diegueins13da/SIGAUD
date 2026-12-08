import {
  ORIGENES_INFORME,
  type ClaveIndicadorTablero,
  type IndicadorTablero,
  type RespuestaTablero,
  type RespuestaVistaHallazgos,
  type Semaforo,
} from '@sigaud/shared';
import { CabeceraPagina, CampoSeleccion, Esqueleto, EstadoVacio, Tarjeta } from '@sigaud/ui';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Minus,
  XCircle,
} from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { useTablero, useVistaHallazgos } from './api';
import { tarjetasDeHallazgos } from './VistaHallazgos';
import { BarrasHorizontales } from './graficos';
import { Anillo, AreaSuave, BarrasApiladas, Sparkline } from './graficos-modernos';

const formatoMes = new Intl.DateTimeFormat('es-EC', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

/** `AAAA-MM` como «mar. 27», para el eje y la tabla del gráfico de evolución. */
const nombreDelMes = (mes: string): string => formatoMes.format(new Date(`${mes}-01T00:00:00Z`));

const SIMBOLO_DE_OPERADOR = { '>=': '≥', '<=': '≤' } as const;

const ICONO_DE_SEMAFORO: Record<'verde' | 'amarillo' | 'rojo', ReactNode> = {
  verde: <CheckCircle2 size={16} aria-hidden="true" />,
  amarillo: <AlertTriangle size={16} aria-hidden="true" />,
  rojo: <XCircle size={16} aria-hidden="true" />,
};

/** Indicadores en los que una cifra menor es la mejora (menos hallazgos vencidos o abiertos es mejor). */
const MEJOR_SI_BAJA: ReadonlySet<ClaveIndicadorTablero> = new Set([
  'abiertos',
  'vencidos',
  'decisiones_estancadas',
  'riesgos_por_conocer',
]);

function estadoDelSemaforo(semaforo: Semaforo): 'verde' | 'amarillo' | 'rojo' | null {
  return semaforo === 'verde' || semaforo === 'amarillo' || semaforo === 'rojo' ? semaforo : null;
}

/** `AAAA-MM-DD` como `dd/mm/aaaa`. */
const fechaCorta = (texto: string | null): string =>
  texto === null ? '' : texto.split('-').reverse().join('/');

function Variacion({ indicador }: { indicador: IndicadorTablero }) {
  if (indicador.variacion === null) return null;
  const fecha = fechaCorta(indicador.anteriorEl);
  if (indicador.variacion === 0) {
    return (
      <p className="indicador__variacion">
        <Minus size={14} aria-hidden="true" /> {t('dashboard.variacion.igual', { fecha })}
      </p>
    );
  }
  const sube = indicador.variacion > 0;
  const favorable = MEJOR_SI_BAJA.has(indicador.clave) ? !sube : sube;
  const puntos = indicador.unidad === 'porcentaje' ? 'Puntos' : '';
  return (
    <p
      className={`indicador__variacion indicador__variacion--${favorable ? 'favorable' : 'desfavorable'}`}
    >
      {sube ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />}{' '}
      {t(`dashboard.variacion.${sube ? 'sube' : 'baja'}${puntos}`, {
        cantidad: Math.abs(indicador.variacion).toLocaleString('es-EC'),
        fecha,
      })}
    </p>
  );
}

/**
 * Un indicador clave: qué mide (su pregunta), cuánto vale, cuál es la meta de la cooperativa y si la cumple, de
 * dónde sale la cifra y cómo cambió. El estado nunca va solo en color: lleva un ícono y un texto.
 */
function TarjetaIndicador({
  indicador,
  umbralDias,
  serie,
}: {
  indicador: IndicadorTablero;
  umbralDias: number;
  /** Los últimos meses de la cifra, si se conocen: dibuja su forma junto al valor. */
  serie?: readonly number[];
}) {
  const valor =
    indicador.valor === null
      ? '—'
      : indicador.unidad === 'porcentaje'
        ? `${String(indicador.valor)} %`
        : String(indicador.valor);
  const semaforo = estadoDelSemaforo(indicador.semaforo);
  const claseDeEstado = semaforo
    ? ` dashboard__indicador--${semaforo}`
    : indicador.atencion
      ? ' dashboard__indicador--atencion'
      : '';
  return (
    <div className={`dashboard__indicador${claseDeEstado}`} role="listitem">
      <p className="dashboard__indicador-etiqueta">
        {t(`dashboard.indicador.${indicador.clave}.nombre`)}
      </p>
      <div className="dashboard__indicador-fila">
        <p className="dashboard__indicador-valor">{valor}</p>
        <div className="dashboard__indicador-visual">
          {indicador.unidad === 'porcentaje' && indicador.valor !== null ? (
            <Anillo
              valor={indicador.valor}
              meta={indicador.meta}
              tono={semaforo ?? 'marca'}
              texto=""
              etiqueta={t('dashboard.anillo', { valor: indicador.valor })}
            />
          ) : serie && serie.length > 1 ? (
            <Sparkline
              valores={serie}
              tono={indicador.atencion ? 'amarillo' : 'marca'}
              etiqueta={t('dashboard.serie.abiertos')}
            />
          ) : null}
        </div>
      </div>
      <p className="dashboard__indicador-pregunta">
        {t(`dashboard.indicador.${indicador.clave}.pregunta`, { dias: umbralDias })}
      </p>
      {semaforo ? (
        <p className={`indicador__estado indicador__estado--${semaforo}`}>
          {/* eslint-disable-next-line security/detect-object-injection -- el estado es una unión de tres textos del propio código */}
          {ICONO_DE_SEMAFORO[semaforo]} {t(`dashboard.semaforo.${semaforo}`)}
        </p>
      ) : indicador.atencion ? (
        <p className="indicador__estado indicador__estado--amarillo">
          <AlertTriangle size={16} aria-hidden="true" /> {t('dashboard.requiereAtencion')}
        </p>
      ) : null}
      {indicador.meta !== null && indicador.operador !== null ? (
        <p className="dashboard__indicador-detalle">
          {t('dashboard.meta', {
            operador: SIMBOLO_DE_OPERADOR[indicador.operador],
            meta: indicador.meta,
          })}
        </p>
      ) : null}
      {indicador.base ? (
        <p className="dashboard__indicador-detalle">
          {t('dashboard.base', { parte: indicador.base.parte, total: indicador.base.total })}
        </p>
      ) : indicador.valor === null ? (
        <p className="dashboard__indicador-detalle">{t('dashboard.sinBase')}</p>
      ) : null}
      <Variacion indicador={indicador} />
    </div>
  );
}

function AvancePaar({ paar }: { paar: NonNullable<RespuestaTablero['paar']> }) {
  const { planificadasALaFecha: debidas, ejecutadasDeEllas: hechas } = paar;
  return (
    <>
      <p className="paar-avance__texto">
        {t('dashboard.paar.resumen', { hechas, debidas, vigentes: paar.vigentes })}
      </p>
      {paar.atrasadas.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.paar.alDia')}</p>
      ) : (
        <>
          <p className="paar-avance__subtitulo">{t('dashboard.paar.atrasadas')}</p>
          <ul className="paar-avance__lista">
            {paar.atrasadas.map((trabajo) => (
              <li key={trabajo.codigo}>
                <strong className="sg-codigo">{trabajo.codigo}</strong> · {trabajo.nombre}
                <span className="paar-avance__mes">
                  {' '}
                  {t('dashboard.paar.debiaMes', { mes: trabajo.mes })}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Singular o plural de una unidad, desde los textos de la interfaz: «1 hallazgo», «3 hallazgos». */
const cantidadDe = (n: number, unidad: 'hallazgo' | 'informe' | 'caso'): string =>
  t(n === 1 ? `dashboard.unidad.${unidad}.uno` : `dashboard.unidad.${unidad}.otros`, { n });

const formatoDia = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const diaCorto = (texto: string): string => formatoDia.format(new Date(`${texto}T00:00:00Z`));

function textoDelMotivo(fila: RespuestaTablero['accion']['criticos']['filas'][number]): string {
  if (fila.motivo === 'vencido') {
    return fila.diasVencido === 1
      ? t('dashboard.accion.vencidoUno')
      : t('dashboard.accion.vencido', { dias: fila.diasVencido });
  }
  return fila.motivo === 'riesgo_alto_por_vencer'
    ? t('dashboard.accion.altoPorVencer')
    : t('dashboard.accion.altoSinPlan');
}

const tonoDelRiesgo = (riesgo: 'alto' | 'medio' | 'bajo'): 'rojo' | 'amarillo' | 'verde' =>
  riesgo === 'alto' ? 'rojo' : riesgo === 'medio' ? 'amarillo' : 'verde';

/** Fila de una lista de hallazgos: el riesgo con texto, el código que lleva a su ficha y la razón de estar ahí. */
function FilaDeHallazgo({
  id,
  codigo,
  titulo,
  area,
  riesgo,
  detalle,
}: {
  id: string;
  codigo: string;
  titulo: string;
  area: string;
  riesgo: 'alto' | 'medio' | 'bajo';
  detalle: string;
}) {
  return (
    <li className="lista-accion__fila">
      <span className={`lista-accion__riesgo lista-accion__riesgo--${tonoDelRiesgo(riesgo)}`}>
        {t(`hallazgos.riesgo.${riesgo}`)}
      </span>
      <span className="lista-accion__texto">
        <Link className="sg-codigo sg-codigo--enlace" to={`/hallazgos/${id}`}>
          {codigo}
        </Link>{' '}
        {titulo}
        <span className="lista-accion__area">{area}</span>
      </span>
      <span className="lista-accion__detalle">{detalle}</span>
    </li>
  );
}

function Graficos({
  tablero,
  vista,
}: {
  tablero: RespuestaTablero;
  vista: RespuestaVistaHallazgos | undefined;
}) {
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  const sinVencidos = tablero.indicadores.find((fila) => fila.clave === 'vencidos')?.valor === 0;
  const delaVista = vista ? tarjetasDeHallazgos(vista) : undefined;
  const { criticos, proximos } = tablero.accion;

  // ───── Requiere acción: lo que conviene atender hoy ─────
  const tarjetaCriticos = (
    <Tarjeta
      key="criticos"
      titulo={t('dashboard.accion.criticos')}
      className="dashboard__tarjeta--ancha"
    >
      <p className="dashboard__ayuda">{t('dashboard.accion.criticosAyuda')}</p>
      {criticos.filas.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.accion.sinCriticos')}</p>
      ) : (
        <>
          <ul className="lista-accion">
            {criticos.filas.map((fila) => (
              <FilaDeHallazgo key={fila.id} {...fila} detalle={textoDelMotivo(fila)} />
            ))}
          </ul>
          {criticos.total > criticos.filas.length ? (
            <p className="dashboard__ayuda">
              {t('dashboard.accion.masCriticos', { n: criticos.total - criticos.filas.length })}
            </p>
          ) : null}
        </>
      )}
    </Tarjeta>
  );
  const tarjetaProximos = (
    <Tarjeta key="proximos" titulo={t('dashboard.accion.proximos', { dias: proximos.ventanaDias })}>
      {proximos.filas.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.accion.sinProximos')}</p>
      ) : (
        <>
          <ul className="lista-accion">
            {proximos.filas.map((fila) => (
              <FilaDeHallazgo
                key={fila.id}
                {...fila}
                detalle={
                  fila.diasRestantes === 0
                    ? t('dashboard.accion.venceHoy')
                    : fila.diasRestantes === 1
                      ? t('dashboard.accion.venceEnUno', { fecha: diaCorto(fila.fechaCompromiso) })
                      : t('dashboard.accion.venceEn', {
                          dias: fila.diasRestantes,
                          fecha: diaCorto(fila.fechaCompromiso),
                        })
                }
              />
            ))}
          </ul>
          {proximos.total > proximos.filas.length ? (
            <p className="dashboard__ayuda">
              {t('dashboard.accion.masCriticos', { n: proximos.total - proximos.filas.length })}
            </p>
          ) : null}
        </>
      )}
    </Tarjeta>
  );

  // ───── Cartera: hacia dónde va y dónde está ─────
  const evolucion = (
    <Tarjeta
      key="evolucion"
      titulo={t('dashboard.preguntas.evolucion')}
      className="dashboard__tarjeta--ancha"
    >
      <AreaSuave
        categorias={tablero.serieAbiertos.map((fila) => fila.mes)}
        valores={tablero.serieAbiertos.map((fila) => fila.abiertos)}
        etiquetaDeCategoria={nombreDelMes}
        etiquetaDeSerie={t('dashboard.serie.abiertos')}
      />
    </Tarjeta>
  );
  const avance = (
    <Tarjeta key="avance" titulo={t('dashboard.preguntas.porInforme')}>
      <p className="dashboard__ayuda">{t('dashboard.porInforme.ayuda')}</p>
      {tablero.porInforme.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.porInforme.ninguno')}</p>
      ) : (
        <BarrasApiladas
          filas={tablero.porInforme.map((fila) => ({
            clave: fila.id,
            etiqueta: fila.codigo,
            enlace: `/informes/${fila.id}`,
            texto: t('dashboard.porInforme.texto', { cerrados: fila.cerrados, total: fila.total }),
            segmentos: [
              {
                clave: 'cerrados',
                valor: fila.cerrados,
                tono: 'verde',
                nombre: t('dashboard.porInforme.cerrados'),
              },
              {
                clave: 'curso',
                valor: fila.enCurso,
                tono: 'neutro',
                nombre: t('dashboard.porInforme.enCurso'),
              },
              {
                clave: 'vencidos',
                valor: fila.vencidos,
                tono: 'rojo',
                nombre: t('dashboard.porInforme.vencidos'),
              },
            ],
          }))}
        />
      )}
    </Tarjeta>
  );
  const cobertura = tablero.cobertura ? (
    <Tarjeta
      key="cobertura"
      titulo={t('dashboard.preguntas.cobertura', { anio: tablero.cobertura.anio })}
    >
      <p className="dashboard__ayuda">{t('dashboard.cobertura.ayuda')}</p>
      <BarrasApiladas
        filas={tablero.cobertura.niveles.map((nivel) => ({
          clave: nivel.nombre,
          etiqueta: nivel.nombre,
          texto: t('dashboard.cobertura.texto', {
            ejecutadas: nivel.ejecutadas,
            total: nivel.unidades,
          }),
          segmentos: [
            {
              clave: 'ejecutadas',
              valor: nivel.ejecutadas,
              tono: 'verde',
              nombre: t('dashboard.cobertura.ejecutadas'),
            },
            {
              clave: 'programadas',
              valor: nivel.programadas,
              tono: 'neutro',
              nombre: t('dashboard.cobertura.programadas'),
            },
            {
              clave: 'sinTrabajo',
              valor: nivel.sinTrabajo,
              tono: 'rojo',
              nombre: t('dashboard.cobertura.sinTrabajo'),
            },
          ],
        }))}
      />
    </Tarjeta>
  ) : null;
  const paar = (
    <Tarjeta
      key="paar"
      titulo={t('dashboard.preguntas.paar', {
        anio: tablero.paar?.anio ?? tablero.hoy.slice(0, 4),
      })}
    >
      {tablero.paar ? (
        <AvancePaar paar={tablero.paar} />
      ) : (
        <p className="dashboard__vacio">
          {t('dashboard.paar.sinPlan', { anio: tablero.hoy.slice(0, 4) })}
        </p>
      )}
    </Tarjeta>
  );

  // ───── Más detalle: solo habla cuando hay algo que decir ─────
  const areas = (
    <Tarjeta key="areas" titulo={t('dashboard.preguntas.areas')}>
      {sinVencidos ? (
        <p className="dashboard__vacio">{t('dashboard.sinVencidos')}</p>
      ) : (
        <BarrasHorizontales
          barras={tablero.porCargo
            .filter((fila) => fila.vencidos > 0)
            .map((fila) => ({
              clave: fila.cargoId,
              etiqueta: fila.nombre,
              valor: fila.vencidos,
              color: 'var(--estado-vencido-punto)',
            }))}
          textoDestacado={(barra) => {
            const fila = tablero.porCargo.find((c) => c.cargoId === barra.clave);
            return t('dashboard.deLosCuales', { abiertos: fila?.abiertos ?? 0 });
          }}
        />
      )}
    </Tarjeta>
  );
  const antiguedad = (
    <Tarjeta key="antiguedad" titulo={t('dashboard.preguntas.antiguedad')}>
      {sinVencidos ? (
        <p className="dashboard__vacio">{t('dashboard.sinVencidos')}</p>
      ) : (
        <BarrasHorizontales
          barras={tablero.antiguedad.map((fila) => ({
            clave: fila.tramo,
            etiqueta: t(`dashboard.tramo.${fila.tramo}`),
            valor: fila.cantidad,
            color: 'var(--estado-vencido-punto)',
          }))}
        />
      )}
    </Tarjeta>
  );
  const cuellos = (
    <Tarjeta key="cuellos" titulo={t('dashboard.preguntas.cuellos')}>
      <p className="dashboard__ayuda">
        {t('dashboard.cuellos.ayuda', { dias: tablero.decisiones.umbralDias })}
      </p>
      {tablero.decisiones.porEstado.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.cuellos.ninguno')}</p>
      ) : (
        <ul className="lista-simple">
          {tablero.decisiones.porEstado.map((fila) => (
            <li
              key={fila.estado}
              className={fila.estancados > 0 ? 'lista-simple__alerta' : undefined}
            >
              <span>{t(`hallazgos.estado.${fila.estado}`)}</span>
              <span>
                {t('dashboard.cuellos.detalle', {
                  cantidad: cantidadDe(fila.cantidad, 'hallazgo'),
                  estancados: fila.estancados,
                  dias: fila.masAntiguoDias,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
  const informes = tablero.informesEnProceso ? (
    <Tarjeta key="informes" titulo={t('dashboard.preguntas.informes')}>
      <p className="dashboard__ayuda">{t('dashboard.informes.ayuda')}</p>
      {tablero.informesEnProceso.porEtapa.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.informes.ninguno')}</p>
      ) : (
        <ul className="lista-simple">
          {tablero.informesEnProceso.porEtapa.map((fila) => (
            <li key={fila.estado}>
              <span>{t(`informes.estado.${fila.estado}`)}</span>
              <span>
                {t('dashboard.informes.detalle', {
                  cantidad: cantidadDe(fila.cantidad, 'informe'),
                  dias: fila.masAntiguoDias,
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  ) : null;
  const acuses = (
    <Tarjeta key="acuses" titulo={t('dashboard.preguntas.acuses')}>
      <p className="dashboard__ayuda">{t('dashboard.acuses.ayuda')}</p>
      {tablero.acuses.total === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.acuses.ninguno')}</p>
      ) : tablero.acuses.pendientes === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.acuses.todos')}</p>
      ) : (
        <p>
          <strong>
            {t('dashboard.acuses.pendientes', {
              pendientes: tablero.acuses.pendientes,
              total: tablero.acuses.total,
            })}
          </strong>
          <br />
          <span className="dashboard__ayuda">
            {t('dashboard.acuses.masAntiguo', { dias: tablero.acuses.masAntiguoDias })}
          </span>
        </p>
      )}
    </Tarjeta>
  );
  const riesgos = (
    <Tarjeta key="riesgos" titulo={t('dashboard.preguntas.riesgosAsumidos')}>
      <ul className="lista-simple">
        <li>
          <span>{t('dashboard.riesgosAsumidos.pendientes')}</span>
          <strong>{tablero.riesgosAsumidos.pendientesDeGerencia}</strong>
        </li>
        <li>
          <span>{t('dashboard.riesgosAsumidos.porConocer')}</span>
          <strong>{tablero.riesgosAsumidos.porConocer}</strong>
        </li>
        <li>
          <span>{t('dashboard.riesgosAsumidos.conocidos')}</span>
          <strong>{tablero.riesgosAsumidos.conocidos}</strong>
        </li>
      </ul>
    </Tarjeta>
  );

  const secciones: { id: string; titulo: string; tarjetas: ReactNode[] }[] = [
    {
      id: 'accion',
      titulo: t('dashboard.secciones.accion'),
      tarjetas: [tarjetaCriticos, tarjetaProximos],
    },
    {
      id: 'cartera',
      titulo: t('dashboard.secciones.cartera'),
      tarjetas: [evolucion, delaVista?.concentracion, avance],
    },
    { id: 'plan', titulo: t('dashboard.secciones.plan'), tarjetas: [paar, cobertura] },
  ];
  const detalle: ReactNode[] = [
    delaVista?.conclusiones,
    areas,
    antiguedad,
    delaVista?.respuesta,
    delaVista?.cierre,
    delaVista?.cumplimiento,
    delaVista?.reprogramaciones,
    cuellos,
    informes,
    acuses,
    riesgos,
  ];
  const contenidoDe = (tarjetas: readonly ReactNode[], prefijo: string): ReactNode[] =>
    tarjetas.map((tarjeta, indice) =>
      tarjeta ? (
        <div
          key={`${prefijo}-${String(indice)}`}
          className="dashboard__aparece"
          style={{ '--i': indice } as CSSProperties}
        >
          {tarjeta}
        </div>
      ) : null,
    );
  return (
    <>
      <nav className="dashboard__nav" aria-label={t('dashboard.secciones.descripcion')}>
        {[...secciones, { id: 'detalle', titulo: t('dashboard.secciones.detalle') }].map(
          (seccion) => (
            <button
              key={seccion.id}
              type="button"
              className="dashboard__nav-enlace"
              onClick={() => {
                if (seccion.id === 'detalle') setDetalleAbierto(true);
                document
                  .getElementById(`dashboard-${seccion.id}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              {seccion.titulo}
            </button>
          ),
        )}
      </nav>
      {secciones.map((seccion) => (
        <section
          key={seccion.id}
          id={`dashboard-${seccion.id}`}
          className="dashboard__seccion"
          aria-label={seccion.titulo}
        >
          <p className="dashboard__seccion-titulo" aria-hidden="true">
            {seccion.titulo}
          </p>
          <div className="dashboard__graficos">{contenidoDe(seccion.tarjetas, seccion.id)}</div>
        </section>
      ))}
      <section
        id="dashboard-detalle"
        className="dashboard__seccion"
        aria-label={t('dashboard.secciones.detalle')}
      >
        <button
          type="button"
          className="dashboard__detalle-boton"
          aria-expanded={detalleAbierto}
          onClick={() => {
            setDetalleAbierto(!detalleAbierto);
          }}
        >
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={
              detalleAbierto
                ? 'dashboard__detalle-icono dashboard__detalle-icono--abierto'
                : 'dashboard__detalle-icono'
            }
          />
          {t('dashboard.secciones.detalle')}
          <span className="dashboard__detalle-ayuda">{t('dashboard.secciones.detalleAyuda')}</span>
        </button>
        {detalleAbierto ? (
          <div className="dashboard__graficos">{contenidoDe(detalle, 'detalle')}</div>
        ) : null}
      </section>
    </>
  );
}

/**
 * Una frase de estado general, escrita con las cifras de la propia pantalla: cuántos indicadores con meta la cumplen y
 * cuánto hay vencido. No interpreta nada que el tablero no calcule.
 */
function Panorama({ tablero }: { tablero: RespuestaTablero }) {
  const conMeta = tablero.indicadores.filter(
    (fila) => fila.semaforo === 'verde' || fila.semaforo === 'amarillo' || fila.semaforo === 'rojo',
  );
  const cumplen = conMeta.filter((fila) => fila.semaforo === 'verde').length;
  const vencidos = tablero.distribucion.vencidos;
  const total =
    tablero.distribucion.enPlazo +
    tablero.distribucion.porVencer +
    tablero.distribucion.vencidos +
    tablero.distribucion.sinPlan;
  return (
    <div className="dashboard__panorama">
      <p className="dashboard__panorama-titulo">{t('dashboard.panorama.titulo')}</p>
      <p className="dashboard__panorama-texto">
        {conMeta.length === 0
          ? t('dashboard.panorama.sinMetas', { vencidos, total })
          : t('dashboard.panorama.resumen', {
              cumplen,
              total: conMeta.length,
              vencidos,
              abiertos: total,
            })}
      </p>
    </div>
  );
}

function NotaDeSatisfaccion({ satisfaccion }: { satisfaccion: RespuestaTablero['satisfaccion'] }) {
  const { claridad, utilidad, conducta, respuestas, minimoParaPublicar } = satisfaccion;
  if (claridad === null || utilidad === null || conducta === null) {
    return (
      <p className="dashboard__nota">
        {t('dashboard.satisfaccion.pocas', { respuestas, minimo: minimoParaPublicar })}
      </p>
    );
  }
  const general = Math.round(((claridad + utilidad + conducta) / 3) * 10) / 10;
  return (
    <p className="dashboard__nota">
      {t('dashboard.satisfaccion.detalle', {
        general: general.toLocaleString('es-EC'),
        claridad: claridad.toLocaleString('es-EC'),
        utilidad: utilidad.toLocaleString('es-EC'),
        conducta: conducta.toLocaleString('es-EC'),
        respuestas,
      })}
    </p>
  );
}

/**
 * Dashboard gerencial (RF-80, 06 §5). Pocos indicadores y cada uno dice qué mide, cuál es su meta y si va bien o
 * mal; cada gráfico responde una pregunta escrita como su título. Las cifras salen de `GET /tablero` ya calculadas.
 */
export default function PaginaDashboard() {
  const [origen, setOrigen] = useState('');
  const consulta = useTablero(origen);
  const vista = useVistaHallazgos(origen).data;
  const tablero = consulta.data;

  let contenido: ReactNode;
  const sinDatos =
    tablero?.indicadores.find((fila) => fila.clave === 'abiertos')?.valor === 0 &&
    tablero.serieAbiertos.every((punto) => punto.abiertos === 0);
  if (consulta.isError) {
    contenido = (
      <EstadoVacio
        icono={<AlertCircle size={32} />}
        titulo={t('dashboard.error.titulo')}
        descripcion={t('dashboard.error.descripcion')}
      />
    );
  } else if (!tablero) {
    contenido = <Esqueleto forma="tarjetas" cantidad={6} etiqueta={t('comun.cargando')} />;
  } else if (sinDatos) {
    contenido = (
      <EstadoVacio
        icono={<BarChart3 size={32} />}
        titulo={t('dashboard.vacio.titulo')}
        descripcion={t('dashboard.vacio.descripcion')}
      />
    );
  } else {
    contenido = (
      <>
        <Panorama tablero={tablero} />
        <div className="dashboard__indicadores" role="list">
          {tablero.indicadores.map((indicador) => (
            <TarjetaIndicador
              key={indicador.clave}
              indicador={indicador}
              umbralDias={tablero.decisiones.umbralDias}
              {...(indicador.clave === 'abiertos'
                ? { serie: tablero.serieAbiertos.map((fila) => fila.abiertos) }
                : {})}
            />
          ))}
        </div>
        <Graficos tablero={tablero} vista={vista} />
        <NotaDeSatisfaccion satisfaccion={tablero.satisfaccion} />
      </>
    );
  }

  return (
    <>
      <CabeceraPagina
        titulo={t('navegacion.dashboard')}
        subtitulo={
          tablero
            ? t('dashboard.subtitulo', { fecha: tablero.hoy.split('-').reverse().join('/') })
            : t('dashboard.subtituloCargando')
        }
        acciones={
          <CampoSeleccion
            etiqueta={t('dashboard.filtroOrigen')}
            value={origen}
            opciones={[
              { valor: '', etiqueta: t('dashboard.todosLosOrigenes') },
              ...ORIGENES_INFORME.map((valor) => ({
                valor,
                etiqueta: t(`informes.origen.${valor}`),
              })),
            ]}
            onChange={(evento) => {
              setOrigen(evento.target.value);
            }}
          />
        }
      />
      {contenido}
    </>
  );
}
