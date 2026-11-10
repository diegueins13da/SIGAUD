import { ErrorApi } from '../api/cliente';
import { mensajeDeError, t } from '../i18n/textos';

/** Propiedades que reciben todos los pasos del asistente. */
export interface PropiedadesPaso {
  token: string;
  alContinuar: () => void;
}

/** Mensaje en español para un fallo de la API; la contraseña débil explica sus motivos. */
export function textoDeFallo(error: unknown): string {
  if (!(error instanceof ErrorApi)) return mensajeDeError('ERROR_INTERNO');
  const base = mensajeDeError(error.codigo);
  const motivos = error.detalles?.motivos;
  if (error.codigo === 'CONTRASENA_DEBIL' && Array.isArray(motivos)) {
    const textos = motivos
      .filter((motivo): motivo is string => typeof motivo === 'string')
      .map((motivo) => t(`errores.motivosContrasena.${motivo}`));
    return [base, ...textos].join(' ');
  }
  return base;
}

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
