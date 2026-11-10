import * as Tooltip from '@radix-ui/react-tooltip';
import type { ReactElement } from 'react';

interface PropiedadesSugerencia {
  texto: string;
  /** Un solo elemento enfocable: recibe el foco y el *hover* que muestran la sugerencia. */
  children: ReactElement;
}

/** Retraso con el que aparece la sugerencia al pasar el mouse (06 §4). */
const RETRASO_MS = 300;

/** Sugerencia emergente (*tooltip*): también aparece con el foco del teclado. */
export function Sugerencia({ texto, children }: PropiedadesSugerencia) {
  return (
    <Tooltip.Provider delayDuration={RETRASO_MS}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="sg-sugerencia" side="top" align="end" sideOffset={6}>
            {texto}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
