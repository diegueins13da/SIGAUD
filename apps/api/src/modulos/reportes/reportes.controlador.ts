import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import {
  esquemaAnioPlan,
  esquemaConsultaReporte,
  esquemaConsultaReportePaar,
  esquemaIdentificador,
  type ConsultaReporte,
  type ConsultaReportePaar,
} from '@sigaud/shared';
import type { FastifyReply } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { documentoAExcel, documentoAPdf, type DocumentoDeReporte } from './documento.js';
import { documentoDeVencidos, documentoDelPaar } from './documentos.js';
import { reporteAPdf } from './exportar-pdf.js';
import { reporteAExcel } from './exportar-xlsx.js';
import { ReportesGestionServicio } from './reportes-gestion.servicio.js';
import { ReportesServicio } from './reportes.servicio.js';

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Deja el código del informe como nombre de archivo seguro (sin comillas, saltos de línea ni separadores de ruta). */
const nombreDeArchivo = (codigo: string): string => codigo.replaceAll(/[^A-Za-z0-9._-]/g, '_');

/** `/api/v1/reportes` (05 §4.9): reportes analíticos con exportación a Excel y PDF (RF-81). */
@Controller('reportes')
export class ReportesControlador {
  constructor(
    private readonly reportes: ReportesServicio,
    private readonly gestion: ReportesGestionServicio,
  ) {}

  /** Entrega un documento como archivo, y deja constancia de la descarga en la bitácora. */
  private async entregar(
    actor: Actor,
    respuesta: FastifyReply,
    documento: DocumentoDeReporte,
    entidad: { tipo: string; id: string },
    formato: 'xlsx' | 'pdf',
  ): Promise<StreamableFile> {
    const contenido =
      formato === 'xlsx' ? await documentoAExcel(documento) : await documentoAPdf(documento);
    await this.reportes.registrarDescarga(actor, entidad, documento.archivo, formato);
    void respuesta.header(
      'Content-Disposition',
      `attachment; filename="${nombreDeArchivo(documento.archivo)}.${formato}"`,
    );
    void respuesta.header('Cache-Control', 'private, no-store');
    void respuesta.header('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(contenido, {
      type: formato === 'xlsx' ? TIPO_XLSX : 'application/pdf',
    });
  }

  /** Vencidos y escalamiento (R4): lo atrasado, a quién le toca actuar y qué hacer. */
  @RequierePermiso('tablero.ver')
  @Get('vencidos')
  async vencidos(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaReporte)) consulta: ConsultaReporte,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const reporte = await this.gestion.vencidos(actor);
    if (consulta.formato === 'json') return { datos: reporte };
    return this.entregar(
      actor,
      respuesta,
      documentoDeVencidos(reporte),
      { tipo: 'reporte_vencidos', id: reporte.hoy },
      consulta.formato,
    );
  }

  /** Resumen mensual del PAAR (R3). `mes` es el mes del corte; sin él, el actual. */
  @RequierePermiso('plan.ver')
  @Get('paar/:anio')
  async paar(
    @ActorActual() actor: Actor,
    @Param('anio', new TuberiaZod(esquemaAnioPlan)) anio: number,
    @Query(new TuberiaZod(esquemaConsultaReportePaar)) consulta: ConsultaReportePaar,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const reporte = await this.gestion.paar(actor, anio, consulta.mes);
    if (consulta.formato === 'json') return { datos: reporte };
    return this.entregar(
      actor,
      respuesta,
      documentoDelPaar(reporte),
      { tipo: 'reporte_paar', id: `${String(anio)}-${String(reporte.mes).padStart(2, '0')}` },
      consulta.formato,
    );
  }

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
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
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
