/** Propiedades que reciben todos los pasos del asistente. */
export interface PropiedadesPaso {
  token: string;
  alContinuar: () => void;
}

export { textoDeFallo } from '../api/mensajes';

/** Un campo opcional vacío se envía como ausente, no como cadena vacía. */
export function vacioAIndefinido(valor: unknown): unknown {
  return valor === '' ? undefined : valor;
}

export function MensajeError({ texto }: { texto: string | undefined }) {
  return texto ? (
    <p className="ingreso__error" role="alert">
      {texto}
    </p>
  ) : null;
}
