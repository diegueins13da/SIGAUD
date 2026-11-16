import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import { esquemaConsultaBitacora, type ConsultaBitacora } from '@sigaud/shared';
import type { FastifyReply } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { tablaACsv } from '../../comun/csv.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { BitacoraConsultaServicio } from './bitacora-consulta.servicio.js';
import { BitacoraServicio } from './bitacora.servicio.js';

const ENCABEZADO = [
  'Fecha y hora (UTC)',
  'Quién',
  'Rol',
  'Dirección IP',
  'Acción',
  'Entidad',
  'Id de la entidad',
  'Antes',
  'Después',
] as const;

const comoTexto = (valor: unknown): string =>
  valor === null || valor === undefined ? '' : JSON.stringify(valor);

/** `/api/v1/bitacora` (05 §4.10): bitácora del sistema con filtros, exportación y verificación de la cadena (RF-105). */
@Controller('bitacora')
export class BitacoraControlador {
  constructor(
    private readonly consulta: BitacoraConsultaServicio,
    private readonly bitacora: BitacoraServicio,
  ) {}

  @RequierePermiso('bitacora_sistema.ver')
  @Get()
  async listar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaBitacora)) consulta: ConsultaBitacora,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    if (consulta.formato === 'csv') {
      const { filas, truncado } = await this.consulta.todo(consulta);
      await this.bitacora.registrar({
        accion: 'bitacora.exportada',
        entidad: 'bitacora',
        despues: { filas: filas.length, truncado },
        actor,
      });
      void respuesta.header('Content-Disposition', 'attachment; filename="bitacora.csv"');
      void respuesta.header('Cache-Control', 'private, no-store');
      return new StreamableFile(
        Buffer.from(
          tablaACsv(
            ENCABEZADO,
            filas.map((fila) => [
              fila.ocurridoEn,
              fila.nombreActor,
              fila.rolActor,
              fila.ip,
              fila.accion,
              fila.entidad,
              fila.entidadId,
              comoTexto(fila.antes),
              comoTexto(fila.despues),
            ]),
          ),
          'utf-8',
        ),
        { type: 'text/csv; charset=utf-8' },
      );
    }
    const { filas, total } = await this.consulta.listar(consulta);
    return { datos: filas, pagina: consulta.pagina, tamanoPagina: consulta.tamanoPagina, total };
  }

  /** Las acciones que existen, para armar el filtro. */
  @RequierePermiso('bitacora_sistema.ver')
  @Get('acciones')
  async acciones() {
    return { datos: await this.consulta.acciones() };
  }

  /** Recorre la cadena de hashes completa: detecta cualquier manipulación directa de la base. */
  @RequierePermiso('bitacora_sistema.ver')
  @Get('verificar')
  async verificar() {
    return { datos: await this.bitacora.verificarCadena() };
  }
}
