import type { ComponentProps, ReactNode } from 'react';
import { Sugerencia } from './Sugerencia';

export interface PropiedadesBotonIcono extends Omit<
  ComponentProps<'button'>,
  'children' | 'aria-label'
> {
  /** Texto accesible y de la sugerencia: obligatorio porque el botón no tiene texto visible. */
  etiqueta: string;
  icono: ReactNode;
  variante?: 'defecto' | 'primario' | 'exito' | 'advertencia' | 'peligro';
}

/** Botón cuadrado de 32 px con un ícono, para las columnas de acciones de las tablas (06 §4). */
export function BotonIcono({
  etiqueta,
  icono,
  variante = 'defecto',
  type = 'button',
  className,
  ...resto
}: PropiedadesBotonIcono) {
  const clases = [
    'sg-boton-icono',
    variante === 'defecto' ? '' : `sg-boton-icono--${variante}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Sugerencia texto={etiqueta}>
      <button type={type} className={clases} aria-label={etiqueta} {...resto}>
        <span aria-hidden="true" style={{ display: 'inline-flex' }}>
          {icono}
        </span>
      </button>
    </Sugerencia>
  );
}
