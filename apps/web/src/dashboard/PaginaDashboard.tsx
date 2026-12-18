import {
  ORIGENES_INFORME,
  type ClaveIndicadorTablero,
  type IndicadorTablero,
  type RespuestaTablero,
  type RespuestaVistaHallazgos,
  type Semaforo,
} from '@sigaud/shared';
import {
  CabeceraPagina,
  CampoSeleccion,
  Esqueleto,
  EstadoVacio,
  Pestanas,
  Tarjeta,
} from '@sigaud/ui';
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
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { useTablero, useVistaHallazgos } from './api';
import type { TonoDeGrafico } from './graficos-modernos';
import {
  AMBAR,
  AZUL,
  BarrasAreaRiesgo,
  BarrasChart,
  BarrasCumplimiento,
  DonaConLeyenda,
  GRIS,
  LineaMensual,
  MiniArea,
  ROJO,
  VERDE,
} from './graficos-chart';

/** Mini gráfica de una cifra: su serie mensual y el tono con que se dibuja. */
interface SerieDeIndicador {
  valores: readonly number[];
  tono: TonoDeGrafico;
}

const formatoMes = new Intl.DateTimeFormat('es-EC', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

/** `AAAA-MM` como «mar. 27», para el eje de los gráficos de tendencia. */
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

/** Las pestañas del dashboard. «Resumen» es la pantalla principal y no necesita desplazarse. */
type Vista = 'resumen' | 'hallazgos' | 'plazos' | 'paar' | 'decisiones' | 'informes';
const VISTAS: readonly Vista[] = [
  'resumen',
  'hallazgos',
  'plazos',
  'paar',
  'decisiones',
  'informes',
];

/** Los cuatro indicadores que abren el resumen. */
const CLAVES_DEL_RESUMEN: readonly ClaveIndicadorTablero[] = [
  'abiertos',
  'vencidos',
  'cumplimiento_fechas',
  'paar_a_la_fecha',
];
/** Los indicadores de decisiones y riesgos, en su pestaña. */
const CLAVES_DE_DECISIONES: readonly ClaveIndicadorTablero[] = [
  'decisiones_estancadas',
  'riesgos_por_conocer',
];

/**
 * Las etapas de los hallazgos que siguen abiertos, de quien tiene la pelota a quien la tiene la cooperativa. Cada
 * estado del hallazgo cae en una sola etapa.
 */
const ETAPAS_ABIERTAS = [
  {
    clave: 'porResponder',
    estados: ['esperando_respuesta'],
    color: ROJO,
  },
  {
    clave: 'enRevision',
    estados: [
      'plan_por_aprobar_auditor',
      'plan_por_aprobar_jefatura',
      'plan_devuelto',
      'discrepancia',
      'riesgo_por_aprobar_gerencia',
    ],
    color: AMBAR,
  },
  {
    clave: 'enEjecucion',
    estados: ['en_curso', 'evidencia_por_validar_auditor', 'evidencia_por_aprobar_jefatura'],
    color: AZUL,
  },
] as const;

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
 * Un indicador clave en una sola pieza: cuánto vale, si cumple la meta y cómo cambió. El estado nunca va solo en
 * color: lleva un ícono y un texto.
 */
function IndicadorCompacto({
  indicador,
  serie,
}: {
  indicador: IndicadorTablero;
  serie: SerieDeIndicador | undefined;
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
    <div className={`dashboard__indicador panel-indicador${claseDeEstado}`} role="listitem">
      <p className="dashboard__indicador-etiqueta">
        {t(`dashboard.indicador.${indicador.clave}.nombre`)}
      </p>
      <p className="dashboard__indicador-valor">{valor}</p>
      {serie ? (
        <div className="dashboard__indicador-visual panel-indicador__mini">
          <MiniArea
            valores={serie.valores}
            color={serie.tono === 'rojo' ? ROJO : AZUL}
            etiqueta={t(`dashboard.indicador.${indicador.clave}.nombre`)}
          />
        </div>
      ) : null}
      {semaforo ? (
        <p className={`indicador__estado indicador__estado--${semaforo}`}>
          {/* eslint-disable-next-line security/detect-object-injection -- el estado es una unión de tres textos del propio código */}
          {ICONO_DE_SEMAFORO[semaforo]} {t(`dashboard.semaforo.${semaforo}`)}
          {indicador.meta !== null && indicador.operador !== null
            ? ` · ${t('dashboard.meta', {
                operador: SIMBOLO_DE_OPERADOR[indicador.operador],
                meta: indicador.meta,
              })}`
            : null}
        </p>
      ) : indicador.atencion ? (
        <p className="indicador__estado indicador__estado--amarillo">
          <AlertTriangle size={16} aria-hidden="true" /> {t('dashboard.requiereAtencion')}
        </p>
      ) : null}
      <Variacion indicador={indicador} />
    </div>
  );
}

function IndicadoresEn({
  tablero,
  claves,
  series = {},
}: {
  tablero: RespuestaTablero;
  claves: readonly ClaveIndicadorTablero[];
  series?: Partial<Record<ClaveIndicadorTablero, SerieDeIndicador>>;
}) {
  return (
    <div className="panel-indicadores" role="list">
      {claves.map((clave) => {
        const indicador = tablero.indicadores.find((fila) => fila.clave === clave);
        // eslint-disable-next-line security/detect-object-injection -- la clave es un literal de ClaveIndicadorTablero
        const serie = series[clave];
        return indicador ? (
          <IndicadorCompacto key={clave} indicador={indicador} serie={serie} />
        ) : null;
      })}
    </div>
  );
}

/** Singular o plural de una unidad, desde los textos de la interfaz: «1 hallazgo», «3 hallazgos». */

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

/** Los hallazgos que requieren acción, en el orden en que conviene atenderlos. */
function ListaCriticos({ tablero }: { tablero: RespuestaTablero }): ReactNode {
  const { criticos } = tablero.accion;
  if (criticos.filas.length === 0) {
    return <p className="dashboard__vacio">{t('dashboard.accion.sinCriticos')}</p>;
  }
  return (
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
  );
}

/** Abiertos por área y riesgo: cada barra se parte en riesgo alto, medio y bajo. Responde «¿dónde está el problema?». */
function AbiertosPorAreaYRiesgo({ vista }: { vista: RespuestaVistaHallazgos | undefined }) {
  if (!vista) return <p className="dashboard__vacio">{t('comun.cargando')}</p>;
  const filas = [...vista.concentracion]
    .filter((fila) => fila.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
    .map((fila) => ({ area: fila.nombre, alto: fila.alto, medio: fila.medio, bajo: fila.bajo }));
  if (filas.length === 0) return <p className="dashboard__vacio">{t('dashboard.vacio.titulo')}</p>;
  return (
    <BarrasAreaRiesgo
      filas={filas}
      etiqueta={t('dashboard.preguntas.abiertosPorArea')}
      etiquetas={{
        alto: t('hallazgos.riesgo.alto'),
        medio: t('hallazgos.riesgo.medio'),
        bajo: t('hallazgos.riesgo.bajo'),
      }}
    />
  );
}

/** Abiertos por etapa: dona con leyenda y el número de hallazgos en cada una. Responde «¿dónde se atascan?». */
function AbiertosPorEtapa({ vista }: { vista: RespuestaVistaHallazgos | undefined }) {
  if (!vista) return <p className="dashboard__vacio">{t('comun.cargando')}</p>;
  const porciones = ETAPAS_ABIERTAS.map((etapa) => ({
    etiqueta: t(`dashboard.etapas.${etapa.clave}`),
    valor: vista.distribucion.porEstado
      .filter((fila) => (etapa.estados as readonly string[]).includes(fila.estado))
      .reduce((suma, fila) => suma + fila.total, 0),
    color: etapa.color,
  })).filter((porcion) => porcion.valor > 0);
  if (porciones.length === 0)
    return <p className="dashboard__vacio">{t('dashboard.vacio.titulo')}</p>;
  return <DonaConLeyenda porciones={porciones} etiqueta={t('dashboard.preguntas.etapas')} />;
}

/** Evolución de abiertos y vencidos, mes a mes. Responde «¿mejoramos o empeoramos?». */
function Evolucion({ tablero }: { tablero: RespuestaTablero }) {
  return (
    <LineaMensual
      meses={tablero.serieAbiertos.map((fila) => nombreDelMes(fila.mes))}
      abiertos={tablero.serieAbiertos.map((fila) => fila.abiertos)}
      vencidos={tablero.serieAbiertos.map((fila) => fila.vencidos)}
      etiquetaAbiertos={t('dashboard.serie.abiertosLinea')}
      etiquetaVencidos={t('dashboard.serie.vencidosLinea')}
      etiqueta={t('dashboard.serie.abiertos')}
    />
  );
}

/** Cumplimiento de compromisos por área frente a la meta. Responde «¿quién cumple?». */
function CumplimientoPorArea({
  vista,
  meta,
}: {
  vista: RespuestaVistaHallazgos | undefined;
  meta: number;
}) {
  if (!vista) return <p className="dashboard__vacio">{t('comun.cargando')}</p>;
  const filas = vista.cumplimiento
    .filter(
      (fila) => fila.clave.startsWith('area:') && fila.porcentaje !== null && fila.exigibles > 0,
    )
    .map((fila) => ({ area: fila.nombre, porcentaje: fila.porcentaje ?? 0 }));
  if (filas.length === 0) return <p className="dashboard__vacio">{t('dashboard.vacio.titulo')}</p>;
  return (
    <BarrasCumplimiento
      filas={filas}
      meta={meta}
      etiquetaMeta={t('dashboard.cumplimiento.meta', { meta: String(meta) })}
      etiqueta={t('dashboard.cumplimiento.porArea')}
    />
  );
}

/** Vista «Resumen»: indicadores con mini gráfica y cuatro gráficos grandes, con desplazamiento vertical (ADR-103 y ADR-104). */
function Resumen({
  tablero,
  vista,
}: {
  tablero: RespuestaTablero;
  vista: RespuestaVistaHallazgos | undefined;
}) {
  const series: Partial<Record<ClaveIndicadorTablero, SerieDeIndicador>> = {
    abiertos: { valores: tablero.serieAbiertos.map((fila) => fila.abiertos), tono: 'marca' },
    vencidos: { valores: tablero.serieAbiertos.map((fila) => fila.vencidos), tono: 'rojo' },
  };
  const meta = tablero.indicadores.find((fila) => fila.clave === 'cumplimiento_fechas')?.meta ?? 80;
  return (
    <div className="panel-resumen">
      <IndicadoresEn tablero={tablero} claves={CLAVES_DEL_RESUMEN} series={series} />
      <div className="panel-fila panel-fila--ancha-izquierda">
        <Tarjeta titulo={t('dashboard.preguntas.evolucion')}>
          <Evolucion tablero={tablero} />
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.preguntas.etapas')}>
          <AbiertosPorEtapa vista={vista} />
        </Tarjeta>
      </div>
      <div className="panel-fila panel-fila--iguales">
        <Tarjeta titulo={t('dashboard.preguntas.abiertosPorArea')}>
          <AbiertosPorAreaYRiesgo vista={vista} />
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.preguntas.cumplimiento')}>
          <CumplimientoPorArea vista={vista} meta={meta} />
        </Tarjeta>
      </div>
    </div>
  );
}

/** Vista «Hallazgos»: en qué estado están, cuánto llevan vencidos, qué áreas los acumulan y qué requiere acción. */
function VistaDeHallazgos({
  tablero,
  vista,
}: {
  tablero: RespuestaTablero;
  vista: RespuestaVistaHallazgos | undefined;
}) {
  const estados = [...(vista?.distribucion.porEstado ?? [])].sort((a, b) => b.total - a.total);
  return (
    <div className="panel-resumen">
      <div className="panel-fila panel-fila--iguales">
        <Tarjeta titulo={t('dashboard.preguntas.estados')}>
          {estados.length === 0 ? (
            <p className="dashboard__vacio">{t('dashboard.vacio.titulo')}</p>
          ) : (
            <BarrasChart
              horizontal
              alto={Math.max(180, estados.length * 36 + 40)}
              etiqueta={t('dashboard.preguntas.estados')}
              etiquetas={estados.map((fila) => t(`hallazgos.estado.${fila.estado}`))}
              series={[
                {
                  nombre: t('dashboard.serie.abiertosLinea'),
                  color: AZUL,
                  valores: estados.map((fila) => fila.total),
                },
              ]}
            />
          )}
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.preguntas.antiguedad')}>
          {tablero.antiguedad.every((fila) => fila.cantidad === 0) ? (
            <p className="dashboard__vacio">{t('dashboard.sinVencidos')}</p>
          ) : (
            <BarrasChart
              alto={200}
              etiqueta={t('dashboard.preguntas.antiguedad')}
              etiquetas={tablero.antiguedad.map((fila) => t(`dashboard.tramo.${fila.tramo}`))}
              series={[
                {
                  nombre: t('dashboard.serie.vencidosLinea'),
                  color: ROJO,
                  valores: tablero.antiguedad.map((fila) => fila.cantidad),
                },
              ]}
            />
          )}
        </Tarjeta>
      </div>
      <div className="panel-fila panel-fila--iguales">
        <Tarjeta titulo={t('dashboard.preguntas.areas')}>
          {tablero.porCargo.length === 0 ? (
            <p className="dashboard__vacio">{t('dashboard.vacio.titulo')}</p>
          ) : (
            <BarrasChart
              horizontal
              apilado
              alto={Math.max(180, tablero.porCargo.length * 38 + 40)}
              etiqueta={t('dashboard.preguntas.areas')}
              etiquetas={tablero.porCargo.map((fila) => fila.nombre)}
              series={[
                {
                  nombre: t('dashboard.serie.abiertosLinea'),
                  color: AZUL,
                  valores: tablero.porCargo.map((fila) => fila.abiertos - fila.vencidos),
                },
                {
                  nombre: t('dashboard.serie.vencidosLinea'),
                  color: ROJO,
                  valores: tablero.porCargo.map((fila) => fila.vencidos),
                },
              ]}
            />
          )}
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.accion.criticos')}>
          <ListaCriticos tablero={tablero} />
        </Tarjeta>
      </div>
    </div>
  );
}

/** «3 casos» o «1 caso»: la cantidad de casos que sostiene cada cifra. */
const casosDe = (n: number): string => (n === 1 ? '1 caso' : `${String(n)} casos`);

/** Vista «Plazos»: cuánto tardan en responder y en cerrar, frente al plazo, y quién reprograma. */
function VistaDePlazos({ vista }: { vista: RespuestaVistaHallazgos | undefined }) {
  if (!vista) return <p className="dashboard__vacio">{t('comun.cargando')}</p>;
  return (
    <div className="panel-resumen">
      <div className="panel-fila panel-fila--iguales">
        <Tarjeta titulo={t('dashboard.preguntas.respuestaPlazo')}>
          <BarrasChart
            alto={200}
            etiqueta={t('dashboard.preguntas.respuestaPlazo')}
            etiquetas={vista.respuesta.map((fila) => `${fila.nombre} · ${casosDe(fila.casos)}`)}
            colores={vista.respuesta.map((fila) =>
              !fila.suficiente ? GRIS : fila.fueraDeMeta ? ROJO : VERDE,
            )}
            series={[
              {
                nombre: t('dashboard.plazo.mediana'),
                color: AZUL,
                valores: vista.respuesta.map((fila) => fila.medianaDias),
              },
            ]}
          />
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.preguntas.cierrePlazo')}>
          <BarrasChart
            alto={200}
            etiqueta={t('dashboard.preguntas.cierrePlazo')}
            etiquetas={vista.cierre.map(
              (fila) => `${t(`hallazgos.riesgo.${fila.riesgo}`)} · ${casosDe(fila.casos)}`,
            )}
            series={[
              {
                nombre: t('dashboard.plazo.mediana'),
                color: AZUL,
                valores: vista.cierre.map((fila) => fila.medianaDias ?? 0),
              },
              {
                nombre: t('dashboard.plazo.maximo'),
                color: GRIS,
                valores: vista.cierre.map((fila) => fila.plazoMaximo),
              },
            ]}
          />
        </Tarjeta>
      </div>
      <Tarjeta titulo={t('dashboard.preguntas.reprogramacion')}>
        <BarrasChart
          horizontal
          alto={Math.max(160, vista.reprogramaciones.length * 36 + 40)}
          etiqueta={t('dashboard.preguntas.reprogramacion')}
          etiquetas={vista.reprogramaciones.map((fila) => fila.nombre)}
          series={[
            {
              nombre: t('dashboard.reprogramacion.emitidos'),
              color: GRIS,
              valores: vista.reprogramaciones.map((fila) => fila.emitidos),
            },
            {
              nombre: t('dashboard.reprogramacion.reprogramados'),
              color: AMBAR,
              valores: vista.reprogramaciones.map((fila) => fila.reprogramados),
            },
          ]}
        />
      </Tarjeta>
    </div>
  );
}

/** Trabajos atrasados agrupados por el mes en que debían terminar. */
function meses(atrasadas: readonly { mes: number }[]): { mes: number; cantidad: number }[] {
  const conteo = new Map<number, number>();
  for (const trabajo of atrasadas) conteo.set(trabajo.mes, (conteo.get(trabajo.mes) ?? 0) + 1);
  return [...conteo.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([mes, cantidad]) => ({ mes, cantidad }));
}

/** Vista «PAAR y cobertura»: si el plan va al día y qué niveles de riesgo tienen trabajo. */
function VistaDePaar({ tablero }: { tablero: RespuestaTablero }) {
  const paar = tablero.paar;
  return (
    <div className="panel-resumen">
      <div className="panel-fila panel-fila--iguales">
        <Tarjeta
          titulo={t('dashboard.preguntas.paar', { anio: paar?.anio ?? tablero.hoy.slice(0, 4) })}
        >
          {paar ? (
            <DonaConLeyenda
              alto={200}
              etiqueta={t('dashboard.preguntas.paar', { anio: paar.anio })}
              porciones={[
                {
                  etiqueta: t('dashboard.paar.hechas'),
                  valor: paar.ejecutadasDeEllas,
                  color: VERDE,
                },
                {
                  etiqueta: t('dashboard.paar.atrasadas'),
                  valor: Math.max(0, paar.planificadasALaFecha - paar.ejecutadasDeEllas),
                  color: ROJO,
                },
                {
                  etiqueta: t('dashboard.paar.porVenir'),
                  valor: Math.max(0, paar.vigentes - paar.planificadasALaFecha),
                  color: AZUL,
                },
              ].filter((porcion) => porcion.valor > 0)}
            />
          ) : (
            <p className="dashboard__vacio">
              {t('dashboard.paar.sinPlan', { anio: tablero.hoy.slice(0, 4) })}
            </p>
          )}
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.paar.atrasadas')}>
          {paar && paar.atrasadas.length > 0 ? (
            <BarrasChart
              alto={200}
              etiqueta={t('dashboard.paar.atrasadas')}
              etiquetas={meses(paar.atrasadas).map((grupo) =>
                t('dashboard.paar.debiaMes', { mes: grupo.mes }),
              )}
              series={[
                {
                  nombre: t('dashboard.paar.atrasadas'),
                  color: ROJO,
                  valores: meses(paar.atrasadas).map((grupo) => grupo.cantidad),
                },
              ]}
            />
          ) : (
            <p className="dashboard__vacio">{t('dashboard.paar.alDia')}</p>
          )}
        </Tarjeta>
      </div>
      {tablero.cobertura ? (
        <Tarjeta titulo={t('dashboard.preguntas.cobertura', { anio: tablero.cobertura.anio })}>
          <BarrasChart
            horizontal
            apilado
            alto={Math.max(180, tablero.cobertura.niveles.length * 44 + 50)}
            etiqueta={t('dashboard.preguntas.cobertura', { anio: tablero.cobertura.anio })}
            etiquetas={tablero.cobertura.niveles.map((nivel) => nivel.nombre)}
            series={[
              {
                nombre: t('dashboard.cobertura.ejecutadas'),
                color: VERDE,
                valores: tablero.cobertura.niveles.map((nivel) => nivel.ejecutadas),
              },
              {
                nombre: t('dashboard.cobertura.programadas'),
                color: AZUL,
                valores: tablero.cobertura.niveles.map((nivel) => nivel.programadas),
              },
              {
                nombre: t('dashboard.cobertura.sinTrabajo'),
                color: ROJO,
                valores: tablero.cobertura.niveles.map((nivel) => nivel.sinTrabajo),
              },
            ]}
          />
        </Tarjeta>
      ) : null}
    </div>
  );
}

/** Vista «Decisiones»: dónde se detiene el seguimiento y cómo están repartidos los riesgos asumidos. */
function VistaDeDecisiones({ tablero }: { tablero: RespuestaTablero }) {
  const { riesgosAsumidos } = tablero;
  const porciones = [
    {
      etiqueta: t('dashboard.riesgosAsumidos.pendientes'),
      valor: riesgosAsumidos.pendientesDeGerencia,
      color: AMBAR,
    },
    {
      etiqueta: t('dashboard.riesgosAsumidos.porConocer'),
      valor: riesgosAsumidos.porConocer,
      color: ROJO,
    },
    {
      etiqueta: t('dashboard.riesgosAsumidos.conocidos'),
      valor: riesgosAsumidos.conocidos,
      color: VERDE,
    },
  ].filter((porcion) => porcion.valor > 0);
  return (
    <div className="panel-resumen">
      <IndicadoresEn tablero={tablero} claves={CLAVES_DE_DECISIONES} />
      <div className="panel-fila panel-fila--iguales">
        <Tarjeta titulo={t('dashboard.preguntas.cuellos')}>
          {tablero.decisiones.porEstado.length === 0 ? (
            <p className="dashboard__vacio">{t('dashboard.cuellos.ninguno')}</p>
          ) : (
            <BarrasChart
              horizontal
              apilado
              alto={Math.max(180, tablero.decisiones.porEstado.length * 40 + 40)}
              etiqueta={t('dashboard.preguntas.cuellos')}
              etiquetas={tablero.decisiones.porEstado.map((fila) =>
                t(`hallazgos.estado.${fila.estado}`),
              )}
              series={[
                {
                  nombre: t('dashboard.decision.estancados'),
                  color: ROJO,
                  valores: tablero.decisiones.porEstado.map((fila) => fila.estancados),
                },
                {
                  nombre: t('dashboard.decision.enPlazo'),
                  color: AZUL,
                  valores: tablero.decisiones.porEstado.map(
                    (fila) => fila.cantidad - fila.estancados,
                  ),
                },
              ]}
            />
          )}
        </Tarjeta>
        <Tarjeta titulo={t('dashboard.preguntas.riesgosAsumidos')}>
          {porciones.length === 0 ? (
            <p className="dashboard__vacio">{t('dashboard.vacio.titulo')}</p>
          ) : (
            <DonaConLeyenda
              alto={200}
              etiqueta={t('dashboard.preguntas.riesgosAsumidos')}
              porciones={porciones}
            />
          )}
        </Tarjeta>
      </div>
    </div>
  );
}

/** Vista «Informes»: cómo avanza cada informe, qué sigue en proceso y cuántos acuses faltan. */
function VistaDeInformes({ tablero }: { tablero: RespuestaTablero }) {
  const { acuses } = tablero;
  return (
    <div className="panel-resumen">
      <Tarjeta titulo={t('dashboard.preguntas.porInforme')}>
        {tablero.porInforme.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.porInforme.ninguno')}</p>
        ) : (
          <BarrasChart
            horizontal
            apilado
            alto={Math.max(180, tablero.porInforme.length * 40 + 50)}
            etiqueta={t('dashboard.preguntas.porInforme')}
            etiquetas={tablero.porInforme.map((fila) => fila.codigo)}
            series={[
              {
                nombre: t('dashboard.porInforme.cerrados'),
                color: VERDE,
                valores: tablero.porInforme.map((fila) => fila.cerrados),
              },
              {
                nombre: t('dashboard.porInforme.enCurso'),
                color: AZUL,
                valores: tablero.porInforme.map((fila) => fila.enCurso),
              },
              {
                nombre: t('dashboard.porInforme.vencidos'),
                color: ROJO,
                valores: tablero.porInforme.map((fila) => fila.vencidos),
              },
            ]}
          />
        )}
      </Tarjeta>
      <div className="panel-fila panel-fila--iguales">
        {tablero.informesEnProceso ? (
          <Tarjeta titulo={t('dashboard.preguntas.informes')}>
            {tablero.informesEnProceso.porEtapa.length === 0 ? (
              <p className="dashboard__vacio">{t('dashboard.informes.ninguno')}</p>
            ) : (
              <BarrasChart
                alto={200}
                etiqueta={t('dashboard.preguntas.informes')}
                etiquetas={tablero.informesEnProceso.porEtapa.map((fila) =>
                  t(`informes.estado.${fila.estado}`),
                )}
                series={[
                  {
                    nombre: t('dashboard.serie.abiertosLinea'),
                    color: AZUL,
                    valores: tablero.informesEnProceso.porEtapa.map((fila) => fila.cantidad),
                  },
                ]}
              />
            )}
          </Tarjeta>
        ) : null}
        <Tarjeta titulo={t('dashboard.preguntas.acuses')}>
          {acuses.total === 0 ? (
            <p className="dashboard__vacio">{t('dashboard.acuses.ninguno')}</p>
          ) : (
            <DonaConLeyenda
              alto={200}
              etiqueta={t('dashboard.preguntas.acuses')}
              porciones={[
                {
                  etiqueta: t('dashboard.acuses.sinAcuse'),
                  valor: acuses.pendientes,
                  color: AMBAR,
                },
                {
                  etiqueta: t('dashboard.acuses.conAcuse'),
                  valor: acuses.total - acuses.pendientes,
                  color: VERDE,
                },
              ].filter((porcion) => porcion.valor > 0)}
            />
          )}
        </Tarjeta>
      </div>
    </div>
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
 * Dashboard gerencial (RF-80, 06 §5). La pantalla «Resumen» responde cuatro preguntas con gráficos y no se desplaza;
 * el resto está en pestañas. Cada gráfico responde una pregunta escrita como su título. Las cifras salen de
 * `GET /tablero` y `GET /tablero/hallazgos` ya calculadas.
 */
export default function PaginaDashboard() {
  const [origen, setOrigen] = useState('');
  const [vista, setVista] = useState<Vista>('resumen');
  const consulta = useTablero(origen);
  const vistaHallazgos = useVistaHallazgos(origen).data;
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
        <Pestanas
          descripcion={t('dashboard.pestanas.descripcion')}
          valor={vista}
          alCambiar={(valor) => {
            setVista(valor as Vista);
          }}
          elementos={VISTAS.map((valor) => ({ valor, etiqueta: t(`dashboard.pestanas.${valor}`) }))}
        />
        <div className="panel-cuerpo" data-vista={vista}>
          {vista === 'resumen' ? <Resumen tablero={tablero} vista={vistaHallazgos} /> : null}
          {vista === 'hallazgos' ? (
            <VistaDeHallazgos tablero={tablero} vista={vistaHallazgos} />
          ) : null}
          {vista === 'plazos' ? <VistaDePlazos vista={vistaHallazgos} /> : null}
          {vista === 'paar' ? <VistaDePaar tablero={tablero} /> : null}
          {vista === 'decisiones' ? <VistaDeDecisiones tablero={tablero} /> : null}
          {vista === 'informes' ? (
            <>
              <VistaDeInformes tablero={tablero} />
              <NotaDeSatisfaccion satisfaccion={tablero.satisfaccion} />
            </>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <div className="dashboard-escala">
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
    </div>
  );
}
