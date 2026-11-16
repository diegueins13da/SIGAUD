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
  Minus,
  XCircle,
} from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { t } from '../i18n/textos';
import { useTablero, useVistaHallazgos } from './api';
import { tarjetasDeHallazgos } from './VistaHallazgos';
import { BarrasHorizontales, Dona } from './graficos';
import { Anillo, AreaSuave, Sparkline } from './graficos-modernos';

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
  const porcentaje = debidas === 0 ? 0 : Math.round((hechas / debidas) * 100);
  return (
    <>
      <p className="paar-avance__texto">
        {t('dashboard.paar.resumen', { hechas, debidas, vigentes: paar.vigentes })}
      </p>
      <div className="paar-avance__anillo">
        <Anillo
          valor={porcentaje}
          meta={null}
          tono={porcentaje >= 90 ? 'verde' : porcentaje >= 70 ? 'amarillo' : 'rojo'}
          texto={`${String(porcentaje)} %`}
          etiqueta={t('dashboard.paar.aria', { porcentaje })}
        />
      </div>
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

function Graficos({
  tablero,
  vista,
}: {
  tablero: RespuestaTablero;
  vista: RespuestaVistaHallazgos | undefined;
}) {
  const sinVencidos = tablero.indicadores.find((fila) => fila.clave === 'vencidos')?.valor === 0;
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
  const { distribucion } = tablero;
  const abiertosTotal =
    distribucion.enPlazo + distribucion.porVencer + distribucion.vencidos + distribucion.sinPlan;
  const reparto = (
    <Tarjeta key="reparto" titulo={t('dashboard.preguntas.reparto')}>
      <Dona
        total={String(abiertosTotal + distribucion.cerrados)}
        porciones={[
          {
            clave: 'en_plazo',
            etiqueta: t('hallazgos.alerta.en_plazo'),
            valor: distribucion.enPlazo,
            color: 'var(--estado-en-plazo-punto)',
          },
          {
            clave: 'por_vencer',
            etiqueta: t('hallazgos.alerta.por_vencer'),
            valor: distribucion.porVencer,
            color: 'var(--estado-por-vencer-punto)',
          },
          {
            clave: 'vencido',
            etiqueta: t('hallazgos.alerta.vencido'),
            valor: distribucion.vencidos,
            color: 'var(--estado-vencido-punto)',
          },
          {
            clave: 'sin_plan',
            etiqueta: t('hallazgos.alerta.sin_plan'),
            valor: distribucion.sinPlan,
            color: 'var(--estado-asumido-punto)',
          },
          {
            clave: 'cerrado',
            etiqueta: t('hallazgos.alerta.cerrado'),
            valor: distribucion.cerrados,
            color: 'var(--estado-completado-punto)',
          },
        ]}
      />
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
        <BarrasHorizontales
          barras={tablero.decisiones.porEstado.map((fila) => ({
            clave: fila.estado,
            etiqueta: t(`hallazgos.estado.${fila.estado}`),
            valor: fila.masAntiguoDias,
            color:
              fila.estancados > 0 ? 'var(--estado-vencido-punto)' : 'var(--estado-neutro-punto)',
          }))}
          textoDestacado={(barra) => {
            const fila = tablero.decisiones.porEstado.find((e) => e.estado === barra.clave);
            return t('dashboard.cuellos.detalle', {
              cantidad: fila?.cantidad ?? 0,
              estancados: fila?.estancados ?? 0,
            });
          }}
        />
      )}
    </Tarjeta>
  );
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
        <p className="dashboard__vacio">{t('dashboard.paar.sinPlan')}</p>
      )}
    </Tarjeta>
  );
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
  const riesgos = (
    <Tarjeta key="riesgos" titulo={t('dashboard.preguntas.riesgosAsumidos')}>
      <BarrasHorizontales
        barras={[
          {
            clave: 'pendientes',
            etiqueta: t('dashboard.riesgosAsumidos.pendientes'),
            valor: tablero.riesgosAsumidos.pendientesDeGerencia,
            color: 'var(--estado-asumido-punto)',
          },
          {
            clave: 'porConocer',
            etiqueta: t('dashboard.riesgosAsumidos.porConocer'),
            valor: tablero.riesgosAsumidos.porConocer,
            color: 'var(--estado-por-vencer-punto)',
          },
          {
            clave: 'conocidos',
            etiqueta: t('dashboard.riesgosAsumidos.conocidos'),
            valor: tablero.riesgosAsumidos.conocidos,
            color: 'var(--estado-completado-punto)',
          },
        ]}
      />
    </Tarjeta>
  );
  const informes = tablero.informesEnProceso ? (
    <Tarjeta key="informes" titulo={t('dashboard.preguntas.informes')}>
      <p className="dashboard__ayuda">{t('dashboard.informes.ayuda')}</p>
      {tablero.informesEnProceso.porEtapa.length === 0 ? (
        <p className="dashboard__vacio">{t('dashboard.informes.ninguno')}</p>
      ) : (
        <BarrasHorizontales
          barras={tablero.informesEnProceso.porEtapa.map((fila) => ({
            clave: fila.estado,
            etiqueta: t(`informes.estado.${fila.estado}`),
            valor: fila.masAntiguoDias,
            color:
              fila.masAntiguoDias >= tablero.decisiones.umbralDias * 2
                ? 'var(--estado-vencido-punto)'
                : 'var(--estado-neutro-punto)',
          }))}
          textoDestacado={(barra) =>
            t('dashboard.informes.detalle', {
              cantidad:
                tablero.informesEnProceso?.porEtapa.find((e) => e.estado === barra.clave)
                  ?.cantidad ?? 0,
            })
          }
        />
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
        <>
          <BarrasHorizontales
            barras={[
              {
                clave: 'pendientes',
                etiqueta: t('dashboard.acuses.pendientes', {
                  pendientes: tablero.acuses.pendientes,
                  total: tablero.acuses.total,
                }),
                valor: tablero.acuses.pendientes,
                color: 'var(--estado-por-vencer-punto)',
              },
            ]}
          />
          <p className="dashboard__ayuda">
            {t('dashboard.acuses.masAntiguo', { dias: tablero.acuses.masAntiguoDias })}
          </p>
        </>
      )}
    </Tarjeta>
  );
  const delaVista = vista ? tarjetasDeHallazgos(vista) : undefined;
  // Las tarjetas se cuentan por secciones temáticas, no por rol: cada sección responde una pregunta distinta.
  const secciones: { id: string; titulo: string; tarjetas: ReactNode[] }[] = [
    {
      id: 'cartera',
      titulo: t('dashboard.secciones.cartera'),
      tarjetas: [evolucion, reparto, antiguedad],
    },
    {
      id: 'donde',
      titulo: t('dashboard.secciones.donde'),
      tarjetas: [delaVista?.concentracion, areas, delaVista?.reprogramaciones],
    },
    {
      id: 'tiempos',
      titulo: t('dashboard.secciones.tiempos'),
      tarjetas: [delaVista?.respuesta, delaVista?.cierre, delaVista?.cumplimiento],
    },
    {
      id: 'seguimiento',
      titulo: t('dashboard.secciones.seguimiento'),
      tarjetas: [paar, cuellos, informes, acuses, riesgos],
    },
  ];
  return (
    <>
      <nav className="dashboard__nav" aria-label={t('dashboard.secciones.descripcion')}>
        {secciones.map((seccion) => (
          <button
            key={seccion.id}
            type="button"
            className="dashboard__nav-enlace"
            onClick={() => {
              document
                .getElementById(`dashboard-${seccion.id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            {seccion.titulo}
          </button>
        ))}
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
          <div className="dashboard__graficos">
            {seccion.tarjetas.map((tarjeta, indice) =>
              tarjeta ? (
                <div
                  key={`${seccion.id}-${String(indice)}`}
                  className="dashboard__aparece"
                  style={{ '--i': indice } as CSSProperties}
                >
                  {tarjeta}
                </div>
              ) : null,
            )}
          </div>
        </section>
      ))}
      {delaVista?.conclusiones ? (
        <section className="dashboard__seccion" aria-label={t('dashboard.hallazgos.conclusiones')}>
          <div className="dashboard__graficos">{delaVista.conclusiones}</div>
        </section>
      ) : null}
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
