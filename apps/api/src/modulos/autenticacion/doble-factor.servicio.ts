import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { CifradoServicio } from '../../comun/cifrado.js';
import { ErrorDeConflicto } from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/** Cantidad de códigos de recuperación que se entregan al activar el doble factor (08 §1). */
export const CANTIDAD_CODIGOS_RECUPERACION = 10;
const EMISOR_TOTP = 'SIGAUD';
/** Sin letras ni números que se confunden entre sí (0/O, 1/I). */
const ALFABETO_CODIGOS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Tolerancia de reloj entre el servidor y el teléfono: un paso de 30 segundos hacia cada lado. */
const TOLERANCIA_RELOJ_SEGUNDOS = 30;
const PASO_TOTP_SEGUNDOS = 30;

export interface ResultadoVerificacion {
  readonly valido: boolean;
  readonly tipo?: 'totp' | 'recuperacion';
  /** Códigos de recuperación que quedan, cuando se usó uno. */
  readonly codigosRestantes?: number;
}

export interface InscripcionDobleFactor {
  /** Secreto en base32, para quien prefiere escribirlo en lugar de escanear el QR. */
  readonly secreto: string;
  /** URI `otpauth://` que la interfaz convierte en un código QR. */
  readonly uriOtpauth: string;
}

function normalizarCodigoRecuperacion(codigo: string): string {
  return codigo.replace(/[\s-]/g, '').toUpperCase();
}

function hashDeCodigo(codigoNormalizado: string): string {
  return createHash('sha256').update(codigoNormalizado).digest('hex');
}

/** Genera un código de 16 caracteres (80 bits) con el formato `XXXX-XXXX-XXXX-XXXX`. */
function generarCodigoRecuperacion(): string {
  const bytes = randomBytes(16);
  const caracteres = [...bytes].map((byte) =>
    ALFABETO_CODIGOS.charAt(byte % ALFABETO_CODIGOS.length),
  );
  return [0, 4, 8, 12].map((inicio) => caracteres.slice(inicio, inicio + 4).join('')).join('-');
}

/**
 * Doble factor con TOTP (RFC 6238) y códigos de recuperación (RF-01, 08 §1). El secreto se guarda
 * cifrado con AES-256-GCM y cada código solo se acepta una vez.
 */
