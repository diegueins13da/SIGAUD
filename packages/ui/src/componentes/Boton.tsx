import type { ComponentProps, ReactNode } from 'react';
import { iconoAutomatico } from './iconos-de-accion';

export type VarianteBoton = 'primario' | 'secundario' | 'exito' | 'peligro' | 'peligro-solido';

export interface PropiedadesBoton extends ComponentProps<'button'> {
  variante?: VarianteBoton;
  /** `tabla` mide 36 px de alto, para las acciones dentro de filas. */
  tamano?: 'normal' | 'tabla';
  /**
   * Ícono a la izquierda del texto. Sin él, el botón toma el que corresponde a su texto («Guardar», «Cancelar»…);
   * `null` lo quita.
   */
  icono?: ReactNode;
  /** Muestra un indicador de giro y bloquea el botón mientras la acción está en curso. */
  cargando?: boolean;
}

/** Botón de acción (06 §4). Use un solo `primario` por zona. */
export function Boton({
  variante = 'primario',
  tamano = 'normal',
  icono,
  cargando = false,
  type = 'button',
  disabled,
  className,
  children,
  ...resto
}: PropiedadesBoton) {
  const clases = [
    'sg-boton',
    `sg-boton--${variante}`,
    tamano === 'tabla' ? 'sg-boton--tabla' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type={type}
      className={clases}
      disabled={disabled === true || cargando}
      aria-busy={cargando || undefined}
      {...resto}
    >
      {cargando ? (
        <span className="sg-boton__giro" aria-hidden="true" />
      ) : icono === undefined ? (
        iconoAutomatico(children)
      ) : (
        icono
      )}
      {children}
    </button>
  );
}
