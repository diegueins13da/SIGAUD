/* eslint-disable security/detect-object-injection -- las claves salen de Object.entries del propio valor, no de datos externos */
/** Nombres de campo cuyo valor nunca debe quedar en la bitácora (08 §7: "sin secretos"). */
const PATRON_CAMPO_SECRETO =
  /contrasena|password|secreto|token|hash_contrasena|hashContrasena|clave_cifrado|claveCifrado/i;

export const MARCA_SECRETO_OCULTO = '[oculto]';

/**
 * Devuelve una copia en JSON del valor con los campos secretos reemplazados por una marca. Recorre
 * objetos y listas a cualquier profundidad; las fechas pasan a texto ISO y lo no serializable se descarta.
 */
export function ocultarSecretos(valor: unknown): unknown {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor === 'bigint') return valor.toString();
  if (Array.isArray(valor)) return valor.map((elemento) => ocultarSecretos(elemento));
  if (typeof valor === 'object') {
    const resultado: Record<string, unknown> = {};
    for (const [clave, contenido] of Object.entries(valor)) {
      resultado[clave] = PATRON_CAMPO_SECRETO.test(clave)
        ? MARCA_SECRETO_OCULTO
        : ocultarSecretos(contenido);
    }
    return resultado;
  }
  if (typeof valor === 'function' || typeof valor === 'symbol') return undefined;
  return valor;
}
