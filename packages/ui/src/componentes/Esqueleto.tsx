export interface PropiedadesEsqueleto {
  /** `lineas` para un texto, `tabla` para una lista de filas y `tarjetas` para un tablero. */
  forma?: 'lineas' | 'tabla' | 'tarjetas';
  /** Cuántas líneas, filas o tarjetas se dibujan. */
  cantidad?: number;
  /** Lo que anuncian los lectores de pantalla mientras carga. */
  etiqueta?: string;
}

/**
 * Marcador de lo que está por llegar (06 §4): da la forma del contenido en lugar de un «Cargando…» suelto, así la
 * página no salta cuando llegan los datos. Solo anima la opacidad (barato en equipos modestos) y se detiene con
 * `prefers-reduced-motion`. Quien usa lector de pantalla oye la etiqueta una vez; el dibujo se oculta.
 */
export function Esqueleto({
  forma = 'lineas',
  cantidad = forma === 'lineas' ? 3 : forma === 'tabla' ? 6 : 4,
  etiqueta = 'Cargando…',
}: PropiedadesEsqueleto) {
  return (
    <div role="status" aria-busy="true" className={`sg-esqueleto sg-esqueleto--${forma}`}>
      <span className="sg-solo-lectores">{etiqueta}</span>
      <div aria-hidden="true" className="sg-esqueleto__piezas">
        {Array.from({ length: cantidad }, (_, indice) => (
          <span key={indice} className="sg-esqueleto__pieza" />
        ))}
      </div>
    </div>
  );
}
