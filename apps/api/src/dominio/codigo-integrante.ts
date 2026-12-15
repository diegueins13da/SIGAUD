/**
 * Código de columna de horas de un integrante del equipo (A1, A2, A3…). La Jefatura de Auditoría
 * Interna recibe `AI`, pero solo si ese código está libre; si no, sigue la numeración A.
 */
export const CODIGO_JEFATURA = 'AI';

const PATRON_CODIGO_NUMERADO = /^A(\d+)$/;

export function siguienteCodigoIntegrante(
  codigosExistentes: readonly string[],
  esJefatura: boolean,
): string {
  const ocupados = new Set(codigosExistentes.map((codigo) => codigo.toUpperCase()));
  if (esJefatura && !ocupados.has(CODIGO_JEFATURA)) return CODIGO_JEFATURA;

  let mayor = 0;
  for (const codigo of ocupados) {
    const coincidencia = PATRON_CODIGO_NUMERADO.exec(codigo);
    if (coincidencia) mayor = Math.max(mayor, Number(coincidencia[1]));
  }
  return `A${mayor + 1}`;
}
