import * as Dialogo from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { useRestaurarFoco } from '../restaurar-foco';

export interface PropiedadesModal {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  /** Subtítulo que explica qué pasará. */
  descripcion?: string;
  /** Error de validación: se muestra arriba del pie, en rojo. */
  error?: string | undefined;
  /** Botones del pie (Cancelar y la acción principal). */
  pie?: ReactNode;
  /** Ventana estrecha (formularios) o amplia (tablas con varias columnas). */
  ancho?: 'normal' | 'amplio';
  children?: ReactNode;
}

/** Formulario corto en una ventana modal; se cierra con `Esc` (06 §4). */
export function Modal({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  error,
  pie,
  ancho = 'normal',
  children,
}: PropiedadesModal) {
  const devolverFoco = useRestaurarFoco(abierto);
  return (
    <Dialogo.Root
      open={abierto}
      onOpenChange={(nuevoEstado) => {
        if (!nuevoEstado) alCerrar();
      }}
    >
      <Dialogo.Portal>
        <Dialogo.Overlay className="sg-capa" />
        <Dialogo.Content
          className={ancho === 'amplio' ? 'sg-modal sg-modal--amplio' : 'sg-modal'}
          // Un clic fuera de la ventana no la cierra: un toque por error no debe hacer perder lo escrito. Se cierra con
          // sus botones (Cancelar) o con Esc, que es una decisión de teclado.
          onPointerDownOutside={(evento) => {
            evento.preventDefault();
          }}
          onInteractOutside={(evento) => {
            evento.preventDefault();
          }}
          onCloseAutoFocus={devolverFoco}
          {...(descripcion ? {} : { 'aria-describedby': undefined })}
        >
          <div className="sg-capa__cabecera">
            <Dialogo.Title className="sg-capa__titulo">{titulo}</Dialogo.Title>
            {descripcion ? (
              <Dialogo.Description className="sg-capa__descripcion">
                {descripcion}
              </Dialogo.Description>
            ) : null}
          </div>
          <div className="sg-modal__cuerpo">{children}</div>
          {error ? (
            <p className="sg-capa__error" role="alert">
              {error}
            </p>
          ) : null}
          {pie ? <div className="sg-capa__pie">{pie}</div> : null}
        </Dialogo.Content>
      </Dialogo.Portal>
    </Dialogo.Root>
  );
}
