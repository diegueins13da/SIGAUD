import { Injectable, Inject } from '@nestjs/common';
import type {
  EntradaCertificarRevisionAcceso,
  RespuestaRevisionAcceso,
  RespuestaRevisionPendiente,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeNegocio } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { estaInactivo, periodoDe } from '../../dominio/trimestral.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';

const CLAVE_ADMINISTRADOR = 'administrador';

/**
 * Revisión trimestral de accesos (RF-101, F-12, SoD-6): la Jefatura de Auditoría decide, persona por persona, si el
 * acceso se mantiene o se revoca, y al certificar los revocados se desactivan. Queda el registro de quién certificó,
 * cuándo y cuántos accesos se mantuvieron y cuántos se revocaron. La certifica la Jefatura y no el Administrador, que
 * es quien otorga los accesos.
 */
@Injectable()
export class RevisionAccesosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private hoy(): string {
    return formatearFechaNegocio(
      fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
    );
  }

  /** Las cuentas activas que hay que decidir este trimestre. */
  async pendiente(): Promise<RespuestaRevisionPendiente> {
    const hoy = this.hoy();
    const periodo = periodoDe(hoy);
    const [certificada, usuarios] = await Promise.all([
      this.prisma.revisionAcceso.findFirst({ where: { periodo }, select: { id: true } }),
      this.prisma.usuario.findMany({
        where: { activo: true },
        orderBy: { nombreCompleto: 'asc' },
        include: { rolUsuario: { include: { rol: true } }, secretoDobleFactor: true },
      }),
    ]);
    return {
      periodo,
      certificada: certificada !== null,
      usuarios: usuarios.map((usuario) => {
        const ultimoIngreso = usuario.ultimoIngresoEn
          ? formatearFechaNegocio(usuario.ultimoIngresoEn)
          : null;
        return {
          id: usuario.id,
          nombreUsuario: usuario.nombreUsuario,
          nombreCompleto: usuario.nombreCompleto,
          rol: usuario.rolUsuario?.rol.clave ?? '',
          nombreRol: usuario.rolUsuario?.rol.nombre ?? '',
          origen: usuario.origenAutenticacion,
          dobleFactor: usuario.secretoDobleFactor?.confirmadoEn != null,
          ultimoIngresoEn: usuario.ultimoIngresoEn?.toISOString() ?? null,
          inactivo: estaInactivo(ultimoIngreso, hoy),
        };
      }),
    };
  }

  async listar(): Promise<RespuestaRevisionAcceso[]> {
    const revisiones = await this.prisma.revisionAcceso.findMany({
      orderBy: { certificadoEn: 'desc' },
      take: 40,
      include: { detalles: { where: { decision: 'revocar' }, include: { usuario: true } } },
    });
    const personas = await this.prisma.usuario.findMany({
      where: { id: { in: [...new Set(revisiones.map((r) => r.certificadoPor))] } },
      select: { id: true, nombreCompleto: true },
    });
    const nombres = new Map(personas.map((p) => [p.id, p.nombreCompleto]));
    return revisiones.map((revision) => ({
      id: revision.id,
      periodo: revision.periodo,
      certificadoPor: nombres.get(revision.certificadoPor) ?? '—',
      certificadoEn: revision.certificadoEn.toISOString(),
      mantenidos: revision.mantenidos,
      revocados: revision.revocados,
      revocadas: revision.detalles.map((d) => ({
        nombreUsuario: d.usuario.nombreUsuario,
        nombreCompleto: d.usuario.nombreCompleto,
      })),
    }));
  }

  /** Certifica la revisión del trimestre: toda cuenta activa tiene su decisión y los revocados se desactivan. */
  async certificar(actor: Actor, entrada: EntradaCertificarRevisionAcceso): Promise<string> {
    const periodo = periodoDe(this.hoy());
    return this.prisma.$transaction(async (tx) => {
      if (await tx.revisionAcceso.findFirst({ where: { periodo }, select: { id: true } })) {
        throw new ErrorDeNegocio(
          'REVISION_YA_CERTIFICADA',
          'La revisión de este trimestre ya se certificó',
        );
      }
      const activos = await tx.usuario.findMany({
        where: { activo: true },
        include: { rolUsuario: { include: { rol: true } } },
      });
      const decisiones = new Map(entrada.detalles.map((d) => [d.usuarioId, d.decision]));
      const sinDecidir = activos.filter((usuario) => !decisiones.has(usuario.id));
      const desconocidos = [...decisiones.keys()].filter((id) => !activos.some((u) => u.id === id));
      if (
        sinDecidir.length > 0 ||
        desconocidos.length > 0 ||
        decisiones.size !== entrada.detalles.length
      ) {
        throw new ErrorDeNegocio(
          'REVISION_INCOMPLETA',
          'Decida sobre todas las cuentas activas, una sola vez cada una',
          {
            sinDecidir: sinDecidir.map((u) => u.nombreUsuario),
          },
        );
      }
      const revocados = activos.filter((usuario) => decisiones.get(usuario.id) === 'revocar');
      if (revocados.some((usuario) => usuario.id === actor.usuarioId)) {
        throw new ErrorDeNegocio('ACCION_SOBRE_SI_MISMO', 'No puede revocar su propio acceso');
      }
      const esAdministrador = (u: (typeof activos)[number]): boolean =>
        u.rolUsuario?.rol.clave === CLAVE_ADMINISTRADOR ||
        u.rolUsuario?.rol.claveRolBase === CLAVE_ADMINISTRADOR;
      const administradores = activos.filter(esAdministrador).length;
      const administradoresRevocados = revocados.filter(esAdministrador).length;
      if (administradoresRevocados > 0 && administradoresRevocados >= administradores) {
        throw new ErrorDeNegocio(
          'ULTIMO_ADMINISTRADOR',
          'Debe quedar al menos un Administrador activo',
        );
      }

      const revision = await tx.revisionAcceso.create({
        data: {
          periodo,
          certificadoPor: actor.usuarioId,
          mantenidos: activos.length - revocados.length,
          revocados: revocados.length,
          detalles: {
            create: entrada.detalles.map((d) => ({ usuarioId: d.usuarioId, decision: d.decision })),
          },
        },
      });
      for (const usuario of revocados) {
        await tx.usuario.update({
          where: { id: usuario.id },
          data: { activo: false, actualizadoPor: actor.usuarioId, version: { increment: 1 } },
        });
        await tx.sesion.deleteMany({ where: { usuarioId: usuario.id } });
        await this.bitacora.registrar(
          {
            accion: 'usuario.acceso_revocado',
            entidad: 'usuarios',
            entidadId: usuario.id,
            antes: { activo: true },
            despues: { activo: false, motivo: `Revisión de accesos ${periodo}` },
            actor,
          },
          tx,
        );
      }
      await this.bitacora.registrar(
        {
          accion: 'revision_acceso.certificada',
          entidad: 'revisiones_acceso',
          entidadId: revision.id,
          despues: { periodo, mantenidos: revision.mantenidos, revocados: revision.revocados },
          actor,
        },
        tx,
      );
      return revision.id;
    });
  }
}
