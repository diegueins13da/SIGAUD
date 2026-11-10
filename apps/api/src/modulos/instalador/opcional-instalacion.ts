import { randomUUID } from 'node:crypto';
import { readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import type { EntradaSmtpInstalacion } from '@sigaud/shared';
import nodemailer from 'nodemailer';
import type { CifradoServicio } from '../../comun/cifrado.js';

export interface ResultadoPrueba {
  readonly ok: boolean;
  readonly mensaje: string;
}

/** Contexto con el que se cifra la contraseña del correo; el administrador la descifra con el mismo. */
export const CONTEXTO_CIFRADO_SMTP = 'configuracion_sistema:smtp';

/** Paso 8: verifica el servidor de correo y, si se indicó una dirección, envía un mensaje de prueba. */
export async function probarSmtp(entrada: EntradaSmtpInstalacion): Promise<ResultadoPrueba> {
  const transporte = nodemailer.createTransport({
    host: entrada.servidor,
    port: entrada.puerto,
    secure: entrada.tls,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
    ...(entrada.usuario !== undefined && entrada.contrasena !== undefined
      ? { auth: { user: entrada.usuario, pass: entrada.contrasena } }
      : {}),
  });
  try {
    await transporte.verify();
    if (entrada.correoPrueba !== undefined) {
      await transporte.sendMail({
        from: entrada.remitente,
        to: entrada.correoPrueba,
        subject: 'SIGAUD: correo de prueba',
        text: 'Este mensaje confirma que SIGAUD puede enviar correos con la configuración indicada.',
      });
      return { ok: true, mensaje: `Correo de prueba enviado a ${entrada.correoPrueba}` };
    }
    return { ok: true, mensaje: 'Conexión con el servidor de correo verificada' };
  } catch (error) {
    return { ok: false, mensaje: error instanceof Error ? error.message : String(error) };
  } finally {
    transporte.close();
  }
}

/** Paso 8: comprueba que la ruta del NAS exista y que el servicio pueda escribir y borrar en ella. */
export function probarAlmacenamiento(raiz: string): ResultadoPrueba {
  /* eslint-disable security/detect-non-literal-fs-filename -- la ruta la indica la persona que instala */
  try {
    if (!statSync(raiz).isDirectory()) return { ok: false, mensaje: 'La ruta no es una carpeta' };
    const archivo = path.join(raiz, `.sigaud-prueba-${randomUUID()}`);
    writeFileSync(archivo, 'sigaud');
    const leido = readFileSync(archivo, 'utf-8');
    unlinkSync(archivo);
    return leido === 'sigaud'
      ? { ok: true, mensaje: 'Se pudo escribir, leer y borrar un archivo de prueba' }
      : { ok: false, mensaje: 'El archivo de prueba se leyó con contenido distinto' };
  } catch (error) {
    return { ok: false, mensaje: error instanceof Error ? error.message : String(error) };
  }
  /* eslint-enable security/detect-non-literal-fs-filename */
}

/** Valor de `configuracion_sistema.smtp` (04 §7); la contraseña se guarda cifrada. */
export function valorConfiguracionSmtp(
  entrada: EntradaSmtpInstalacion,
  cifrado: CifradoServicio,
): Prisma.InputJsonObject {
  return {
    servidor: entrada.servidor,
    puerto: entrada.puerto,
    tls: entrada.tls,
    remitente: entrada.remitente,
    ...(entrada.usuario !== undefined ? { usuario: entrada.usuario } : {}),
    ...(entrada.contrasena !== undefined
      ? {
          contrasenaCifrada: cifrado
            .cifrar(Buffer.from(entrada.contrasena, 'utf-8'), CONTEXTO_CIFRADO_SMTP)
            .toString('base64'),
        }
      : {}),
  };
}
