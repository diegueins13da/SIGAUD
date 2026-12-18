import {
  Chart,
  registerables,
  type ChartConfiguration,
  type ChartTypeRegistry,
  type TooltipItem,
} from 'chart.js';
import { useEffect, useRef } from 'react';

/**
 * Gráficos del dashboard con Chart.js (ADR-104). Reproducen el diseño del prototipo aprobado: áreas suaves,
 * línea punteada para los vencidos, dona con leyenda y barras con línea de meta. Cada gráfico tiene un
 * texto alternativo para lectores de pantalla y una tabla oculta con los mismos datos.
 */
Chart.register(...registerables);

export const AZUL = '#2f7de1';
export const ROJO = '#ea4f4f';
export const VERDE = '#12b886';
export const AMBAR = '#f2a600';
export const GRIS = '#8a97a8';
const CUADRICULA = '#e6ebf1';
const TEXTO = '#5f6b7a';

const TIPOGRAFIA = { family: 'inherit', size: 11 } as const;

/** Lienzo que crea y destruye el gráfico. Se reconstruye cuando cambian los datos. */
function Lienzo<T extends keyof ChartTypeRegistry>({
  configuracion,
  etiqueta,
  alto,
  resumen,
}: {
  configuracion: ChartConfiguration<T>;
  etiqueta: string;
  alto: number;
  resumen: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const clave = JSON.stringify(configuracion.data);
  useEffect(() => {
    const lienzo = ref.current;
    if (!lienzo) return;
    const grafico = new Chart(lienzo, configuracion);
    return () => {
      grafico.destroy();
    };
    // La configuración se identifica por sus datos (clave); el resto es fijo para cada gráfico.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return (
    <div className="grafico-chart" style={{ height: alto }} role="img" aria-label={etiqueta}>
      <canvas ref={ref} aria-hidden="true" />
      <span className="sg-solo-lectores">{resumen}</span>
    </div>
  );
}

/** Mini gráfica de una cifra: área suave sin ejes, con el color del tono del indicador. */
export function MiniArea({
  valores,
  color,
  etiqueta,
}: {
  valores: readonly number[];
  color: string;
  etiqueta: string;
}) {
  if (valores.length < 2) return null;
  return (
    <Lienzo<'line'>
      alto={48}
      etiqueta={etiqueta}
      resumen={valores.join(', ')}
      configuracion={{
        type: 'line',
        data: {
          labels: valores.map((_, indice) => String(indice)),
          datasets: [
            {
              data: [...valores],
              borderColor: color,
              backgroundColor: `${color}26`,
              fill: true,
              tension: 0.4,
              pointRadius: 0,
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: { x: { display: false }, y: { display: false, beginAtZero: true } },
        },
      }}
    />
  );
}

/** Evolución mensual: abiertos en área azul y vencidos en línea roja punteada. */
export function LineaMensual({
  meses,
  abiertos,
  vencidos,
  etiquetaAbiertos,
  etiquetaVencidos,
  etiqueta,
}: {
  meses: readonly string[];
  abiertos: readonly number[];
  vencidos: readonly number[];
  etiquetaAbiertos: string;
  etiquetaVencidos: string;
  etiqueta: string;
}) {
  return (
    <Lienzo<'line'>
      alto={170}
      etiqueta={etiqueta}
      resumen={`${etiquetaAbiertos}: ${abiertos.join(', ')}. ${etiquetaVencidos}: ${vencidos.join(', ')}.`}
      configuracion={{
        type: 'line',
        data: {
          labels: [...meses],
          datasets: [
            {
              label: etiquetaAbiertos,
              data: [...abiertos],
              borderColor: AZUL,
              backgroundColor: `${AZUL}1f`,
              fill: true,
              tension: 0.35,
              pointRadius: 3,
              borderWidth: 2.5,
            },
            {
              label: etiquetaVencidos,
              data: [...vencidos],
              borderColor: ROJO,
              borderDash: [6, 4],
              tension: 0.35,
              pointRadius: 3,
              borderWidth: 2,
              fill: false,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'top',
              align: 'start',
              labels: {
                boxWidth: 10,
                boxHeight: 10,
                usePointStyle: false,
                font: TIPOGRAFIA,
                color: TEXTO,
              },
            },
          },
          scales: {
            x: { grid: { color: CUADRICULA }, ticks: { font: TIPOGRAFIA, color: TEXTO } },
            y: {
              beginAtZero: true,
              grid: { color: CUADRICULA },
              ticks: { precision: 0, font: TIPOGRAFIA, color: TEXTO },
            },
          },
        },
      }}
    />
  );
}

export interface PorcionDeDonaPrototipo {
  etiqueta: string;
  valor: number;
  color: string;
}

/** Dona de etapas con leyenda debajo, cada una con su cifra. */
export function DonaConLeyenda({
  porciones,
  etiqueta,
  alto = 170,
}: {
  porciones: readonly PorcionDeDonaPrototipo[];
  etiqueta: string;
  alto?: number;
}) {
  const total = porciones.reduce((suma, porcion) => suma + porcion.valor, 0);
  return (
    <div className="grafico-dona-chart">
      <Lienzo<'doughnut'>
        alto={alto}
        etiqueta={etiqueta}
        resumen={porciones
          .map((porcion) => `${porcion.etiqueta}: ${String(porcion.valor)}`)
          .join('. ')}
        configuracion={{
          type: 'doughnut',
          data: {
            labels: porciones.map((porcion) => porcion.etiqueta),
            datasets: [
              {
                data: porciones.map((porcion) => porcion.valor),
                backgroundColor: porciones.map((porcion) => porcion.color),
                borderWidth: 0,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '55%',
            plugins: { legend: { display: false } },
          },
        }}
      />
      <ul className="grafico-dona-chart__leyenda">
        {porciones.map((porcion) => (
          <li key={porcion.etiqueta}>
            <span
              className="grafico-dona-chart__marca"
              style={{ background: porcion.color }}
              aria-hidden="true"
            />
            {porcion.etiqueta}: <strong>{porcion.valor}</strong>
            {total > 0 ? (
              <span className="grafico-dona-chart__porcentaje">
                {' '}
                ({Math.round((porcion.valor * 100) / total)} %)
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface FilaDeAreaRiesgo {
  area: string;
  alto: number;
  medio: number;
  bajo: number;
}

/** Abiertos por área, en barras horizontales apiladas por riesgo. */
export function BarrasAreaRiesgo({
  filas,
  etiquetas,
  etiqueta,
}: {
  filas: readonly FilaDeAreaRiesgo[];
  etiquetas: { alto: string; medio: string; bajo: string };
  etiqueta: string;
}) {
  const serie = (nombre: string, color: string, valores: readonly number[]) => ({
    label: nombre,
    data: [...valores],
    backgroundColor: color,
    borderRadius: 3,
    barThickness: 18,
    borderSkipped: false as const,
  });
  return (
    <Lienzo<'bar'>
      alto={Math.max(150, filas.length * 34 + 50)}
      etiqueta={etiqueta}
      resumen={filas
        .map(
          (fila) =>
            `${fila.area}: alto ${String(fila.alto)}, medio ${String(fila.medio)}, bajo ${String(fila.bajo)}`,
        )
        .join('. ')}
      configuracion={{
        type: 'bar',
        data: {
          labels: filas.map((fila) => fila.area),
          datasets: [
            serie(
              etiquetas.alto,
              ROJO,
              filas.map((fila) => fila.alto),
            ),
            serie(
              etiquetas.medio,
              AMBAR,
              filas.map((fila) => fila.medio),
            ),
            serie(
              etiquetas.bajo,
              VERDE,
              filas.map((fila) => fila.bajo),
            ),
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              align: 'start',
              labels: { boxWidth: 10, boxHeight: 10, font: TIPOGRAFIA, color: TEXTO },
            },
          },
          scales: {
            x: {
              stacked: true,
              beginAtZero: true,
              grid: { color: CUADRICULA },
              ticks: { precision: 0, font: TIPOGRAFIA, color: TEXTO },
            },
            y: {
              stacked: true,
              grid: { display: false },
              ticks: { font: TIPOGRAFIA, color: TEXTO },
            },
          },
        },
      }}
    />
  );
}

export interface FilaDeCumplimiento {
  area: string;
  porcentaje: number;
}

/** Cumplimiento de compromisos por área: barras con color según la meta, y una línea punteada en la meta. */
export function BarrasCumplimiento({
  filas,
  meta,
  etiquetaMeta,
  etiqueta,
}: {
  filas: readonly FilaDeCumplimiento[];
  meta: number;
  etiquetaMeta: string;
  etiqueta: string;
}) {
  const colorDe = (porcentaje: number): string =>
    porcentaje >= meta ? VERDE : porcentaje >= meta - 15 ? AMBAR : ROJO;
  return (
    <Lienzo<'bar' | 'line'>
      alto={160}
      etiqueta={etiqueta}
      resumen={filas.map((fila) => `${fila.area}: ${String(fila.porcentaje)} %`).join('. ')}
      configuracion={{
        type: 'bar',
        data: {
          labels: filas.map((fila) => fila.area),
          datasets: [
            {
              label: '%',
              data: filas.map((fila) => fila.porcentaje),
              backgroundColor: filas.map((fila) => colorDe(fila.porcentaje)),
              borderRadius: 4,
              barThickness: 36,
            },
            {
              type: 'line',
              label: etiquetaMeta,
              data: filas.map(() => meta),
              borderColor: GRIS,
              borderDash: [6, 4],
              borderWidth: 1.5,
              pointRadius: 0,
              fill: false,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (item: TooltipItem<'bar' | 'line'>) => `${String(item.parsed.y)} %`,
              },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: TIPOGRAFIA, color: TEXTO } },
            y: {
              min: 0,
              max: 100,
              grid: { color: CUADRICULA },
              ticks: { font: TIPOGRAFIA, color: TEXTO, callback: (valor) => String(valor) },
            },
          },
        },
      }}
    />
  );
}

export interface SerieDeBarras {
  nombre: string;
  color: string;
  valores: readonly number[];
}

/** Barras verticales u horizontales, agrupadas o apiladas. Sirve para cualquier comparación de cantidades. */
export function BarrasChart({
  etiquetas,
  series,
  horizontal = false,
  apilado = false,
  colores,
  alto,
  etiqueta,
}: {
  etiquetas: readonly string[];
  series: readonly SerieDeBarras[];
  horizontal?: boolean;
  apilado?: boolean;
  colores?: readonly string[];
  alto: number;
  etiqueta: string;
}) {
  const ejeCategoria = {
    stacked: apilado,
    grid: { display: false },
    ticks: { font: TIPOGRAFIA, color: TEXTO },
  };
  const ejeValor = {
    stacked: apilado,
    beginAtZero: true,
    grid: { color: CUADRICULA },
    ticks: { precision: 0, font: TIPOGRAFIA, color: TEXTO },
  };
  return (
    <Lienzo<'bar'>
      alto={alto}
      etiqueta={etiqueta}
      resumen={etiquetas
        .map(
          (etiqueta, indice) =>
            `${etiqueta}: ${series.map((serie) => `${serie.nombre} ${String(serie.valores.at(indice) ?? 0)}`).join(', ')}`,
        )
        .join('. ')}
      configuracion={{
        type: 'bar',
        data: {
          labels: [...etiquetas],
          datasets: series.map((serie) => ({
            label: serie.nombre,
            data: [...serie.valores],
            backgroundColor: colores ? [...colores] : serie.color,
            borderRadius: 3,
            barThickness: 18,
            borderSkipped: false as const,
          })),
        },
        options: {
          indexAxis: horizontal ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: series.length > 1,
              position: 'top',
              align: 'start',
              labels: { boxWidth: 10, boxHeight: 10, font: TIPOGRAFIA, color: TEXTO },
            },
          },
          scales: horizontal ? { x: ejeValor, y: ejeCategoria } : { x: ejeCategoria, y: ejeValor },
        },
      }}
    />
  );
}
