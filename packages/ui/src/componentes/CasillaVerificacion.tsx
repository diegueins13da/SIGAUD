import { useId, type ComponentProps } from 'react';

export interface PropiedadesCasillaVerificacion extends Omit<
  ComponentProps<'input'>,
  'id' | 'type' | 'children'
> {
  etiqueta: string;
  ayuda?: string;
}

/** Casilla de marcado con su texto a la derecha; toda la fila se puede pulsar (objetivo táctil amplio). */
export function CasillaVerificacion({ etiqueta, ayuda, ...resto }: PropiedadesCasillaVerificacion) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  return (
    <div className="sg-casilla">
      <input id={id} type="checkbox" aria-describedby={ayuda ? idAyuda : undefined} {...resto} />
      <div>
        <label htmlFor={id} className="sg-campo__etiqueta">
          {etiqueta}
        </label>
        {ayuda ? (
          <div id={idAyuda} className="sg-campo__ayuda">
            {ayuda}
          </div>
        ) : null}
      </div>
    </div>
  );
}
