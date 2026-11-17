import type { ResultadoPruebaAdministracion } from '@sigaud/shared';
import { CheckCircle2, XCircle } from 'lucide-react';

/** Resultado de una prueba de conexión: dice con palabras si funcionó y por qué no, sin guardar nada. */
export function ResultadoPrueba({
  resultado,
}: {
  resultado: ResultadoPruebaAdministracion | undefined;
}) {
  if (!resultado) return null;
  return (
    <div
      className={`prueba__resultado prueba__resultado--${resultado.ok ? 'bien' : 'mal'}`}
      role="status"
    >
      {resultado.ok ? (
        <CheckCircle2 size={20} aria-hidden="true" />
      ) : (
        <XCircle size={20} aria-hidden="true" />
      )}
      <span>{resultado.mensaje}</span>
    </div>
  );
}
