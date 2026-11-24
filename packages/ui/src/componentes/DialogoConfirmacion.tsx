import * as Dialogo from '@radix-ui/react-dialog';
import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Boton } from './Boton';
import { useRestaurarFoco } from '../restaurar-foco';

export interface PropiedadesDialogoConfirmacion {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  /** Qué pasará y qué más se afecta (06 §1). */
  descripcion: string;
  /** Texto del botón que confirma; omítalo en la variante informativa. */
  textoConfirmar?: string;
  textoCancelar?: string;
  /** Texto del único botón de la variante informativa. */
  textoEntendido?: string;
  alConfirmar?: () => void;
  /** Acción destructiva: el botón de confirmar es rojo sólido. */
  peligro?: boolean;
  /** Variante informativa: explica por qué no se puede y solo ofrece "Entendido". */
  informativo?: boolean;
  cargando?: boolean;
  /** Contenido extra bajo la descripción, por ejemplo un campo para el motivo. */
  contenido?: ReactNode;
}

/** Confirmación de una acción, o aviso informativo con un solo botón (06 §4). */
export function DialogoConfirmacion({
  abierto,
  alCerrar,
  titulo,
  descripcion,
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  textoEntendido = 'Entendido',
  alConfirmar,
  peligro = false,
  informativo = false,
  cargando = false,
  contenido,
}: PropiedadesDialogoConfirmacion) {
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
          className="sg-modal"
          role="alertdialog"
          // Un clic fuera no cierra la confirmación: se decide con sus botones.
          onPointerDownOutside={(evento) => {
            evento.preventDefault();
          }}
          onInteractOutside={(evento) => {
            evento.preventDefault();
          }}
          onCloseAutoFocus={devolverFoco}
        >
          <div className="sg-capa__cabecera">
            <span
              className={`sg-confirmacion__icono${peligro ? ' sg-confirmacion__icono--peligro' : ''}`}
              aria-hidden="true"
            >
              <AlertTriangle size={28} />
            </span>
            <Dialogo.Title className="sg-capa__titulo">{titulo}</Dialogo.Title>
            <Dialogo.Description className="sg-capa__descripcion">
              {descripcion}
            </Dialogo.Description>
          </div>
          {contenido ? <div className="sg-modal__cuerpo">{contenido}</div> : null}
          <div className="sg-capa__pie">
            {informativo ? (
              <Boton onClick={alCerrar}>{textoEntendido}</Boton>
            ) : (
              <>
                <Boton variante="secundario" onClick={alCerrar}>
                  {textoCancelar}
                </Boton>
                <Boton
                  variante={peligro ? 'peligro-solido' : 'primario'}
                  cargando={cargando}
                  onClick={alConfirmar}
                >
                  {textoConfirmar}
                </Boton>
              </>
            )}
          </div>
        </Dialogo.Content>
      </Dialogo.Portal>
    </Dialogo.Root>
  );
}
