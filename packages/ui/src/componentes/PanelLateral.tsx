import * as Dialogo from '@radix-ui/react-dialog';
import { ArrowLeft, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Boton } from './Boton';
import { BotonIcono } from './BotonIcono';
import { useRestaurarFoco } from '../restaurar-foco';

export interface PropiedadesPanelLateral {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  /** Código del registro, por ejemplo `HAL-2027-014`. */
  codigo?: string;
  /** Estado del registro, normalmente una `Pildora`. */
  estado?: ReactNode;
  /** Acciones del registro (Editar, Eliminar, Reabrir…). */
  acciones?: ReactNode;
  /** Acciones del rol, fijas al pie. */
  pie?: ReactNode;
  /** Si el panel se abrió desde otro, muestra el botón "Volver". */
  alVolver?: () => void;
  children?: ReactNode;
}

/** Panel lateral derecho para el detalle de un registro: 560 px, o pantalla completa en el celular (06 §4). */
export function PanelLateral({
  abierto,
  alCerrar,
  titulo,
  codigo,
  estado,
  acciones,
  pie,
  alVolver,
  children,
}: PropiedadesPanelLateral) {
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
          className="sg-panel-lateral"
          aria-describedby={undefined}
          // Un clic fuera no cierra el panel: se cierra con su botón «Cerrar» (o Esc).
          onPointerDownOutside={(evento) => {
            evento.preventDefault();
          }}
          onInteractOutside={(evento) => {
            evento.preventDefault();
          }}
          // El foco entra al panel y no al primer botón (el de cerrar): con ese botón enfocado se abre su
          // sugerencia y la primera pulsación de Escape solo la ocultaría, en vez de cerrar el panel.
          onOpenAutoFocus={(evento) => {
            evento.preventDefault();
            if (evento.currentTarget instanceof HTMLElement) evento.currentTarget.focus();
          }}
          onCloseAutoFocus={devolverFoco}
        >
          <div className="sg-panel-lateral__cabecera">
            <div>
              {alVolver ? (
                <Boton
                  variante="secundario"
                  tamano="tabla"
                  icono={<ArrowLeft size={16} />}
                  onClick={alVolver}
                >
                  Volver
                </Boton>
              ) : null}
              {codigo ? <div className="sg-panel-lateral__codigo">{codigo}</div> : null}
              <Dialogo.Title className="sg-capa__titulo">{titulo}</Dialogo.Title>
              {estado}
            </div>
            <div className="sg-panel-lateral__acciones">
              {acciones}
              <BotonIcono etiqueta="Cerrar" icono={<X />} onClick={alCerrar} />
            </div>
          </div>
          <div className="sg-panel-lateral__cuerpo">{children}</div>
          {pie ? <div className="sg-capa__pie">{pie}</div> : null}
        </Dialogo.Content>
      </Dialogo.Portal>
    </Dialogo.Root>
  );
}
