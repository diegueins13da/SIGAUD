import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Boton } from './Boton';

export interface PropiedadesPaginador {
  /** Página actual, desde 1. */
  pagina: number;
  paginas: number;
  /** Total de resultados de todas las páginas. */
  total: number;
  alCambiar: (pagina: number) => void;
  /** Nombre de la lista que se pagina, para los lectores de pantalla. */
  etiqueta: string;
}

/**
 * Navegación entre páginas de una lista (06 §4). Dice dónde está la persona («Página 2 de 5 · 87 resultados»),
 * deshabilita el extremo que no existe y nombra la lista para quien usa lector de pantalla. No dibuja nada si
 * todo cabe en una página.
 */
export function Paginador({ pagina, paginas, total, alCambiar, etiqueta }: PropiedadesPaginador) {
  if (paginas <= 1) return null;
  return (
    <nav className="sg-paginador" aria-label={`Páginas de ${etiqueta}`}>
      <p className="sg-paginador__estado" aria-live="polite">
        Página {pagina} de {paginas} · {total} resultados
      </p>
      <div className="sg-paginador__botones">
        <Boton
          variante="secundario"
          tamano="tabla"
          icono={<ChevronLeft size={16} aria-hidden="true" />}
          disabled={pagina <= 1}
          onClick={() => {
            alCambiar(pagina - 1);
          }}
        >
          Anterior
        </Boton>
        <Boton
          variante="secundario"
          tamano="tabla"
          disabled={pagina >= paginas}
          onClick={() => {
            alCambiar(pagina + 1);
          }}
        >
          Siguiente
          <ChevronRight size={16} aria-hidden="true" />
        </Boton>
      </div>
    </nav>
  );
}
