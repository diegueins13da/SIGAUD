/* eslint-disable security/detect-object-injection -- los índices son posiciones de listas propias del componente */
import { useId, type CSSProperties } from 'react';

/** Una barra con su etiqueta y su valor escrito: el color nunca es el único dato (06 §9). */
export interface BarraDeGrafico {
  readonly clave: string;
  readonly etiqueta: string;
  readonly valor: number;
  readonly color: string;
  /** Parte del valor que se resalta (por ejemplo, lo vencido dentro de lo abierto). */
  readonly destacado?: number;
  readonly colorDestacado?: string;
}

interface PropiedadesBarras {
  readonly barras: readonly BarraDeGrafico[];
  /** Texto que acompaña al valor, por ejemplo «hallazgos». */
  readonly textoDestacado?: (barra: BarraDeGrafico) => string;
}

/** Barras horizontales para comparar cantidades entre categorías (06 §5). */
export function BarrasHorizontales({ barras, textoDestacado }: PropiedadesBarras) {
  const maximo = Math.max(1, ...barras.map((barra) => barra.valor));
  return (
    <ul className="grafico-barras">
      {barras.map((barra) => (
        <li key={barra.clave} className="grafico-barras__fila">
          <span className="grafico-barras__etiqueta">{barra.etiqueta}</span>
          <span className="grafico-barras__pista" aria-hidden="true">
            <span
              className="grafico-barras__barra"
              style={{ width: `${String((barra.valor / maximo) * 100)}%`, background: barra.color }}
            >
              {barra.destacado ? (
                <span
                  className="grafico-barras__destacado"
                  style={{
                    width: `${String((barra.destacado / barra.valor) * 100)}%`,
                    background: barra.colorDestacado ?? barra.color,
                  }}
                />
              ) : null}
            </span>
          </span>
          <span className="grafico-barras__valor">
            <strong>{barra.valor}</strong>
            {textoDestacado ? <span> {textoDestacado(barra)}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

export interface PorcionDeDona {
  readonly clave: string;
  readonly etiqueta: string;
  readonly valor: number;
  readonly color: string;
}

const RADIO = 42;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

/** Dona para repartir un total en 2 a 4 partes; la leyenda siempre está visible (06 §5). */
export function Dona({ porciones, total }: { porciones: readonly PorcionDeDona[]; total: string }) {
  const suma = porciones.reduce((acumulado, porcion) => acumulado + porcion.valor, 0);
  let acumulado = 0;
  return (
    <div className="grafico-dona">
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={porciones.map((p) => `${p.etiqueta}: ${String(p.valor)}`).join(', ')}
      >
        <circle cx="50" cy="50" r={RADIO} fill="none" stroke="var(--line-soft)" strokeWidth="14" />
        {suma > 0
          ? porciones.map((porcion) => {
              const largo = (porcion.valor / suma) * CIRCUNFERENCIA;
              const desfase = -acumulado;
              acumulado += largo;
              return porcion.valor === 0 ? null : (
                <circle
                  key={porcion.clave}
                  className="grafico-dona__tramo"
                  cx="50"
                  cy="50"
                  r={RADIO}
                  fill="none"
                  stroke={porcion.color}
                  strokeWidth="14"
                  strokeDasharray={`${String(largo)} ${String(CIRCUNFERENCIA - largo)}`}
                  strokeDashoffset={desfase}
                  style={
                    {
                      '--circ': String(CIRCUNFERENCIA),
                      '--largo': String(largo),
                      '--resto': String(CIRCUNFERENCIA - largo),
                    } as CSSProperties
                  }
                  transform="rotate(-90 50 50)"
                />
              );
            })
          : null}
        <text
          x="50"
          y="50"
          textAnchor="middle"
          dominantBaseline="central"
          className="grafico-dona__total"
        >
          {total}
        </text>
      </svg>
      <ul className="grafico-leyenda">
        {porciones.map((porcion) => (
          <li key={porcion.clave}>
            <span
              className="grafico-leyenda__muestra"
              style={{ background: porcion.color }}
              aria-hidden="true"
            />
            {porcion.etiqueta}: <strong>{porcion.valor}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface SerieDeLinea {
  readonly clave: string;
  readonly etiqueta: string;
  readonly color: string;
  readonly valores: readonly number[];
}

const ANCHO = 320;
const ALTO = 140;
const MARGEN = { izquierda: 28, derecha: 8, arriba: 8, abajo: 24 };

/** Línea para una tendencia mensual, con leyenda y una tabla equivalente para lectores de pantalla (06 §5). */
export function Lineas({
  categorias,
  series,
  area = false,
}: {
  categorias: readonly string[];
  series: readonly SerieDeLinea[];
  /** Rellena el espacio bajo la primera serie: ayuda a leer una cantidad que sube o baja con el tiempo. */
  area?: boolean;
}) {
  const idTabla = useId();
  const maximo = Math.max(1, ...series.flatMap((serie) => serie.valores));
  const anchoUtil = ANCHO - MARGEN.izquierda - MARGEN.derecha;
  const altoUtil = ALTO - MARGEN.arriba - MARGEN.abajo;
  const x = (indice: number) =>
    MARGEN.izquierda +
    (categorias.length <= 1 ? anchoUtil / 2 : (indice / (categorias.length - 1)) * anchoUtil);
  const y = (valor: number) => MARGEN.arriba + altoUtil - (valor / maximo) * altoUtil;
  return (
    <div className="grafico-lineas">
      <svg viewBox={`0 0 ${String(ANCHO)} ${String(ALTO)}`} aria-hidden="true">
        {[0, maximo].map((marca) => (
          <g key={marca}>
            <line
              x1={MARGEN.izquierda}
              x2={ANCHO - MARGEN.derecha}
              y1={y(marca)}
              y2={y(marca)}
              stroke="var(--line)"
            />
            <text
              x={MARGEN.izquierda - 6}
              y={y(marca)}
              textAnchor="end"
              dominantBaseline="central"
              className="grafico-lineas__eje"
            >
              {marca}
            </text>
          </g>
        ))}
        {categorias.map((categoria, indice) => (
          <text
            key={categoria}
            x={x(indice)}
            y={ALTO - 6}
            textAnchor="middle"
            className="grafico-lineas__eje"
          >
            {categoria.slice(5)}
          </text>
        ))}
        {series.map((serie, posicion) => (
          <g key={serie.clave}>
            {area && posicion === 0 && serie.valores.length > 1 ? (
              <polygon
                fill={serie.color}
                fillOpacity="0.14"
                points={[
                  `${String(x(0))},${String(y(0))}`,
                  ...serie.valores.map(
                    (valor, indice) => `${String(x(indice))},${String(y(valor))}`,
                  ),
                  `${String(x(serie.valores.length - 1))},${String(y(0))}`,
                ].join(' ')}
              />
            ) : null}
            <polyline
              fill="none"
              stroke={serie.color}
              strokeWidth="2"
              points={serie.valores
                .map((valor, indice) => `${String(x(indice))},${String(y(valor))}`)
                .join(' ')}
            />
            {serie.valores.map((valor, indice) => (
              <circle
                key={categorias[indice]}
                cx={x(indice)}
                cy={y(valor)}
                r="3"
                fill={serie.color}
              />
            ))}
          </g>
        ))}
      </svg>
      <ul className="grafico-leyenda">
        {series.map((serie) => (
          <li key={serie.clave}>
            <span
              className="grafico-leyenda__muestra"
              style={{ background: serie.color }}
              aria-hidden="true"
            />
            {serie.etiqueta}
          </li>
        ))}
      </ul>
      <table id={idTabla} className="sg-solo-lectores">
        <thead>
          <tr>
            <th scope="col" />
            {series.map((serie) => (
              <th key={serie.clave} scope="col">
                {serie.etiqueta}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categorias.map((categoria, indice) => (
            <tr key={categoria}>
              <th scope="row">{categoria}</th>
              {series.map((serie) => (
                <td key={serie.clave}>{serie.valores[indice]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
