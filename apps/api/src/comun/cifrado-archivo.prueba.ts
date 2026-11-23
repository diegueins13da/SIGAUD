/* eslint-disable security/detect-non-literal-fs-filename -- carpetas temporales de la propia prueba */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cifrarArchivo,
  descifrarArchivo,
  ErrorDeFrase,
  esArchivoCifrado,
  huellaDeArchivo,
} from './cifrado-archivo.js';

let carpeta: string;
const FRASE = 'una frase larga y secreta';

beforeAll(async () => {
  carpeta = await mkdtemp(path.join(tmpdir(), 'sigaud-prueba-cifrado-'));
});
afterAll(async () => {
  await rm(carpeta, { recursive: true, force: true });
});

describe('cifrado de archivos con frase', () => {
  it('cifra y descifra devolviendo exactamente los mismos bytes', async () => {
    const original = path.join(carpeta, 'original.bin');
    // Más de un bloque de lectura (64 KiB) para recorrer el flujo en varios trozos.
    const contenido = Buffer.alloc(300_000);
    for (let i = 0; i < contenido.length; i++) contenido[i] = (i * 31) % 251;
    await writeFile(original, contenido);

    const cifrado = path.join(carpeta, 'original.cifrado');
    await cifrarArchivo(original, cifrado, FRASE);
    expect(await esArchivoCifrado(cifrado)).toBe(true);
    expect(await esArchivoCifrado(original)).toBe(false);
    expect((await readFile(cifrado)).includes(contenido.subarray(1000, 1100))).toBe(false);

    const recuperado = path.join(carpeta, 'recuperado.bin');
    await descifrarArchivo(cifrado, recuperado, FRASE);
    expect((await readFile(recuperado)).equals(contenido)).toBe(true);
    expect(await huellaDeArchivo(recuperado)).toBe(await huellaDeArchivo(original));
  });

  it('con otra frase falla y no deja un archivo a medias', async () => {
    const original = path.join(carpeta, 'a.bin');
    await writeFile(original, 'datos de la cooperativa');
    const cifrado = path.join(carpeta, 'a.cifrado');
    await cifrarArchivo(original, cifrado, FRASE);

    const salida = path.join(carpeta, 'a.salida');
    await expect(descifrarArchivo(cifrado, salida, 'otra frase distinta')).rejects.toBeInstanceOf(
      ErrorDeFrase,
    );
    await expect(readFile(salida)).rejects.toThrow();
  });

  it('detecta un archivo alterado', async () => {
    const original = path.join(carpeta, 'b.bin');
    await writeFile(original, Buffer.alloc(5000, 7));
    const cifrado = path.join(carpeta, 'b.cifrado');
    await cifrarArchivo(original, cifrado, FRASE);

    const bytes = await readFile(cifrado);
    bytes[bytes.length - 40] = (bytes[bytes.length - 40] ?? 0) ^ 0xff;
    await writeFile(cifrado, bytes);
    await expect(
      descifrarArchivo(cifrado, path.join(carpeta, 'b.salida'), FRASE),
    ).rejects.toBeInstanceOf(ErrorDeFrase);
  });

  it('rechaza un archivo que no es un respaldo cifrado', async () => {
    const simple = path.join(carpeta, 'c.txt');
    await writeFile(simple, 'esto no está cifrado, pero es largo para pasar el tamaño mínimo');
    await expect(
      descifrarArchivo(simple, path.join(carpeta, 'c.salida'), FRASE),
    ).rejects.toBeInstanceOf(ErrorDeFrase);
  });

  it('no sobrescribe un archivo de destino que ya existe', async () => {
    const original = path.join(carpeta, 'd.bin');
    await writeFile(original, 'x');
    const destino = path.join(carpeta, 'd.cifrado');
    await writeFile(destino, 'ya existía');
    await expect(cifrarArchivo(original, destino, FRASE)).rejects.toThrow();
    expect(await readFile(destino, 'utf-8')).toBe('ya existía');
  });
});
