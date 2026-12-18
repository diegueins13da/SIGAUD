import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ClaveRolBase } from '@sigaud/shared';
import type { SesionSolicitud } from '../../comun/actor.js';
import { Reloj } from '../../comun/reloj.js';
import {
  calcularExpiracionAbsoluta,
  debeActualizarActividad,
  evaluarSesion,
} from '../../dominio/sesion.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';

/** Nombre de la cookie de sesión (05 §1). */
export const NOMBRE_COOKIE_SESION = 'sigaud_sesion';

export interface DatosNuevaSesion {
  readonly usuarioId: string;
  readonly ip?: string;
  readonly agenteUsuario?: string;
  /** La persona debe confirmar el doble factor antes de que la sesión sea completa. */
  readonly requiereDobleFactor: boolean;
}

export interface SesionCreada {
  /** Valor de la cookie. Es la única vez que existe en claro: la base de datos guarda su SHA-256. */
  readonly token: string;
  readonly tokenCsrf: string;
}

/** La clave de la base de datos es el SHA-256 del token: un volcado de la tabla no sirve para entrar. */
export function hashDeToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generarToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Sesiones en el servidor (ADR-014, 08 §2): creación, validación, rotación y cierre. */
@Injectable()
export class SesionesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
    private readonly configuracion: ConfiguracionAutenticacionServicio,
  ) {}

  async crear(datos: DatosNuevaSesion): Promise<SesionCreada> {
    const ahora = this.reloj.ahora();
    const token = generarToken();
    const tokenCsrf = generarToken();
    await this.prisma.sesion.create({
      data: {
        id: hashDeToken(token),
        usuarioId: datos.usuarioId,
        expiraEn: calcularExpiracionAbsoluta(ahora),
        ultimaActividadEn: ahora,
        tokenCsrf,
        requiereDobleFactor: datos.requiereDobleFactor,
        // Sin doble factor, la identidad queda confirmada en este mismo instante.
        ...(datos.requiereDobleFactor
          ? {}
          : { dobleFactorVerificadoEn: ahora, reautenticadaEn: ahora }),
        ...(datos.ip !== undefined ? { ip: datos.ip } : {}),
        ...(datos.agenteUsuario !== undefined
          ? { agenteUsuario: datos.agenteUsuario.slice(0, 300) }
          : {}),
      },
    });
    return { token, tokenCsrf };
  }

  /**
   * Busca la sesión de una cookie y la valida: caduca por inactividad o por duración, y se descarta
   * si la cuenta se desactivó. Devuelve `null` si ya no sirve. Actualiza la actividad como mucho
   * una vez por minuto.
   */
  async resolver(token: string): Promise<SesionSolicitud | null> {
    const id = hashDeToken(token);
    const sesion = await this.prisma.sesion.findUnique({
      where: { id },
      include: {
        usuario: {
          include: { rolUsuario: { include: { rol: true } }, dobleRolJefatura: true },
        },
      },
    });
    if (!sesion) return null;

    const ahora = this.reloj.ahora();
    const { inactividadMinutos } = await this.configuracion.obtener();
    const estado = evaluarSesion(sesion, ahora, inactividadMinutos);
    const rol = sesion.usuario.rolUsuario?.rol;
    if (
      estado.startsWith('expirada') ||
      !sesion.usuario.activo ||
      !rol ||
      rol.clave === 'usuario'
    ) {
      await this.prisma.sesion.deleteMany({ where: { id } });
      return null;
    }

    if (debeActualizarActividad(sesion.ultimaActividadEn, ahora)) {
      await this.prisma.sesion.update({ where: { id }, data: { ultimaActividadEn: ahora } });
    }

    return {
      id,
      estado: estado === 'parcial' ? 'parcial' : 'activa',
      tokenCsrf: sesion.tokenCsrf ?? '',
      reautenticadaEn: sesion.reautenticadaEn,
      usuario: {
        id: sesion.usuario.id,
        nombreUsuario: sesion.usuario.nombreUsuario,
        nombreCompleto: sesion.usuario.nombreCompleto,
        correo: sesion.usuario.correo,
      },
      claveRol: rol.clave,
      nombreRol: rol.nombre,
      rolBase: (rol.claveRolBase ?? rol.clave) as ClaveRolBase,
      auditorAdicional: sesion.usuario.dobleRolJefatura !== null,
    };
  }

  /**
   * Cambia el identificador de la sesión (token y CSRF nuevos) conservando sus datos. Se hace al
   * completar el doble factor, que es un cambio de privilegios (08 §2). Si `completarDobleFactor`
   * es verdadero, la sesión pasa a ser completa y queda reautenticada.
   */
  async rotar(idActual: string, completarDobleFactor: boolean): Promise<SesionCreada> {
    const ahora = this.reloj.ahora();
    const token = generarToken();
    const tokenCsrf = generarToken();
    await this.prisma.$transaction(async (transaccion) => {
      const actual = await transaccion.sesion.findUniqueOrThrow({ where: { id: idActual } });
      await transaccion.sesion.create({
        data: {
          id: hashDeToken(token),
          usuarioId: actual.usuarioId,
          expiraEn: actual.expiraEn,
          ip: actual.ip,
          agenteUsuario: actual.agenteUsuario,
          ultimaActividadEn: ahora,
          tokenCsrf,
          requiereDobleFactor: actual.requiereDobleFactor,
          dobleFactorVerificadoEn: completarDobleFactor ? ahora : actual.dobleFactorVerificadoEn,
          reautenticadaEn: completarDobleFactor ? ahora : actual.reautenticadaEn,
        },
      });
      await transaccion.sesion.delete({ where: { id: idActual } });
    });
    return { token, tokenCsrf };
  }

  async marcarReautenticada(id: string): Promise<void> {
    await this.prisma.sesion.update({
      where: { id },
      data: { reautenticadaEn: this.reloj.ahora() },
    });
  }

  async revocar(id: string): Promise<void> {
    await this.prisma.sesion.deleteMany({ where: { id } });
  }

  /** Cierra todas las sesiones de una persona (cambio de contraseña, usuario desactivado, incidente). */
  async revocarTodasDe(usuarioId: string): Promise<number> {
    const { count } = await this.prisma.sesion.deleteMany({ where: { usuarioId } });
    return count;
  }

  /** Elimina las sesiones vencidas por duración; la inactividad se descarta al usarlas. */
  async limpiarVencidas(): Promise<number> {
    const ahora = this.reloj.ahora();
    const { inactividadMinutos } = await this.configuracion.obtener();
    const { count } = await this.prisma.sesion.deleteMany({
      where: {
        OR: [
          { expiraEn: { lte: ahora } },
          { ultimaActividadEn: { lte: new Date(ahora.getTime() - inactividadMinutos * 60_000) } },
        ],
      },
    });
    return count;
  }
}
