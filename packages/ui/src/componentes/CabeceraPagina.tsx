import type { ReactNode } from 'react';

interface PropiedadesCabeceraPagina {
  titulo: string;
  subtitulo?: string;
  /** Botón principal a la derecha y acciones secundarias. */
  acciones?: ReactNode;
}

/** Cabecera de cada página: título, subtítulo y acciones (06 §2). */
export function CabeceraPagina({ titulo, subtitulo, acciones }: PropiedadesCabeceraPagina) {
  return (
    <header className="sg-cabecera-pagina">
      <div>
        <h1 className="sg-cabecera-pagina__titulo">{titulo}</h1>
        {subtitulo ? <p className="sg-cabecera-pagina__subtitulo">{subtitulo}</p> : null}
      </div>
      {acciones ? <div className="sg-cabecera-pagina__acciones">{acciones}</div> : null}
    </header>
  );
}
