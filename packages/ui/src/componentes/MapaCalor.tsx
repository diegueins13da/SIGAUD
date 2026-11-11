import type { TonoPildora } from './Pildora';

/** Los seis tonos que la cooperativa puede elegir para un nivel de riesgo (06 §3). */
export type ColorNivel = Extract<
  TonoPildora,
  'verde' | 'amarillo' | 'naranja' | 'rojo' | 'morado' | 'azul'
>;

export interface NivelParaMapa {
  nombre: string;
  color: ColorNivel;
}

interface PropiedadesMapaCalor {
  /** Describe el mapa para los lectores de pantalla. */
  descripcion: string;
  tamano: number;
  /** Nivel que corresponde a un puntaje (impacto × probabilidad); `undefined` si ninguno lo cubre. */
  nivelDePuntaje: (puntaje: number) => NivelParaMapa | undefined;
  etiquetaImpacto?: string;
  etiquetaProbabilidad?: string;
  /** Códigos de las unidades que caen en una celda; se escriben dentro de ella (06 §4). */
  codigosEn?: (impacto: number, probabilidad: number) => readonly string[];
}

/**
 * Matriz n × n de impacto (filas, de mayor a menor) y probabilidad (columnas). Cada celda muestra el
 * puntaje y el nombre del nivel: el color nunca es el único indicador (06 §5 y §9).
 */
export function MapaCalor({
  descripcion,
  tamano,
  nivelDePuntaje,
  etiquetaImpacto = 'Impacto',
  etiquetaProbabilidad = 'Probabilidad',
  codigosEn,
}: PropiedadesMapaCalor) {
  const valores = Array.from({ length: tamano }, (_, indice) => indice + 1);
  return (
    <table className="sg-mapa-calor">
      <caption className="sg-solo-lectores">{descripcion}</caption>
      <thead>
        <tr>
          <th scope="col" className="sg-mapa-calor__eje">
            {etiquetaImpacto} ↓ / {etiquetaProbabilidad} →
          </th>
          {valores.map((probabilidad) => (
            <th key={probabilidad} scope="col" className="sg-mapa-calor__eje">
              {probabilidad}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[...valores].reverse().map((impacto) => (
          <tr key={impacto}>
            <th scope="row" className="sg-mapa-calor__eje">
              {impacto}
            </th>
            {valores.map((probabilidad) => {
              const puntaje = impacto * probabilidad;
              const nivel = nivelDePuntaje(puntaje);
              const codigos = codigosEn?.(impacto, probabilidad) ?? [];
              return (
                <td
                  key={probabilidad}
                  className={`sg-mapa-calor__celda${nivel ? ` sg-mapa-calor__celda--${nivel.color}` : ''}`}
                  title={`${etiquetaImpacto} ${String(impacto)} × ${etiquetaProbabilidad.toLowerCase()} ${String(probabilidad)} = ${String(puntaje)}`}
                >
                  <span className="sg-mapa-calor__puntaje">{puntaje}</span>
                  <span className="sg-mapa-calor__nivel">{nivel?.nombre ?? '—'}</span>
                  {codigos.length > 0 ? (
                    <span className="sg-mapa-calor__codigos">{codigos.join(' ')}</span>
                  ) : null}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
