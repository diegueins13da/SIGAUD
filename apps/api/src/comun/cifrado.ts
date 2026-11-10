import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const LONGITUD_VECTOR_BYTES = 12;
const LONGITUD_ETIQUETA_BYTES = 16;

/**
 * Cifrado AES-256-GCM de los secretos que se guardan en la base de datos, como el secreto del
 * doble factor o las contraseñas del correo (03 §9, 08 §4). La clave maestra vive en
 * `sigaud.configuracion.json`, fuera de la base.
 *
 * Cada valor se liga a un **contexto** (por ejemplo, `totp:<usuario>`): un secreto copiado a otra
 * fila no se puede descifrar, porque el contexto no coincide.
 */
export class CifradoServicio {
  constructor(private readonly claveMaestra: Buffer) {
    if (claveMaestra.length !== 32) {
      throw new Error('La clave maestra debe medir 32 bytes');
    }
  }

  /** Devuelve `vector (12) ‖ etiqueta de autenticación (16) ‖ datos cifrados`. */
  cifrar(datos: Buffer, contexto: string): Buffer {
    const vector = randomBytes(LONGITUD_VECTOR_BYTES);
    const cifrador = createCipheriv('aes-256-gcm', this.claveMaestra, vector);
    cifrador.setAAD(Buffer.from(contexto, 'utf8'));
    const cifrados = Buffer.concat([cifrador.update(datos), cifrador.final()]);
    return Buffer.concat([vector, cifrador.getAuthTag(), cifrados]);
  }

  /** Lanza un error si el valor fue alterado o si el contexto no es el mismo con el que se cifró. */
  descifrar(cifrado: Buffer, contexto: string): Buffer {
    if (cifrado.length < LONGITUD_VECTOR_BYTES + LONGITUD_ETIQUETA_BYTES) {
      throw new Error('El valor cifrado está incompleto');
    }
    const vector = cifrado.subarray(0, LONGITUD_VECTOR_BYTES);
    const etiqueta = cifrado.subarray(
      LONGITUD_VECTOR_BYTES,
      LONGITUD_VECTOR_BYTES + LONGITUD_ETIQUETA_BYTES,
    );
    const datos = cifrado.subarray(LONGITUD_VECTOR_BYTES + LONGITUD_ETIQUETA_BYTES);
    const descifrador = createDecipheriv('aes-256-gcm', this.claveMaestra, vector);
    descifrador.setAAD(Buffer.from(contexto, 'utf8'));
    descifrador.setAuthTag(etiqueta);
    return Buffer.concat([descifrador.update(datos), descifrador.final()]);
  }
}
