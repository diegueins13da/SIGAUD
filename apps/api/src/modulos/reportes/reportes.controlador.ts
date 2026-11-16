import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import { esquemaConsultaReporte, esquemaIdentificador, type ConsultaReporte } from '@sigaud/shared';
import type { FastifyReply } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { reporteAPdf } from './exportar-pdf.js';
import { reporteAExcel } from './exportar-xlsx.js';
import { ReportesServicio } from './reportes.servicio.js';

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Deja el código del informe como nombre de archivo seguro (sin comillas, saltos de línea ni separadores de ruta). */
const nombreDeArchivo = (codigo: string): string => codigo.replaceAll(/[^A-Za-z0-9._-]/g, '_');

/** `/api/v1/reportes` (05 §4.9): reportes analíticos con exportación a Excel y PDF (RF-81). */
@Controller('reportes')
export class ReportesControlador {
  constructor(private readonly reportes: ReportesServicio) {}

  /** Los informes emitidos que se pueden reportar. */
  @RequierePermiso('informe.ver')
  @Get('informes')
  async informes(@ActorActual() actor: Actor) {
    return { datos: await this.reportes.informesReportables(actor) };
  }

  /** El reporte de un informe: JSON para la pantalla, o archivo con `?formato=xlsx|pdf`. */
  @RequierePermiso('informe.ver')
  @Get('informes/:id')
  async informe(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador)) id: string,
    @Query(new TuberiaZod(esquemaConsultaReporte)) consulta: ConsultaReporte,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const reporte = await this.reportes.reporteDeInforme(actor, id);
    if (consulta.formato === 'json') return { datos: reporte };

    const nombre = `reporte-${nombreDeArchivo(reporte.informe.codigo)}`;
    const contenido =
      consulta.formato === 'xlsx' ? await reporteAExcel(reporte) : await reporteAPdf(reporte);
    await this.reportes.registrarExportacion(actor, id, reporte.informe.codigo, consulta.formato);
    void respuesta.header(
      'Content-Disposition',
      `attachment; filename="${nombre}.${consulta.formato}"`,
    );
    void respuesta.header('Cache-Control', 'private, no-store');
    void respuesta.header('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(contenido, {
      type: consulta.formato === 'xlsx' ? TIPO_XLSX : 'application/pdf',
    });
  }
}
