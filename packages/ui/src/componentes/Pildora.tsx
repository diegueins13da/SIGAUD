import type { ReactNode } from 'react';

/** Estados de negocio (06 §3) y los seis tonos de riesgo que elige la cooperativa. */
export type TonoPildora =
  | 'vencido'
  | 'por_vencer'
  | 'en_plazo'
  | 'completado'
  | 'asumido'
  | 'neutro'
  | 'verde'
  | 'amarillo'
  | 'naranja'
  | 'rojo'
  | 'morado'
  | 'azul';

interface PropiedadesPildora {
  tono?: TonoPildora;
  children: ReactNode;
}

/** Estado con un punto de color y su texto: el color nunca es el único indicador (06 §9). */
export function Pildora({ tono = 'neutro', children }: PropiedadesPildora) {
  return <span className={`sg-pildora sg-pildora--${tono}`}>{children}</span>;
}
