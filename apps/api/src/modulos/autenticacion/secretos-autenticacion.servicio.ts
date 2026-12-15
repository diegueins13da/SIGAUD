import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { CifradoServicio } from '../../comun/cifrado.js';
import type { ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

const CLAVE = 'autenticacion_secretos';
const CONTEXTO_CIFRADO = 'configuracion_sistema:autenticacion_secretos';

const esquemaGuardado = z.object({
  ldapContrasenaCifrada: z.string().optional(),
});

export interface SecretosDeAutenticacion {
  /** Contraseña de la cuenta de servicio con la que SIGAUD busca a las personas en el directorio. */
  readonly ldapContrasena?: string;
}

/**
 * Los secretos de la autenticación externa (08 §4): se guardan cifrados con la clave maestra, ligados a su contexto, y
 * nunca se devuelven por la API; la pantalla solo sabe si hay uno guardado.
 */
@Injectable()
export class SecretosAutenticacionServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly cifrado: CifradoServicio,
  ) {}

  private async leer(cliente: ClienteBaseDatos): Promise<z.infer<typeof esquemaGuardado>> {
    const fila = await cliente.configuracionSistema.findUnique({ where: { clave: CLAVE } });
    const analizado = esquemaGuardado.safeParse(fila?.valor);
    return analizado.success ? analizado.data : {};
  }

  async obtener(): Promise<SecretosDeAutenticacion> {
    const guardado = await this.leer(this.prisma);
    const ldapContrasena =
      guardado.ldapContrasenaCifrada === undefined
        ? undefined
        : this.cifrado
            .descifrar(Buffer.from(guardado.ldapContrasenaCifrada, 'base64'), CONTEXTO_CIFRADO)
            .toString('utf-8');
    return ldapContrasena !== undefined ? { ldapContrasena } : {};
  }

  async resumen(): Promise<{ ldapTieneContrasena: boolean }> {
    const guardado = await this.leer(this.prisma);
    return { ldapTieneContrasena: guardado.ldapContrasenaCifrada !== undefined };
  }

  /** Cambia solo el secreto que llega; los demás se conservan. Un texto vacío lo borra. */
  async guardar(
    cliente: ClienteBaseDatos,
    cambios: { ldapContrasena?: string | undefined },
    actorId: string,
  ): Promise<void> {
    const actual = await this.leer(cliente);
    const cifrar = (valor: string): string =>
      this.cifrado.cifrar(Buffer.from(valor, 'utf-8'), CONTEXTO_CIFRADO).toString('base64');
    const siguiente = { ...actual };
    if (cambios.ldapContrasena !== undefined) {
      if (cambios.ldapContrasena === '') delete siguiente.ldapContrasenaCifrada;
      else siguiente.ldapContrasenaCifrada = cifrar(cambios.ldapContrasena);
    }
    const valor = siguiente as Prisma.InputJsonObject;
    await cliente.configuracionSistema.upsert({
      where: { clave: CLAVE },
      create: { clave: CLAVE, valor, cifrado: true, actualizadoPor: actorId },
      update: { valor, cifrado: true, actualizadoPor: actorId },
    });
  }
}
