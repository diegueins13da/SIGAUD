import { Injectable } from '@nestjs/common';
import {
  CLAVES_REGLA_ALERTA,
  type EntradaActualizarReglaAlerta,
  type RespuestaReglaAlerta,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeNegocio, ErrorNoEncontrado, conflictoDeVersion } from '../../comun/errores.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';

/** Reglas de alerta por correo (RF-70): cuándo se avisa, a quién se copia y qué dice el mensaje. */
@Injectable()
export class ReglasAlertaAdminServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
  ) {}

  async listar(): Promise<RespuestaReglaAlerta[]> {
    const filas = await this.prisma.reglaAlerta.findMany();
    const orden = new Map<string, number>(CLAVES_REGLA_ALERTA.map((clave, i) => [clave, i]));
    return filas
      .map((regla) => ({
        clave: regla.clave,
        habilitada: regla.habilitada,
        dias: regla.dias,
        rolesCopia: regla.rolesCopia,
        asuntoPlantilla: regla.asuntoPlantilla,
        cuerpoPlantilla: regla.cuerpoPlantilla,
        version: regla.version,
      }))
      .sort((a, b) => (orden.get(a.clave) ?? 99) - (orden.get(b.clave) ?? 99));
  }

  async actualizar(
    clave: string,
    { version, ...cambios }: EntradaActualizarReglaAlerta,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.reglaAlerta.findUnique({ where: { clave } });
      if (!antes) throw new ErrorNoEncontrado('La regla no existe');
      if (antes.version !== version) throw conflictoDeVersion(antes.version);

      const roles = new Set(
        (await tx.rol.findMany({ select: { clave: true } })).map((r) => r.clave),
      );
      const desconocidos = cambios.rolesCopia.filter((rol) => !roles.has(rol));
      if (desconocidos.length > 0) {
        throw new ErrorDeNegocio('ROL_COPIA_INVALIDO', 'Alguno de los roles con copia no existe', {
          roles: desconocidos,
        });
      }
      const { count } = await tx.reglaAlerta.updateMany({
        where: { clave, version },
        data: { ...cambios, version: { increment: 1 } },
      });
      if (count === 0) throw conflictoDeVersion(antes.version);
      await this.bitacora.registrar(
        {
          accion: 'regla_alerta.actualizada',
          entidad: 'reglas_alerta',
          entidadId: clave,
          antes: {
            habilitada: antes.habilitada,
            dias: antes.dias,
            rolesCopia: antes.rolesCopia,
            asuntoPlantilla: antes.asuntoPlantilla,
            cuerpoPlantilla: antes.cuerpoPlantilla,
          },
          despues: cambios,
          actor,
        },
        tx,
      );
    });
  }
}
