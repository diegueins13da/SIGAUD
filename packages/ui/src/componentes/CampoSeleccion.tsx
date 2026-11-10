import { useId, type ComponentProps } from 'react';

export interface OpcionSeleccion {
  valor: string;
  etiqueta: string;
}

export interface PropiedadesCampoSeleccion extends Omit<
  ComponentProps<'select'>,
  'id' | 'children'
> {
  etiqueta: string;
  opciones: readonly OpcionSeleccion[];
  ayuda?: string;
  error?: string | undefined;
}

/** Lista desplegable nativa con la etiqueta encima y la ayuda y el error debajo (06 §6). */
export function CampoSeleccion({
  etiqueta,
  opciones,
  ayuda,
  error,
  className,
  ...resto
}: PropiedadesCampoSeleccion) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [error ? idError : '', ayuda ? idAyuda : ''].filter(Boolean).join(' ');
  return (
    <div className="sg-campo">
      <label htmlFor={id} className="sg-campo__etiqueta">
        {etiqueta}
      </label>
      <select
        id={id}
        className={['sg-entrada', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor || undefined}
        {...resto}
      >
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor}>
            {opcion.etiqueta}
          </option>
        ))}
      </select>
      {ayuda ? (
        <span id={idAyuda} className="sg-campo__ayuda">
          {ayuda}
        </span>
      ) : null}
      {error ? (
        <span id={idError} className="sg-campo__error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
