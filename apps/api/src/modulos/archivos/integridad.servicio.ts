import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Actor } from '../../comun/actor.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';
import { AlmacenamientoServicio } from './almacenamiento.servicio.js';

export const NOMBRE_TRABAJO_INTEGRIDAD = 'archivos.integridad';
/** Cada semana, el domingo a las 03:00 (03 §5, «semanal»). */
const CRON_SEMANAL = '0 3 * * 0';
/** Cuántas evidencias del NAS se revisan en cada corrida: una muestra al azar, no todo el archivo. */
export const TAMANO_MUESTRA_INTEGRIDAD = 50;

/** Quien ejecuta la verificación automática: no es una persona, como en los informes trimestrales. */
const ACTOR_DEL_SISTEMA: Actor = {
  usuarioId: '00000000-0000-0000-0000-000000000000',
  nombreCompleto: 'SIGAUD (automático)',
  claveRol: 'administrador',
  rolBase: 'administrador',
};

export interface ResumenIntegridad {
  readonly revisados: number;
  readonly alterados: number;
}

/**
 * Verificación periódica de integridad de las evidencias guardadas en el NAS (RF-46, 03 §5): recalcula la huella
 * SHA-256 de una muestra al azar y, si no coincide con la registrada al guardar, lo deja en la bitácora y avisa al
 * Administrador. El archivo no se modifica ni se borra: solo se registra.
 */
@Injectable()
export class IntegridadArchivosServicio implements OnModuleInit {
  private readonly registro = new Logger(IntegridadArchivosServicio.name);

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly almacenamiento: AlmacenamientoServicio,
    private readonly avisos: AvisosServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly trabajos: TrabajosServicio,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_INTEGRIDAD,
      cron: CRON_SEMANAL,
      manejador: async () => {
        const resumen = await this.verificarMuestra();
        this.registro.log(`Integridad de evidencias: ${JSON.stringify(resumen)}`);
      },
    });
  }

  /** Revisa una muestra de archivos del NAS que siguen vinculados a una evidencia no eliminada. */
  async verificarMuestra(): Promise<ResumenIntegridad> {
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT a.id FROM archivos a
      WHERE a.almacenamiento = 'nas'
        AND EXISTS (
          SELECT 1 FROM evidencias e WHERE e.archivo_id = a.id AND e.eliminado_en IS NULL
        )
      ORDER BY random()
      LIMIT ${TAMANO_MUESTRA_INTEGRIDAD}`;

    let alterados = 0;
    for (const { id } of filas) {
      const archivo = await this.prisma.archivo.findUniqueOrThrow({ where: { id } });
      const actual = await this.almacenamiento.huellaActual(archivo);
      if (actual === archivo.sha256) continue;
      alterados += 1;
      const motivo = actual === null ? 'no_se_puede_leer' : 'huella_distinta';
      await this.prisma.$transaction(async (tx) => {
        await this.bitacora.registrar(
          {
            accion: 'archivo.integridad_fallida',
            entidad: 'archivos',
            entidadId: id,
            despues: { motivo },
            actor: ACTOR_DEL_SISTEMA,
          },
          tx,
        );
        await this.avisos.avisarDirecto(
          {
            asunto: 'Una evidencia guardada no coincide con su huella',
            parrafos: [
              'La verificación semanal encontró una evidencia del NAS que cambió desde que se guardó o que ya no se puede leer.',
              'Revise el registro de la bitácora para ver el archivo afectado.',
            ],
            para: { roles: ['administrador'] },
          },
          tx,
        );
      });
    }
    return { revisados: filas.length, alterados };
  }
}
