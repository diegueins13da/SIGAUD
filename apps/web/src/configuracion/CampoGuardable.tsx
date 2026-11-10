import { CampoTexto } from '@sigaud/ui';
import { useState, type ComponentProps } from 'react';
import { textoDeFallo } from '../api/mensajes';

interface PropiedadesCampoGuardable extends Omit<
  ComponentProps<typeof CampoTexto>,
  'value' | 'onChange' | 'onBlur' | 'error'
> {
  /** Valor vigente en el servidor. El padre debe usar `key` con él para que el campo se reinicie al recargar. */
  valor: string;
  /** Guarda el texto escrito; si lanza un error, el campo lo muestra y vuelve a su valor anterior. */
  alGuardar: (texto: string) => Promise<void>;
}

/**
 * Campo que se guarda al salir de él (06 §6, autosave): si el texto cambió, llama a `alGuardar`.
 * Muestra el motivo si falla y vuelve al valor anterior, de modo que la pantalla nunca muestra algo
 * que el servidor no tiene.
 */
export function CampoGuardable({ valor, alGuardar, ...resto }: PropiedadesCampoGuardable) {
  const [texto, setTexto] = useState(valor);
  const [error, setError] = useState<string | undefined>(undefined);

  async function alSalir(): Promise<void> {
    if (texto === valor) return;
    setError(undefined);
    try {
      await alGuardar(texto);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
      setTexto(valor);
    }
  }

  return (
    <CampoTexto
      {...resto}
      value={texto}
      error={error}
      onChange={(evento) => {
        setTexto(evento.target.value);
      }}
      onBlur={() => {
        void alSalir();
      }}
    />
  );
}
