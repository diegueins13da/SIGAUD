import { useId, type ReactNode } from 'react';

interface PropiedadesTarjeta {
  titulo?: string;
  /** Clase adicional, por ejemplo para que ocupe más columnas en una rejilla. */
  className?: string;
  /** Acciones a la derecha del título. */
  acciones?: ReactNode;
  children: ReactNode;
}

/** Panel con borde y sin sombra (06 §3). Con título, la región se nombra para los lectores de pantalla. */
export function Tarjeta({ titulo, acciones, className, children }: PropiedadesTarjeta) {
  const idTitulo = useId();
  return (
    <section
      className={className ? `sg-tarjeta ${className}` : 'sg-tarjeta'}
      aria-labelledby={titulo ? idTitulo : undefined}
    >
      {titulo ? (
        <div className="sg-tarjeta__cabecera">
          <h2 id={idTitulo} className="sg-tarjeta__titulo">
            {titulo}
          </h2>
          {acciones}
        </div>
      ) : null}
      {children}
    </section>
  );
}