@Injectable()
export class DobleFactorServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly cifrado: CifradoServicio,
    private readonly reloj: Reloj,
  ) {}

  async estaInscrito(usuarioId: string): Promise<boolean> {
    const secreto = await this.prisma.secretoDobleFactor.findUnique({ where: { usuarioId } });
    return secreto?.confirmadoEn != null;
  }

  /**
   * Genera un secreto nuevo y lo deja pendiente de confirmación. Si la persona ya tenía uno sin
   * confirmar, lo reemplaza. Falla si el doble factor ya está activo.
   */
  async inscribir(usuarioId: string, nombreUsuario: string): Promise<InscripcionDobleFactor> {
    if (await this.estaInscrito(usuarioId)) {
      throw new ErrorDeConflicto('DUPLICADO', 'El doble factor ya está activo en esta cuenta');
    }
    const secreto = generateSecret();
    const secretoCifrado = this.cifrado.cifrar(Buffer.from(secreto, 'utf8'), `totp:${usuarioId}`);
    await this.prisma.secretoDobleFactor.upsert({
      where: { usuarioId },
      create: { usuarioId, secretoCifrado: new Uint8Array(secretoCifrado) },
      update: {
        secretoCifrado: new Uint8Array(secretoCifrado),
        codigosRecuperacionHash: [],
        confirmadoEn: null,
        ultimoPasoUsado: null,
      },
    });
    return {
      secreto,
      uriOtpauth: generateURI({ issuer: EMISOR_TOTP, label: nombreUsuario, secret: secreto }),
    };
  }

  /**
   * Confirma la inscripción con el primer código de la aplicación. Devuelve los códigos de
   * recuperación en claro **una sola vez**; en la base de datos queda solo su hash.
   */
  async confirmar(usuarioId: string, codigo: string): Promise<string[] | null> {
    const fila = await this.prisma.secretoDobleFactor.findUnique({ where: { usuarioId } });
    if (fila?.confirmadoEn !== null) return null;

    const paso = this.verificarTotp(usuarioId, fila.secretoCifrado, codigo, fila.ultimoPasoUsado);
    if (paso === null) return null;

    const codigos = Array.from(
      { length: CANTIDAD_CODIGOS_RECUPERACION },
      generarCodigoRecuperacion,
    );
    await this.prisma.secretoDobleFactor.update({
      where: { usuarioId },
      data: {
        confirmadoEn: this.reloj.ahora(),
        ultimoPasoUsado: paso,
        codigosRecuperacionHash: codigos.map((c) => hashDeCodigo(normalizarCodigoRecuperacion(c))),
      },
    });
    return codigos;
  }

  /** Verifica un código TOTP de seis dígitos o un código de recuperación (que se consume). */
  async verificar(usuarioId: string, codigo: string): Promise<ResultadoVerificacion> {
    const fila = await this.prisma.secretoDobleFactor.findUnique({ where: { usuarioId } });
    if (!fila?.confirmadoEn) return { valido: false };

    const sinEspacios = codigo.replace(/\s/g, '');
    if (/^\d{6}$/.test(sinEspacios)) {
      const paso = this.verificarTotp(
        usuarioId,
        fila.secretoCifrado,
        sinEspacios,
        fila.ultimoPasoUsado,
      );
      if (paso === null) return { valido: false };
      // La condición evita que dos peticiones simultáneas acepten el mismo código.
      const { count } = await this.prisma.secretoDobleFactor.updateMany({
        where: {
          usuarioId,
          OR: [{ ultimoPasoUsado: null }, { ultimoPasoUsado: { lt: paso } }],
        },
        data: { ultimoPasoUsado: paso },
      });
      return count === 1 ? { valido: true, tipo: 'totp' } : { valido: false };
    }

    const hashRecibido = hashDeCodigo(normalizarCodigoRecuperacion(codigo));
    if (!fila.codigosRecuperacionHash.includes(hashRecibido)) return { valido: false };
    const restantes = fila.codigosRecuperacionHash.filter((hash) => hash !== hashRecibido);
    // Solo gana quien encuentra el arreglo sin cambios: así un código no se usa dos veces a la vez.
    const { count } = await this.prisma.secretoDobleFactor.updateMany({
      where: { usuarioId, codigosRecuperacionHash: { equals: fila.codigosRecuperacionHash } },
      data: { codigosRecuperacionHash: restantes },
    });
    return count === 1
      ? { valido: true, tipo: 'recuperacion', codigosRestantes: restantes.length }
      : { valido: false };
  }

  /** El Administrador restablece el doble factor de una persona que perdió su teléfono y sus códigos. */
  async restablecer(usuarioId: string): Promise<void> {
    await this.prisma.secretoDobleFactor.deleteMany({ where: { usuarioId } });
  }

  /** Devuelve el paso de 30 segundos en que el código es válido, o `null` si no lo es o ya se usó. */
  private verificarTotp(
    usuarioId: string,
    secretoCifrado: Uint8Array,
    codigo: string,
    ultimoPasoUsado: bigint | null,
  ): bigint | null {
    const secreto = this.cifrado
      .descifrar(Buffer.from(secretoCifrado), `totp:${usuarioId}`)
      .toString('utf8');
    const ahoraSegundos = Math.floor(this.reloj.ahora().getTime() / 1000);
    const resultado = verifySync({
      secret: secreto,
      token: codigo,
      epoch: ahoraSegundos,
      epochTolerance: TOLERANCIA_RELOJ_SEGUNDOS,
      ...(ultimoPasoUsado !== null ? { afterTimeStep: Number(ultimoPasoUsado) } : {}),
    });
    if (!resultado.valid) return null;
    // `delta` indica cuántos pasos de 30 segundos se desvió el código respecto al momento actual.
    return BigInt(Math.floor(ahoraSegundos / PASO_TOTP_SEGUNDOS) + resultado.delta);
  }
}
