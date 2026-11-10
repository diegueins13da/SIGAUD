import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { ErrorDeNegocio } from '../../comun/errores.js';
import { validarContrasena, type DatosPersonales } from '../../dominio/politica-contrasena.js';

/** argon2id con m = 64 MB, t = 3, p = 1 (08 §1). */
const OPCIONES_ARGON2 = { memoryCost: 65_536, timeCost: 3, parallelism: 1 } as const;

/** Contraseñas locales: cifrado con argon2id y política de calidad (RF-01, 08 §1). */
@Injectable()
export class ContrasenasServicio {
  /**
   * Hash de una contraseña inventada. Se compara cuando el usuario no existe para que responder a
   * un nombre inexistente tarde lo mismo que responder a uno real y no revele qué cuentas hay.
   */
  private hashFicticio: Promise<string> | undefined;

  cifrar(contrasena: string): Promise<string> {
    return hash(contrasena, OPCIONES_ARGON2);
  }

  /** Verifica una contraseña. Con `hashGuardado` nulo gasta el mismo tiempo y devuelve falso. */
  async verificar(hashGuardado: string | null, contrasena: string): Promise<boolean> {
    if (hashGuardado === null) {
      this.hashFicticio ??= this.cifrar('contrasena-ficticia-para-igualar-tiempos');
      await verify(await this.hashFicticio, contrasena);
      return false;
    }
    try {
      return await verify(hashGuardado, contrasena);
    } catch {
      // Un hash con formato inválido (cuenta externa o dato dañado) nunca autentica.
      return false;
    }
  }

  /** Lanza `CONTRASENA_DEBIL` con los motivos si la contraseña no cumple la política. */
  validarPolitica(contrasena: string, datos: DatosPersonales = {}): void {
    const motivos = validarContrasena(contrasena, datos);
    if (motivos.length > 0) {
      throw new ErrorDeNegocio('CONTRASENA_DEBIL', 'La contraseña no cumple la política', {
        motivos,
      });
    }
  }
}
