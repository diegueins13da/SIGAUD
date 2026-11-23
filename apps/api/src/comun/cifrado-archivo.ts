/* eslint-disable security/detect-non-literal-fs-filename -- las rutas las arma el servicio con su configuración */
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

/**
 * Cifrado de archivos grandes (los respaldos) con una frase de paso: AES-256-GCM por flujo, con la clave derivada de la
 * frase por scrypt. No usa la clave maestra de la instalación a propósito: un respaldo se restaura en un servidor
 * nuevo donde esa clave puede no estar, y quien tenga la frase debe poder abrirlo.
 *
 * Formato: `SIGAUDB1` (8) ‖ sal (16) ‖ vector (12) ‖ datos cifrados ‖ etiqueta de autenticación (16).
 */
const MAGIA = Buffer.from('SIGAUDB1', 'ascii');
const LONGITUD_SAL = 16;
const LONGITUD_VECTOR = 12;
const LONGITUD_ETIQUETA = 16;
const LONGITUD_ENCABEZADO = MAGIA.length + LONGITUD_SAL + LONGITUD_VECTOR;
const PARAMETROS_SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 } as const;

export class ErrorDeFrase extends Error {
  constructor() {
    super('La frase es incorrecta o el archivo está dañado');
    this.name = 'ErrorDeFrase';
  }
}

function derivarClave(frase: string, sal: Buffer): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    scrypt(frase, sal, 32, PARAMETROS_SCRYPT, (error, clave) => {
      if (error) rechazar(error);
      else resolver(clave);
    });
  });
}

/** ¿El archivo empieza con la marca de un respaldo cifrado? */
export async function esArchivoCifrado(ruta: string): Promise<boolean> {
  const archivo = await open(ruta, 'r');
  try {
    const lectura = Buffer.alloc(MAGIA.length);
    const { bytesRead } = await archivo.read(lectura, 0, MAGIA.length, 0);
    return bytesRead === MAGIA.length && lectura.equals(MAGIA);
  } finally {
    await archivo.close();
  }
}

export async function cifrarArchivo(origen: string, destino: string, frase: string): Promise<void> {
  const sal = randomBytes(LONGITUD_SAL);
  const vector = randomBytes(LONGITUD_VECTOR);
  const clave = await derivarClave(frase, sal);
  const cifrador = createCipheriv('aes-256-gcm', clave, vector);
  cifrador.setAAD(MAGIA);
  const salida = createWriteStream(destino, { flags: 'wx', mode: 0o600 });
  try {
    salida.write(Buffer.concat([MAGIA, sal, vector]));
    await pipeline(createReadStream(origen), cifrador, salida, { end: false });
    // El flujo de cifrado ya terminó: solo falta la etiqueta, que se conoce después de `final()`.
    await new Promise<void>((resolver, rechazar) => {
      salida.end(cifrador.getAuthTag(), (error?: Error | null) => {
        if (error) rechazar(error);
        else resolver();
      });
    });
  } catch (error) {
    salida.destroy();
    // Si el archivo ya existía, no es nuestro: no se borra.
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') await rm(destino, { force: true });
    throw error;
  }
}

/** Descifra `origen` en `destino`. Con una frase incorrecta o un archivo alterado lanza `ErrorDeFrase`. */
export async function descifrarArchivo(
  origen: string,
  destino: string,
  frase: string,
): Promise<void> {
  const archivo = await open(origen, 'r');
  let encabezado: Buffer;
  let etiqueta: Buffer;
  let tamano: number;
  try {
    tamano = (await archivo.stat()).size;
    if (tamano < LONGITUD_ENCABEZADO + LONGITUD_ETIQUETA) throw new ErrorDeFrase();
    encabezado = Buffer.alloc(LONGITUD_ENCABEZADO);
    await archivo.read(encabezado, 0, LONGITUD_ENCABEZADO, 0);
    etiqueta = Buffer.alloc(LONGITUD_ETIQUETA);
    await archivo.read(etiqueta, 0, LONGITUD_ETIQUETA, tamano - LONGITUD_ETIQUETA);
  } finally {
    await archivo.close();
  }
  if (!encabezado.subarray(0, MAGIA.length).equals(MAGIA)) throw new ErrorDeFrase();
  const sal = encabezado.subarray(MAGIA.length, MAGIA.length + LONGITUD_SAL);
  const vector = encabezado.subarray(MAGIA.length + LONGITUD_SAL);
  const clave = await derivarClave(frase, sal);
  const descifrador = createDecipheriv('aes-256-gcm', clave, vector);
  descifrador.setAAD(MAGIA);
  descifrador.setAuthTag(etiqueta);
  try {
    await pipeline(
      createReadStream(origen, { start: LONGITUD_ENCABEZADO, end: tamano - LONGITUD_ETIQUETA - 1 }),
      descifrador,
      createWriteStream(destino, { flags: 'wx', mode: 0o600 }),
    );
  } catch (error) {
    await rm(destino, { force: true });
    // La etiqueta no coincide: frase equivocada o archivo alterado.
    if (error instanceof Error && /authenticate|unsupported state/i.test(error.message)) {
      throw new ErrorDeFrase();
    }
    throw error;
  }
}

/** Huella SHA-256 (hexadecimal) de un archivo, leído por flujo. */
export async function huellaDeArchivo(ruta: string): Promise<string> {
  const resumen = createHash('sha256');
  await pipeline(createReadStream(ruta), resumen);
  return resumen.digest('hex');
}
