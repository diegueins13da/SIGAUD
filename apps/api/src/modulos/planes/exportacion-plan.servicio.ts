import { Injectable } from '@nestjs/common';
import { esquemaParContexto } from '@sigaud/shared';
import { z } from 'zod';
import type { Actor } from '../../comun/actor.js';
import { Reloj } from '../../comun/reloj.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { documentoAPdf } from '../reportes/documento.js';
import { planADocumento, planAExcel, type DatosExportacionPlan } from './exportar-plan.js';
import { ActividadesServicio } from './actividades.servicio.js';
import { IndicadoresServicio } from './indicadores.servicio.js';
import { PlanesAnalisisServicio } from './planes-analisis.servicio.js';
import { PlanesRepositorio } from './planes.repositorio.js';

export interface ArchivoExportado {
  readonly contenido: Buffer;
  readonly nombre: string;
  readonly tipo: string;
}

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Exporta el PAAR (RF-22): el libro de Excel completo y el resumen ejecutivo en PDF para el órgano aprobador.
 * Reúne lo que ya calculan los servicios del plan, así lo exportado coincide siempre con lo que se ve en pantalla, y
 * deja constancia en la bitácora de quién lo descargó.
 */
@Injectable()
export class ExportacionPlanServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly reloj: Reloj,
    private readonly planes: PlanesRepositorio,
    private readonly analisis: PlanesAnalisisServicio,
    private readonly actividades: ActividadesServicio,
    private readonly indicadores: IndicadoresServicio,
  ) {}

  async datos(actor: Actor, anio: number): Promise<DatosExportacionPlan> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const [organizacion, configuracion, unidades, actividades, capacidad, indicadores] =
      await Promise.all([
        this.prisma.organizacion.findUniqueOrThrow({ where: { id: 1 }, select: { nombre: true } }),
        this.prisma.configuracionAuditoria.findUniqueOrThrow({
          where: { id: 1 },
          select: { organoAprobador: true },
        }),
        this.analisis.unidades(actor, anio),
        this.actividades.listar(actor, anio),
        this.analisis.capacidad(actor, anio),
        this.indicadores.listar(actor, anio),
      ]);
    const contexto = z.array(esquemaParContexto).safeParse(plan.contexto);
    return {
      organizacion: organizacion.nombre,
      organoAprobador: configuracion.organoAprobador,
      anio: plan.anio,
      estado: plan.estado,
      numeroActa: plan.numeroActaAprobacion,
      generadoEn: this.reloj.ahora().toISOString(),
      generadoPor: actor.nombreCompleto,
      contexto: contexto.success ? contexto.data : [],
      objetivos: plan.objetivos,
      brechas: plan.brechas,
      unidades,
      // Un alta que espera aprobación todavía no forma parte del plan.
      actividades: actividades.filter((actividad) => actividad.cambioPendiente?.tipo !== 'agregar'),
      capacidad,
      indicadores,
    };
  }

  async exportar(actor: Actor, anio: number, formato: 'xlsx' | 'pdf'): Promise<ArchivoExportado> {
    const datos = await this.datos(actor, anio);
    const contenido =
      formato === 'xlsx' ? await planAExcel(datos) : await documentoAPdf(planADocumento(datos));
    await this.bitacora.registrar({
      accion: 'plan.exportado',
      entidad: 'planes_auditoria',
      despues: { anio, formato },
      actor,
    });
    return {
      contenido,
      nombre: formato === 'xlsx' ? `PAAR-${String(anio)}.xlsx` : `PAAR-${String(anio)}-resumen.pdf`,
      tipo: formato === 'xlsx' ? TIPO_XLSX : 'application/pdf',
    };
  }
}
