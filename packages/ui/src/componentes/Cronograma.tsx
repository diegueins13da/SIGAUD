import type { ReactNode } from 'react';
import type { ColorNivel } from './MapaCalor';

export interface FilaCronograma {
  id: string;
  codigo: string;
  nombre: string;
  /** Meses marcados, de 1 a 12. */
  meses: readonly number[];
  /** Color del nivel de riesgo de la unidad; sin él, la barra va en gris (06 §4). */
  tono?: ColorNivel;
  /** Texto breve bajo el nombre, por ejemplo el nivel de riesgo. */
  detalle?: string;
  /** Texto de lo que espera aprobación («Pendiente de aprobación»): la barra va rayada y con borde punteado (06 §4). */
  pendiente?: string;
}

interface PropiedadesCronograma {
  /** Describe el cronograma para los lectores de pantalla. */
  descripcion: string;
  /** Los 12 nombres cortos de los meses, de enero a diciembre. */
  nombresMeses: readonly string[];
  filas: readonly FilaCronograma[];
  /** Texto accesible de una celda de mes, por ejemplo «Marcar marzo en U1». */
  etiquetaMes: (fila: FilaCronograma, mes: number, activo: boolean) => string;
  /** Si se da, cada mes es un botón que marca o desmarca (solo en borrador). */
  alAlternarMes?: (fila: FilaCronograma, mes: number, activo: boolean) => void;
  /** Si se da, el nombre de la fila es un botón que abre la edición. */
  alAbrirFila?: (fila: FilaCronograma) => void;
  etiquetaColumnaActividad: string;
  vacio?: ReactNode;
}

const MESES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/**
 * Cronograma tipo Gantt: una fila por actividad y 12 columnas de mes (06 §4). La barra lleva el color
 * del nivel de riesgo y, en modo editable, cada mes es un botón con `aria-pressed`: el color nunca es el
 * único indicador, el mes marcado también muestra una marca visible.
 */
export function Cronograma({
  descripcion,
  nombresMeses,
  filas,
  etiquetaMes,
  alAlternarMes,
  alAbrirFila,
  etiquetaColumnaActividad,
  vacio,
}: PropiedadesCronograma) {
  if (filas.length === 0 && vacio) return <>{vacio}</>;
  return (
    <div className="sg-cronograma-contenedor">
      <table className="sg-cronograma">
        <caption className="sg-solo-lectores">{descripcion}</caption>
        <thead>
          <tr>
            <th scope="col" className="sg-cronograma__actividad">
              {etiquetaColumnaActividad}
            </th>
            {MESES.map((mes) => (
              <th key={mes} scope="col" className="sg-cronograma__mes-titulo">
                {nombresMeses[mes - 1] ?? String(mes)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={fila.id}>
              <th scope="row" className="sg-cronograma__actividad">
                {alAbrirFila ? (
                  <button
                    type="button"
                    className="sg-cronograma__nombre sg-cronograma__nombre--boton"
                    onClick={() => {
                      alAbrirFila(fila);
                    }}
                  >
                    <strong>{fila.codigo}</strong> {fila.nombre}
                  </button>
                ) : (
                  <span className="sg-cronograma__nombre">
                    <strong>{fila.codigo}</strong> {fila.nombre}
                  </span>
                )}
                {fila.detalle ? (
                  <span className="sg-cronograma__detalle">{fila.detalle}</span>
                ) : null}
                {fila.pendiente ? (
                  <span className="sg-cronograma__pendiente">{fila.pendiente}</span>
                ) : null}
              </th>
              {MESES.map((mes) => {
                const activo = fila.meses.includes(mes);
                const clase = `sg-cronograma__celda${activo ? ` sg-cronograma__celda--activa sg-cronograma__celda--${fila.tono ?? 'neutro'}${fila.pendiente ? ' sg-cronograma__celda--pendiente' : ''}` : ''}`;
                return (
                  <td key={mes} className={clase}>
                    {alAlternarMes ? (
                      <button
                        type="button"
                        className="sg-cronograma__boton"
                        aria-pressed={activo}
                        aria-label={etiquetaMes(fila, mes, activo)}
                        onClick={() => {
                          alAlternarMes(fila, mes, !activo);
                        }}
                      >
                        {activo ? <span aria-hidden="true">●</span> : null}
                      </button>
                    ) : activo ? (
                      <>
                        <span aria-hidden="true">●</span>
                        <span className="sg-solo-lectores">{etiquetaMes(fila, mes, true)}</span>
                      </>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
