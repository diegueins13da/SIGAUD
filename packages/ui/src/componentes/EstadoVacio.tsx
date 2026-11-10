import type { ReactNode } from 'react';

interface PropiedadesEstadoVacio {
  titulo: string;
  descripcion?: string;
  icono?: ReactNode;
  /** Acción sugerida, por ejemplo un botón. */
  accion?: ReactNode;
}

/** Mensaje para una lista o una sección sin contenido, con la acción sugerida (06 §4). */
export function EstadoVacio({ titulo, descripcion, icono, accion }: PropiedadesEstadoVacio) {
  return (
    <div className="sg-estado-vacio">
      {icono ? (
        <span className="sg-estado-vacio__icono" aria-hidden="true">
          {icono}
        </span>
      ) : null}
      <p className="sg-estado-vacio__titulo">{titulo}</p>
      {descripcion ? <p className="sg-estado-vacio__descripcion">{descripcion}</p> : null}
      {accion}
    </div>
  );
}
