import es from './es.json';

type Valores = Readonly<Record<string, string | number>>;

/** Busca `clave` (por ejemplo `ingreso.titulo`) en el árbol de textos. */
function buscar(clave: string): string | undefined {
  let actual: unknown = es;
  for (const parte of clave.split('.')) {
    if (typeof actual !== 'object' || actual === null) return undefined;
    // La clave la escribe el código de la interfaz, nunca el usuario.
    // eslint-disable-next-line security/detect-object-injection
    actual = (actual as Record<string, unknown>)[parte];
  }
  return typeof actual === 'string' ? actual : undefined;
}

/**
 * Texto de la interfaz en español (ADR-020). Los `{marcadores}` se reemplazan con `valores`.
 * Si la clave no existe devuelve la propia clave, para que el fallo se vea y no rompa la pantalla.
 */
export function t(clave: string, valores?: Valores): string {
  const texto = buscar(clave) ?? clave;
  if (!valores) return texto;
  return texto.replaceAll(/\{(\w+)\}/g, (coincidencia, nombre: string) => {
    // El nombre sale del propio texto, no de datos externos.
    // eslint-disable-next-line security/detect-object-injection
    const valor = valores[nombre];
    return valor === undefined ? coincidencia : String(valor);
  });
}

/** Mensaje para un código de error de la API (05 §2); si no hay uno específico, el genérico. */
export function mensajeDeError(codigo: string): string {
  return buscar(`errores.${codigo}`) ?? t('errores.ERROR_INTERNO');
}

/** Nombre legible de un campo de la API (`errores.campos.<campo>`); si no hay uno, el propio nombre. */
export function etiquetaDeCampo(campo: string): string {
  return buscar(`errores.campos.${campo}`) ?? campo;
}
