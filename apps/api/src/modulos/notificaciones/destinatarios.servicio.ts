import { Inject, Injectable } from '@nestjs/common';
import { fechaDeNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';

/** Quita los repetidos sin distinguir mayúsculas: una misma dirección no recibe dos veces el mismo correo. */
export function sinRepetidos(correos: readonly string[]): string[] {
  const vistos = new Map<string, string>();
  for (const correo of correos) {
    const limpio = correo.trim();
    if (limpio !== '' && !vistos.has(limpio.toLowerCase()))
      vistos.set(limpio.toLowerCase(), limpio);
  }
  return [...vistos.values()];
}

/**
 * A quién se le escribe (RF-70): los responsables vigentes de un cargo (su titular y sus suplentes), las personas
 * con ciertos roles y personas concretas. Siempre devuelve direcciones, sin repetidos y sin cuentas inactivas.
 */
@Injectable()
export class DestinatariosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  /**
   * Los responsables vigentes del cargo (CA-10.1): el titular, con el correo que quedó registrado en el cargo
   * (tenga o no cuenta en SIGAUD). Durante una suplencia, el aviso va a quien suple, con copia al titular.
   */
  async responsablesDeCargo(
    cargoId: string,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<{ para: string[]; copia: string[] }> {
    const hoy = fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria);
    const [titulares, suplencias] = await Promise.all([
      cliente.titularCargo.findMany({
        where: { cargoId, desde: { lte: hoy }, OR: [{ hasta: null }, { hasta: { gte: hoy } }] },
        select: { correoTitular: true },
      }),
      cliente.suplencia.findMany({
        where: { cargoId, desde: { lte: hoy }, hasta: { gte: hoy }, terminadaEn: null },
        select: { correo: true },
      }),
    ]);
    const deTitulares = sinRepetidos(titulares.map((titular) => titular.correoTitular));
    const deSuplentes = sinRepetidos(suplencias.map((suplencia) => suplencia.correo));
    return deSuplentes.length === 0
      ? { para: deTitulares, copia: [] }
      : { para: deSuplentes, copia: deTitulares };
  }

  /** Las personas activas con alguno de esos roles (una clave de rol base o de un rol propio de la cooperativa). */
  async porRoles(
    roles: readonly string[],
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<string[]> {
    if (roles.length === 0) return [];
    const usuarios = await cliente.usuario.findMany({
      where: {
        activo: true,
        correo: { not: null },
        rolUsuario: {
          rol: { OR: [{ claveRolBase: { in: [...roles] } }, { clave: { in: [...roles] } }] },
        },
      },
      select: { correo: true },
    });
    return sinRepetidos(usuarios.flatMap((usuario) => (usuario.correo ? [usuario.correo] : [])));
  }

  /** Personas concretas, por su identificador; ignora los vacíos, las cuentas inactivas y las que no tienen correo. */
  async deUsuarios(
    ids: readonly (string | null | undefined)[],
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<string[]> {
    const validos = ids.flatMap((id) => (id ? [id] : []));
    if (validos.length === 0) return [];
    const usuarios = await cliente.usuario.findMany({
      where: { id: { in: validos }, activo: true, correo: { not: null } },
      select: { correo: true },
    });
    return sinRepetidos(usuarios.flatMap((usuario) => (usuario.correo ? [usuario.correo] : [])));
  }
}
