/* eslint-disable security/detect-object-injection -- los índices son posiciones de listas propias del componente */
import { useId, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';

/**
 * Gráficos del dashboard, dibujados en SVG con los tokens de color (sin librería ni dependencias). Todo dato también
 * está escrito: cada gráfico lleva su texto alternativo o una tabla equivalente, y el color nunca es el único dato.
 */

export type TonoDeGrafico = 'verde' | 'amarillo' | 'rojo' | 'neutro' | 'marca';

const COLOR_DEL_TONO: Record<TonoDeGrafico, string> = {
  verde: 'var(--estado-completado-punto)',
  amarillo: 'var(--estado-por-vencer-punto)',
  rojo: 'var(--estado-vencido-punto)',
  neutro: 'var(--estado-neutro-punto)',
  marca: 'var(--brand-600)',
};

export const colorDelTono = (tono: TonoDeGrafico): string => COLOR_DEL_TONO[tono];

// ───── Anillo: un porcentaje frente a su meta ─────

const R_ANILLO = 42;
const CIRCUNFERENCIA = 2 * Math.PI * R_ANILLO;

/**
 * Anillo de progreso para un porcentaje de 0 a 100. La marca es la meta de la cooperativa: se ve de un vistazo si el
 * trazo la alcanza. El valor va escrito en el centro.
 */
export function Anillo({
  valor,
  meta,
  tono,
  texto,
  etiqueta,
}: {
  valor: number | null;
  meta: number | null;
  tono: TonoDeGrafico;
  texto: string;
  etiqueta: string;
}) {
  const id = useId();
  const proporcion = valor === null ? 0 : Math.min(100, Math.max(0, valor)) / 100;
  const angulo =
    meta === null ? null : (Math.min(100, Math.max(0, meta)) / 100) * 2 * Math.PI - Math.PI / 2;
  return (
    <svg className="anillo" viewBox="0 0 100 100" role="img" aria-label={etiqueta}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={COLOR_DEL_TONO[tono]} stopOpacity="0.55" />
          <stop offset="100%" stopColor={COLOR_DEL_TONO[tono]} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r={R_ANILLO} className="anillo__pista" />
      <circle
        cx="50"
        cy="50"
        r={R_ANILLO}
        className="anillo__trazo"
        stroke={`url(#${id})`}
        strokeDasharray={`${String(proporcion * CIRCUNFERENCIA)} ${String(CIRCUNFERENCIA)}`}
        style={
          {
            '--trazo': String(proporcion * CIRCUNFERENCIA),
            '--circ': String(CIRCUNFERENCIA),
          } as CSSProperties
        }
        transform="rotate(-90 50 50)"
      />
      {angulo === null ? null : (
        <line
          className="anillo__meta"
          x1={50 + (R_ANILLO - 9) * Math.cos(angulo)}
          y1={50 + (R_ANILLO - 9) * Math.sin(angulo)}
          x2={50 + (R_ANILLO + 9) * Math.cos(angulo)}
          y2={50 + (R_ANILLO + 9) * Math.sin(angulo)}
        />
      )}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="anillo__texto">
        {texto}
      </text>
    </svg>
  );
}

// ───── Curva suave (Catmull-Rom a Bézier) ─────

interface Punto {
  readonly x: number;
  readonly y: number;
}

function trazoSuave(puntos: readonly Punto[]): string {
  const [primero] = puntos;
  if (!primero) return '';
  if (puntos.length === 1) return `M ${String(primero.x)} ${String(primero.y)}`;
  let camino = `M ${String(primero.x)} ${String(primero.y)}`;
  for (let i = 0; i < puntos.length - 1; i++) {
    const p0 = puntos[i - 1] ?? puntos[i];
    const p1 = puntos[i];
    const p2 = puntos[i + 1];
    const p3 = puntos[i + 2] ?? p2;
    if (!p0 || !p1 || !p2 || !p3) continue;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    camino += ` C ${String(c1x)} ${String(c1y)}, ${String(c2x)} ${String(c2y)}, ${String(p2.x)} ${String(p2.y)}`;
  }
  return camino;
}

// ───── Sparkline: la forma de una serie corta ─────

/** Línea mínima para ver hacia dónde va una cifra; el último punto va resaltado. */
export function Sparkline({
  valores,
  tono,
  etiqueta,
}: {
  valores: readonly number[];
  tono: TonoDeGrafico;
  etiqueta: string;
}) {
  const id = useId();
  if (valores.length < 2) return null;
  const maximo = Math.max(...valores);
  const minimo = Math.min(...valores);
  const rango = Math.max(1, maximo - minimo);
  const puntos = valores.map((valor, indice) => ({
    x: 4 + (indice / (valores.length - 1)) * 92,
    y: 6 + (1 - (valor - minimo) / rango) * 28,
  }));
  const trazo = trazoSuave(puntos);
  const ultimo = puntos[puntos.length - 1];
  return (
    <svg
      className="sparkline"
      viewBox="0 0 100 40"
      role="img"
      aria-label={etiqueta}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={COLOR_DEL_TONO[tono]} stopOpacity="0.28" />
          <stop offset="100%" stopColor={COLOR_DEL_TONO[tono]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${trazo} L 96 40 L 4 40 Z`} fill={`url(#${id})`} />
      <path
        d={trazo}
        fill="none"
        stroke={COLOR_DEL_TONO[tono]}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {ultimo ? <circle cx={ultimo.x} cy={ultimo.y} r="2.6" fill={COLOR_DEL_TONO[tono]} /> : null}
    </svg>
  );
}

// ───── Área suave con lectura al pasar el puntero ─────

const ANCHO = 560;
const ALTO = 220;
const MARGEN = { izquierda: 34, derecha: 14, arriba: 16, abajo: 28 };

/**
 * Evolución mensual como área suave con degradado. Al pasar el puntero (o enfocar con el teclado) cada mes muestra su
 * cifra; la tabla equivalente queda para lectores de pantalla.
 */
export function AreaSuave({
  categorias,
  valores,
  etiquetaDeCategoria,
  etiquetaDeSerie,
  tono = 'marca',
}: {
  categorias: readonly string[];
  valores: readonly number[];
  etiquetaDeCategoria: (categoria: string) => string;
  etiquetaDeSerie: string;
  tono?: TonoDeGrafico;
}) {
  const id = useId();
  const [activo, setActivo] = useState<number | null>(null);
  const maximo = Math.max(1, ...valores);
  const tope = Math.ceil(maximo / 2) * 2;
  const anchoUtil = ANCHO - MARGEN.izquierda - MARGEN.derecha;
  const altoUtil = ALTO - MARGEN.arriba - MARGEN.abajo;
  const x = (i: number): number =>
    MARGEN.izquierda +
    (categorias.length <= 1 ? anchoUtil / 2 : (i / (categorias.length - 1)) * anchoUtil);
  const y = (valor: number): number => MARGEN.arriba + altoUtil - (valor / tope) * altoUtil;
  const puntos = valores.map((valor, i) => ({ x: x(i), y: y(valor) }));
  const trazo = trazoSuave(puntos);
  const base = MARGEN.arriba + altoUtil;
  const marcas = [0, tope / 2, tope];
  const seleccionado = activo === null ? null : puntos[activo];
  return (
    <div className="area-suave">
      <svg viewBox={`0 0 ${String(ANCHO)} ${String(ALTO)}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={COLOR_DEL_TONO[tono]} stopOpacity="0.32" />
            <stop offset="100%" stopColor={COLOR_DEL_TONO[tono]} stopOpacity="0" />
          </linearGradient>
        </defs>
        {marcas.map((marca) => (
          <g key={marca}>
            <line
              x1={MARGEN.izquierda}
              x2={ANCHO - MARGEN.derecha}
              y1={y(marca)}
              y2={y(marca)}
              className="area-suave__guia"
            />
            <text
              x={MARGEN.izquierda - 8}
              y={y(marca)}
              textAnchor="end"
              dominantBaseline="central"
              className="area-suave__eje"
            >
              {marca}
            </text>
          </g>
        ))}
        {categorias.map((categoria, i) => (
          <text
            key={categoria}
            x={x(i)}
            y={ALTO - 8}
            textAnchor="middle"
            className="area-suave__eje"
          >
            {etiquetaDeCategoria(categoria)}
          </text>
        ))}
        {puntos.length > 1 ? (
          <path
            d={`${trazo} L ${String(x(valores.length - 1))} ${String(base)} L ${String(x(0))} ${String(base)} Z`}
            fill={`url(#${id})`}
          />
        ) : null}
        <path
          d={trazo}
          fill="none"
          stroke={COLOR_DEL_TONO[tono]}
          strokeWidth="3"
          strokeLinecap="round"
        />
        {seleccionado ? (
          <line
            x1={seleccionado.x}
            x2={seleccionado.x}
            y1={MARGEN.arriba}
            y2={base}
            className="area-suave__cursor"
          />
        ) : null}
        {puntos.map((punto, i) => (
          <g key={categorias[i]}>
            <circle
              cx={punto.x}
              cy={punto.y}
              r={activo === i ? 6 : 3.5}
              fill="var(--surface)"
              stroke={COLOR_DEL_TONO[tono]}
              strokeWidth="2.5"
            />
            <rect
              x={punto.x - anchoUtil / Math.max(1, categorias.length) / 2}
              y={MARGEN.arriba}
              width={anchoUtil / Math.max(1, categorias.length)}
              height={altoUtil}
              fill="transparent"
              tabIndex={0}
              role="img"
              aria-label={`${etiquetaDeCategoria(categorias[i] ?? '')}: ${String(valores[i] ?? 0)}`}
              onPointerEnter={() => {
                setActivo(i);
              }}
              onPointerLeave={() => {
                setActivo(null);
              }}
              onFocus={() => {
                setActivo(i);
              }}
              onBlur={() => {
                setActivo(null);
              }}
            />
          </g>
        ))}
      </svg>
      {seleccionado && activo !== null ? (
        <div
          className="area-suave__globo"
          style={{
            left: `${String((seleccionado.x / ANCHO) * 100)}%`,
            top: `${String((seleccionado.y / ALTO) * 100)}%`,
          }}
          role="status"
        >
          <strong>{valores[activo]}</strong>
          <span>{etiquetaDeCategoria(categorias[activo] ?? '')}</span>
        </div>
      ) : null}
      <table className="sg-solo-lectores">
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">{etiquetaDeSerie}</th>
          </tr>
        </thead>
        <tbody>
          {categorias.map((categoria, i) => (
            <tr key={categoria}>
              <th scope="row">{etiquetaDeCategoria(categoria)}</th>
              <td>{valores[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ───── Mapa de calor: dos categorías contra una cantidad ─────

/**
 * Mapa de calor de filas por columnas: la intensidad es la cantidad, y cada celda lleva su número escrito. El color de
 * la columna distingue el nivel de riesgo.
 */
export function MapaDeCalor({
  filas,
  columnas,
  descripcion,
}: {
  filas: readonly { nombre: string; valores: readonly number[] }[];
  columnas: readonly { etiqueta: string; tono: TonoDeGrafico }[];
  descripcion: string;
}) {
  const maximo = Math.max(1, ...filas.flatMap((fila) => fila.valores));
  return (
    <div className="mapa-calor" role="table" aria-label={descripcion}>
      <div
        className="mapa-calor__fila mapa-calor__fila--cabecera"
        role="row"
        style={{
          gridTemplateColumns: `minmax(120px, 1.4fr) repeat(${String(columnas.length)}, minmax(56px, 1fr))`,
        }}
      >
        <span role="columnheader" />
        {columnas.map((columna) => (
          <span key={columna.etiqueta} role="columnheader" className="mapa-calor__columna">
            {columna.etiqueta}
          </span>
        ))}
      </div>
      {filas.map((fila) => (
        <div
          key={fila.nombre}
          className="mapa-calor__fila"
          role="row"
          style={{
            gridTemplateColumns: `minmax(120px, 1.4fr) repeat(${String(columnas.length)}, minmax(56px, 1fr))`,
          }}
        >
          <span role="rowheader" className="mapa-calor__nombre">
            {fila.nombre}
          </span>
          {columnas.map((columna, i) => {
            const valor = fila.valores[i] ?? 0;
            return (
              <span
                key={columna.etiqueta}
                role="cell"
                className="mapa-calor__celda"
                style={{
                  background: `color-mix(in srgb, ${COLOR_DEL_TONO[columna.tono]} ${String(Math.round((valor / maximo) * 60))}%, var(--surface))`,
                }}
              >
                {valor === 0 ? '·' : valor}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ───── Barras con meta: un valor frente a su referencia ─────

export interface FilaConMeta {
  readonly clave: string;
  readonly etiqueta: string;
  /** `null` cuando todavía no hay dato. */
  readonly valor: number | null;
  readonly meta: number | null;
  readonly tono: TonoDeGrafico;
  /** Lo que se escribe a la derecha, por ejemplo «18 días · 5 casos». */
  readonly texto: string;
}

/**
 * Cada fila es una barra con una marca vertical en su meta (el plazo, el objetivo): se ve de un vistazo si el valor
 * la pasa. El valor y la meta también van escritos; el color nunca es el único dato.
 */
export function BarrasConMeta({
  filas,
  maximo,
  etiquetaDeMeta,
}: {
  filas: readonly FilaConMeta[];
  /** Fin de la escala; sin él, el mayor entre los valores y las metas. */
  maximo?: number;
  etiquetaDeMeta: (meta: number) => string;
}) {
  const escala = Math.max(
    1,
    maximo ?? 0,
    ...filas.flatMap((fila) => [fila.valor ?? 0, fila.meta ?? 0]),
  );
  return (
    <ul className="barra-meta">
      {filas.map((fila, indice) => (
        <li
          key={fila.clave}
          className="barra-meta__fila"
          style={{ '--i': indice } as CSSProperties}
        >
          <span className="barra-meta__etiqueta">{fila.etiqueta}</span>
          <span className="barra-meta__texto">{fila.texto}</span>
          <span className="barra-meta__pista" aria-hidden="true">
            <span
              className="barra-meta__barra"
              style={{
                width: `${String(((fila.valor ?? 0) / escala) * 100)}%`,
                background: `linear-gradient(90deg, color-mix(in srgb, ${COLOR_DEL_TONO[fila.tono]} 55%, var(--surface)), ${COLOR_DEL_TONO[fila.tono]})`,
              }}
            />
            {fila.meta === null ? null : (
              <span
                className="barra-meta__marca"
                style={{ left: `${String((fila.meta / escala) * 100)}%` }}
              >
                <span className="barra-meta__marca-texto">{etiquetaDeMeta(fila.meta)}</span>
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ───── Barras apiladas: cómo se reparte cada fila ─────

export interface SegmentoApilado {
  readonly clave: string;
  readonly valor: number;
  readonly tono: TonoDeGrafico;
  readonly nombre: string;
}

export interface FilaApilada {
  readonly clave: string;
  readonly etiqueta: string;
  readonly enlace?: string;
  /** Lo que se escribe a la derecha, por ejemplo «2 de 5». */
  readonly texto: string;
  readonly segmentos: readonly SegmentoApilado[];
}

/**
 * Una barra por fila, partida en segmentos (cerrados, en curso, vencidos): se ve cómo se reparte cada una. La leyenda
 * es única y los números también están escritos; el color nunca es el único dato.
 */
export function BarrasApiladas({ filas }: { filas: readonly FilaApilada[] }) {
  const leyenda = filas[0]?.segmentos ?? [];
  return (
    <div className="barras-apiladas">
      <ul className="barras-apiladas__lista">
        {filas.map((fila, indice) => {
          const total = Math.max(
            1,
            fila.segmentos.reduce((suma, s) => suma + s.valor, 0),
          );
          return (
            <li
              key={fila.clave}
              className="barras-apiladas__fila"
              style={{ '--i': indice } as CSSProperties}
            >
              <span className="barras-apiladas__etiqueta">
                {fila.enlace ? (
                  <Link className="sg-codigo sg-codigo--enlace" to={fila.enlace}>
                    {fila.etiqueta}
                  </Link>
                ) : (
                  fila.etiqueta
                )}
              </span>
              <span className="barras-apiladas__texto">{fila.texto}</span>
              <span
                className="barras-apiladas__pista"
                role="img"
                aria-label={fila.segmentos.map((s) => `${s.nombre}: ${String(s.valor)}`).join(', ')}
              >
                {fila.segmentos
                  .filter((segmento) => segmento.valor > 0)
                  .map((segmento) => (
                    <span
                      key={segmento.clave}
                      className="barras-apiladas__segmento"
                      title={`${segmento.nombre}: ${String(segmento.valor)}`}
                      style={{
                        width: `${String((segmento.valor / total) * 100)}%`,
                        background: COLOR_DEL_TONO[segmento.tono],
                      }}
                    />
                  ))}
              </span>
            </li>
          );
        })}
      </ul>
      <ul className="grafico-leyenda">
        {leyenda.map((segmento) => (
          <li key={segmento.clave}>
            <span
              className="grafico-leyenda__muestra"
              style={{ background: COLOR_DEL_TONO[segmento.tono] }}
              aria-hidden="true"
            />
            {segmento.nombre}
          </li>
        ))}
      </ul>
    </div>
  );
}
