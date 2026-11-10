import type { ReactNode } from 'react';
import { EstadoVacio } from './EstadoVacio';

export interface ColumnaTabla<Fila> {
  clave: string;
  titulo: string;
  celda: (fila: Fila) => ReactNode;
  alineacion?: 'izquierda' | 'derecha';
}

interface PropiedadesTabla<Fila> {
  /** Describe la tabla para los lectores de pantalla. */
  descripcion: string;
  columnas: readonly ColumnaTabla<Fila>[];
  filas: readonly Fila[];
  clave: (fila: Fila) => string;
  /** Mensaje cuando no hay filas. */
  vacio?: ReactNode;
}

/**
 * Tabla de datos (06 §4). En pantallas de menos de 768 px cada fila se convierte en una tarjeta:
 * las celdas llevan `data-etiqueta` con el título de su columna.
 */
export function Tabla<Fila>({
  descripcion,
  columnas,
  filas,
  clave,
  vacio,
}: PropiedadesTabla<Fila>) {
  if (filas.length === 0) {
    return <>{vacio ?? <EstadoVacio titulo="No hay registros" />}</>;
  }
  return (
    <div className="sg-tabla-contenedor">
      <table className="sg-tabla" aria-label={descripcion}>
        <thead>
          <tr>
            {columnas.map((columna) => (
              <th
                key={columna.clave}
                scope="col"
                className={columna.alineacion === 'derecha' ? 'sg-tabla__derecha' : undefined}
              >
                {columna.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr key={clave(fila)}>
              {columnas.map((columna) => (
                <td
                  key={columna.clave}
                  data-etiqueta={columna.titulo}
                  className={columna.alineacion === 'derecha' ? 'sg-tabla__derecha' : undefined}
                >
                  {columna.celda(fila)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
