import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CifradoServicio } from '../../comun/cifrado.js';
import { Reloj } from '../../comun/reloj.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { CONTEXTO_CIFRADO_SMTP } from '../instalador/opcional-instalacion.js';
import type { OpcionesSmtp } from './transporte-correo.js';

/** Valor de `configuracion_sistema.smtp` (04 §7): la contraseña va cifrada. */
const esquemaSmtpGuardado = z.object({
  servidor: z.string().min(1),
  puerto: z.number().int(),
  tls: z.boolean().default(false),
  remitente: z.string().min(1),
  usuario: z.string().optional(),
  contrasenaCifrada: z.string().optional(),
});

/** Cuánto se reutiliza la configuración leída antes de volver a consultar la base de datos. */
const VIGENCIA_CACHE_SEGUNDOS = 30;

/**
 * Lee el SMTP que guarda el Administrador (RF-102). Lo comparten el envío real de correos y la pantalla de
 * administración, que invalida la copia en memoria al guardar para que el cambio rija de inmediato.
 */
@Injectable()
export class ConfiguracionCorreoServicio {
  private cache: { valor: OpcionesSmtp | undefined; huella: string; hasta: number } | undefined;

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly cifrado: CifradoServicio,
    private readonly reloj: Reloj,
  ) {}

  /** Opciones listas para conectar; `undefined` si todavía no hay servidor configurado. */
  async obtener(): Promise<{ opciones: OpcionesSmtp; huella: string } | undefined> {
    const ahora = this.reloj.ahora().getTime();
    if (!this.cache || this.cache.hasta <= ahora) {
      const fila = await this.prisma.configuracionSistema.findUnique({ where: { clave: 'smtp' } });
      const valor = this.interpretar(fila?.valor);
      this.cache = {
        valor,
        huella: fila ? fila.actualizadoEn.toISOString() : '',
        hasta: ahora + VIGENCIA_CACHE_SEGUNDOS * 1000,
      };
    }
    return this.cache.valor ? { opciones: this.cache.valor, huella: this.cache.huella } : undefined;
  }

  /** Lo guardado tal como se muestra al Administrador, sin la contraseña. */
  async resumen(): Promise<{
    configurado: boolean;
    servidor: string;
    puerto: number;
    tls: boolean;
    usuario: string | null;
    tieneContrasena: boolean;
    remitente: string;
  }> {
    const fila = await this.prisma.configuracionSistema.findUnique({ where: { clave: 'smtp' } });
    const analizado = esquemaSmtpGuardado.safeParse(fila?.valor);
    if (!analizado.success) {
      return {
        configurado: false,
        servidor: '',
        puerto: 587,
        tls: false,
        usuario: null,
        tieneContrasena: false,
        remitente: '',
      };
    }
    const valor = analizado.data;
    return {
      configurado: true,
      servidor: valor.servidor,
      puerto: valor.puerto,
      tls: valor.tls,
      usuario: valor.usuario ?? null,
      tieneContrasena: valor.contrasenaCifrada !== undefined,
      remitente: valor.remitente,
    };
  }

  /** La contraseña guardada, descifrada; solo para volver a probar la conexión sin pedirla de nuevo. */
  async contrasenaGuardada(): Promise<string | undefined> {
    const fila = await this.prisma.configuracionSistema.findUnique({ where: { clave: 'smtp' } });
    const analizado = esquemaSmtpGuardado.safeParse(fila?.valor);
    if (!analizado.success || analizado.data.contrasenaCifrada === undefined) return undefined;
    return this.descifrar(analizado.data.contrasenaCifrada);
  }

  invalidar(): void {
    this.cache = undefined;
  }

  private interpretar(valor: unknown): OpcionesSmtp | undefined {
    const analizado = esquemaSmtpGuardado.safeParse(valor);
    if (!analizado.success) return undefined;
    const datos = analizado.data;
    const contrasena =
      datos.contrasenaCifrada === undefined ? undefined : this.descifrar(datos.contrasenaCifrada);
    return {
      servidor: datos.servidor,
      puerto: datos.puerto,
      tls: datos.tls,
      remitente: datos.remitente,
      ...(datos.usuario !== undefined ? { usuario: datos.usuario } : {}),
      ...(contrasena !== undefined ? { contrasena } : {}),
    };
  }

  private descifrar(valor: string): string {
    return this.cifrado
      .descifrar(Buffer.from(valor, 'base64'), CONTEXTO_CIFRADO_SMTP)
      .toString('utf-8');
  }
}
