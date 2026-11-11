import { useId, type ComponentProps } from 'react';

export interface PropiedadesCampoTexto extends Omit<ComponentProps<'input'>, 'id'> {
  etiqueta: string;
  /** Ayuda debajo del campo, en gris. */
  ayuda?: string;
  /** Mensaje de error concreto; marca el campo como inválido. */
  error?: string | undefined;
  /** Oculta la etiqueta a la vista (sigue leyéndose): para campos dentro de una tabla, donde la columna ya la dice. */
  etiquetaOculta?: boolean;
}

/** Campo de texto con la etiqueta encima y la ayuda y el error debajo (06 §6). */
export function CampoTexto({
  etiqueta,
  ayuda,
  error,
  etiquetaOculta = false,
  className,
  ...resto
}: PropiedadesCampoTexto) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [error ? idError : '', ayuda ? idAyuda : ''].filter(Boolean).join(' ');
  return (
    <div className="sg-campo">
      <label htmlFor={id} className={etiquetaOculta ? 'sg-solo-lectores' : 'sg-campo__etiqueta'}>
        {etiqueta}
      </label>
      <input
        id={id}
        className={['sg-entrada', className].filter(Boolean).join(' ')}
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
