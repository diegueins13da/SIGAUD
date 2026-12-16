import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  esquemaCamposImportacion,
  esquemaConfirmarImportacion,
  esquemaIdentificador,
  type EntradaConfirmarImportacion,
} from '@sigaud/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { ErrorDeNegocio, ErrorDeValidacion } from '../../comun/errores.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { ImportacionesServicio } from './importaciones.servicio.js';
import { TAMANO_MAXIMO_ARCHIVO_IMPORTACION } from './lectura-archivo.js';

/** Rutas de `/api/v1/importaciones` (05 §4.4): analizar un Excel o CSV del PAAR y confirmar lo que se vio. */
@Controller('importaciones')
export class ImportacionesControlador {
  constructor(private readonly importaciones: ImportacionesServicio) {}

  /**
   * Paso 1 (*multipart*: `archivo`, `anio` y `modo`). Analiza y devuelve la vista previa; no guarda nada del plan.
   */
  @RequierePermiso('plan.editar_borrador')
  @Post('plan')
  @HttpCode(200)
  async analizar(@ActorActual() actor: Actor, @Req() peticion: FastifyRequest) {
    if (!peticion.isMultipart()) throw new ErrorDeValidacion({ archivo: 'REQUERIDO' });
    const campos: Record<string, string> = {};
    let contenido: Buffer | undefined;
    let nombreArchivo = '';
    for await (const parte of peticion.parts()) {
      if (parte.type === 'field') {
        if (typeof parte.value === 'string') campos[parte.fieldname] = parte.value;
        continue;
      }
      if (contenido !== undefined) {
        parte.file.resume();
        continue;
      }
      const trozos: Buffer[] = [];
      let tamano = 0;
      for await (const trozo of parte.file as AsyncIterable<Buffer>) {
        tamano += trozo.length;
        if (tamano > TAMANO_MAXIMO_ARCHIVO_IMPORTACION) {
          parte.file.resume();
          throw new ErrorDeNegocio('ARCHIVO_MUY_GRANDE', 'El archivo pesa más de 5 MB');
        }
        trozos.push(trozo);
      }
      contenido = Buffer.concat(trozos);
      nombreArchivo = parte.filename;
    }
    if (contenido === undefined) throw new ErrorDeValidacion({ archivo: 'REQUERIDO' });
    const analizados = esquemaCamposImportacion.safeParse(campos);
    if (!analizados.success) {
      throw new ErrorDeValidacion(
        Object.fromEntries(
          analizados.error.issues.map((p) => [String(p.path[0] ?? 'cuerpo'), 'INVALIDO']),
        ),
      );
    }
    return {
      datos: await this.importaciones.analizar(actor, {
        contenido,
        nombreArchivo: nombreArchivo.slice(0, 200),
        modo: analizados.data.modo,
        anio: analizados.data.anio,
      }),
    };
  }

  /** Paso 2: guarda lo que se vio en la vista previa. */
  @RequierePermiso('plan.editar_borrador')
  @Post(':id/confirmar')
  @HttpCode(200)
  async confirmar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
    @Body(new TuberiaZod(esquemaConfirmarImportacion)) entrada: EntradaConfirmarImportacion,
  ) {
    return { datos: await this.importaciones.confirmar(actor, id, entrada) };
  }

  /** Plantilla de CSV con una columna de horas por integrante del equipo configurado. */
  @RequierePermiso('plan.editar_borrador')
  @Get('plantillas/actividades.csv')
  async plantilla(@Res({ passthrough: true }) respuesta: FastifyReply) {
    void respuesta.header(
      'Content-Disposition',
      'attachment; filename="plantilla-actividades.csv"',
    );
    return new StreamableFile(
      Buffer.from(await this.importaciones.plantillaActividades(), 'utf-8'),
      {
        type: 'text/csv; charset=utf-8',
      },
    );
  }
}
