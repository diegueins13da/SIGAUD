import { createHmac, createSign, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ErrorJwt, verificarJwtRs256, type ClaveJwk } from './jwt.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otra = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = (clave: typeof publicKey, kid: string): ClaveJwk => ({
  ...clave.export({ format: 'jwk' }),
  kid,
});
const CLAVES = [jwk(publicKey, 'k1')];
const AHORA = new Date('2026-11-23T15:00:00Z');
const segundos = Math.floor(AHORA.getTime() / 1000);
const EMISOR = 'https://login.microsoftonline.com/tenant-1/v2.0';

const b64 = (objeto: object): string => Buffer.from(JSON.stringify(objeto)).toString('base64url');

function firmar(
  carga: object,
  {
    alg = 'RS256',
    kid = 'k1',
    clave = privateKey,
  }: { alg?: string; kid?: string; clave?: typeof privateKey } = {},
): string {
  const cuerpo = `${b64({ alg, kid, typ: 'JWT' })}.${b64(carga)}`;
  const firma = createSign('RSA-SHA256').update(cuerpo).sign(clave).toString('base64url');
  return `${cuerpo}.${firma}`;
}

const cargaValida = {
  iss: EMISOR,
  aud: 'cliente-1',
  exp: segundos + 3600,
  iat: segundos - 10,
  nbf: segundos - 10,
  nonce: 'n-1',
  oid: 'persona-1',
};
const opciones = { emisor: EMISOR, audiencia: 'cliente-1', nonce: 'n-1', ahora: AHORA };

describe('verificarJwtRs256', () => {
  it('acepta un token bien firmado, con su emisor, audiencia, vigencia y nonce', () => {
    expect(verificarJwtRs256(firmar(cargaValida), CLAVES, opciones)).toMatchObject({
      oid: 'persona-1',
    });
    // La audiencia también puede ser una lista.
    expect(
      verificarJwtRs256(firmar({ ...cargaValida, aud: ['otra', 'cliente-1'] }), CLAVES, opciones),
    ).toBeTruthy();
  });

  it('rechaza una firma de otra clave y un contenido alterado', () => {
    expect(() =>
      verificarJwtRs256(firmar(cargaValida, { clave: otra.privateKey }), CLAVES, opciones),
    ).toThrow(/firma/);
    const [cabecera, , firma] = firmar(cargaValida).split('.');
    const alterado = `${cabecera ?? ''}.${b64({ ...cargaValida, oid: 'otra-persona' })}.${firma ?? ''}`;
    expect(() => verificarJwtRs256(alterado, CLAVES, opciones)).toThrow(/firma/);
  });

  it('solo acepta RS256: ni «none» ni algoritmos simétricos firmados con la clave pública', () => {
    const sinFirma = `${b64({ alg: 'none', kid: 'k1' })}.${b64(cargaValida)}.`;
    expect(() => verificarJwtRs256(sinFirma, CLAVES, opciones)).toThrow(ErrorJwt);
    const cuerpo = `${b64({ alg: 'HS256', kid: 'k1' })}.${b64(cargaValida)}`;
    const hmac = createHmac('sha256', publicKey.export({ format: 'pem', type: 'spki' }))
      .update(cuerpo)
      .digest('base64url');
    expect(() => verificarJwtRs256(`${cuerpo}.${hmac}`, CLAVES, opciones)).toThrow(/RS256/);
  });

  it('rechaza una clave desconocida y un token mal formado', () => {
    expect(() =>
      verificarJwtRs256(firmar(cargaValida, { kid: 'desconocida' }), CLAVES, opciones),
    ).toThrow(/clave/);
    expect(() => verificarJwtRs256('a.b', CLAVES, opciones)).toThrow(/bien formado/);
    expect(() => verificarJwtRs256('a.b.c', CLAVES, opciones)).toThrow(ErrorJwt);
  });

  it.each([
    ['otro emisor', { iss: 'https://otro.test' }, /emisor/],
    ['otra audiencia', { aud: 'otro-cliente' }, /esta aplicación/],
    ['vencido', { exp: segundos - 600 }, /venció/],
    ['todavía no válido', { nbf: segundos + 600 }, /todavía/],
    ['emitido en el futuro', { iat: segundos + 600 }, /futura/],
    ['otro nonce', { nonce: 'n-2' }, /este ingreso/],
  ])('rechaza un token %s', (_nombre, cambio, mensaje) => {
    expect(() =>
      verificarJwtRs256(firmar({ ...cargaValida, ...cambio }), CLAVES, opciones),
    ).toThrow(mensaje);
  });

  it('tolera un minuto de diferencia entre relojes', () => {
    expect(
      verificarJwtRs256(firmar({ ...cargaValida, exp: segundos - 30 }), CLAVES, opciones),
    ).toBeTruthy();
  });
});
