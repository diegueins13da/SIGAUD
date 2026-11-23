import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';

/**
 * Verificación de un `id_token` OIDC firmado con RS256 (08 §1, Microsoft Entra ID). Solo acepta RS256 con una clave que
 * esté en el conjunto de claves del proveedor (JWKS): rechaza `alg: none`, los algoritmos simétricos (el ataque de
 * confusión de algoritmo) y cualquier firma que no coincida. Comprueba además emisor, audiencia, vigencia y *nonce*.
 */

export class ErrorJwt extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorJwt';
  }
}

export interface ClaveJwk extends JsonWebKey {
  readonly kid?: string;
}

export interface OpcionesVerificacionJwt {
  readonly emisor: string;
  readonly audiencia: string;
  /** El *nonce* que SIGAUD generó al iniciar el ingreso: debe volver idéntico en el token. */
  readonly nonce: string;
  readonly ahora: Date;
  /** Segundos de tolerancia para los relojes (por defecto, 60). */
  readonly toleranciaSegundos?: number;
}

const TOLERANCIA_POR_DEFECTO_SEGUNDOS = 60;

function decodificar(parte: string): unknown {
  try {
    return JSON.parse(Buffer.from(parte, 'base64url').toString('utf-8')) as unknown;
  } catch {
    throw new ErrorJwt('El token no está bien formado');
  }
}

const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

/** Devuelve los datos (*claims*) del token si todo es válido; lanza `ErrorJwt` si algo no lo es. */
export function verificarJwtRs256(
  token: string,
  claves: readonly ClaveJwk[],
  opciones: OpcionesVerificacionJwt,
): Record<string, unknown> {
  const partes = token.split('.');
  const [cabeceraTexto, cargaTexto, firmaTexto] = partes;
  if (partes.length !== 3 || !cabeceraTexto || !cargaTexto || !firmaTexto) {
    throw new ErrorJwt('El token no está bien formado');
  }
  const cabecera = decodificar(cabeceraTexto);
  if (!esObjeto(cabecera) || cabecera.alg !== 'RS256') {
    throw new ErrorJwt('El token no está firmado con RS256');
  }
  const clave = claves.find(
    (candidata) =>
      candidata.kty === 'RSA' &&
      (candidata.kid === undefined || candidata.kid === cabecera.kid) &&
      typeof cabecera.kid === 'string',
  );
  if (!clave) throw new ErrorJwt('La clave de firma del token no es conocida');

  let firmaValida = false;
  try {
    firmaValida = verify(
      'RSA-SHA256',
      Buffer.from(`${cabeceraTexto}.${cargaTexto}`),
      createPublicKey({ key: clave, format: 'jwk' }),
      Buffer.from(firmaTexto, 'base64url'),
    );
  } catch {
    throw new ErrorJwt('La firma del token no se pudo verificar');
  }
  if (!firmaValida) throw new ErrorJwt('La firma del token no es válida');

  const carga = decodificar(cargaTexto);
  if (!esObjeto(carga)) throw new ErrorJwt('El token no está bien formado');
  const ahora = Math.floor(opciones.ahora.getTime() / 1000);
  const tolerancia = opciones.toleranciaSegundos ?? TOLERANCIA_POR_DEFECTO_SEGUNDOS;
  if (carga.iss !== opciones.emisor) throw new ErrorJwt('El emisor del token no es el esperado');
  const audiencia = carga.aud;
  const audiencias =
    typeof audiencia === 'string' ? [audiencia] : Array.isArray(audiencia) ? audiencia : [];
  if (!audiencias.includes(opciones.audiencia)) {
    throw new ErrorJwt('El token no es para esta aplicación');
  }
  if (typeof carga.exp !== 'number' || carga.exp + tolerancia < ahora) {
    throw new ErrorJwt('El token venció');
  }
  if (typeof carga.nbf === 'number' && carga.nbf - tolerancia > ahora) {
    throw new ErrorJwt('El token todavía no es válido');
  }
  if (typeof carga.iat === 'number' && carga.iat - tolerancia > ahora) {
    throw new ErrorJwt('El token tiene una fecha de emisión futura');
  }
  if (carga.nonce !== opciones.nonce) throw new ErrorJwt('El token no corresponde a este ingreso');
  return carga;
}
