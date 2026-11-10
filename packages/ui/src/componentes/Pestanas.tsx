import * as Tabs from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';

export interface ElementoPestana {
  valor: string;
  etiqueta: string;
  contenido?: ReactNode;
}

interface PropiedadesPestanas {
  /** Nombre de la lista de pestañas para los lectores de pantalla. */
  descripcion: string;
  elementos: readonly ElementoPestana[];
  valor: string;
  alCambiar: (valor: string) => void;
}

/** Pestañas navegables con flechas, `Inicio` y `Fin` (06 §9). */
export function Pestanas({ descripcion, elementos, valor, alCambiar }: PropiedadesPestanas) {
  return (
    <Tabs.Root value={valor} onValueChange={alCambiar}>
      <Tabs.List className="sg-pestanas__lista" aria-label={descripcion}>
        {elementos.map((elemento) => (
          <Tabs.Trigger
            key={elemento.valor}
            value={elemento.valor}
            className="sg-pestanas__pestana"
          >
            {elemento.etiqueta}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {elementos.map((elemento) => (
        <Tabs.Content
          key={elemento.valor}
          value={elemento.valor}
          className="sg-pestanas__contenido"
        >
          {elemento.contenido}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
