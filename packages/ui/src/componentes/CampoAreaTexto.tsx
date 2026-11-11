import { useId, type ComponentProps } from 'react';

export interface PropiedadesCampoAreaTexto extends Omit<ComponentProps<'textarea'>, 'id'> {
  etiqueta: string;
  ayuda?: string;
  error?: string | undefined;
}

/** Texto de varias líneas: al menos 3 (06 §6), con la etiqueta encima y la ayuda y el error debajo. */
export function CampoAreaTexto({
  etiqueta,
  ayuda,
  error,
  className,
  rows = 3,
  ...resto
}: PropiedadesCampoAreaTexto) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [error ? idError : '', ayuda ? idAyuda : ''].filter(Boolean).join(' ');
  return (
    <div className="sg-campo">
      <label htmlFor={id} className="sg-campo__etiqueta">
        {etiqueta}
      </label>
      <textarea
        id={id}
        rows={rows}
        className={['sg-entrada', 'sg-entrada--area', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor || undefined}
        {...resto}
      />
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
