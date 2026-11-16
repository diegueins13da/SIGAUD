import { Inject, Injectable } from '@nestjs/common';
import {
  MINIMO_RESPUESTAS_SATISFACCION,
  type ConsultaTablero,
  type EstadoHallazgo,
  type RespuestaTablero,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { calcularTablero, type HallazgoParaTablero } from '../../dominio/tablero.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { ACTIVIDAD_VIGENTE } from '../planes/planes.datos.js';

const MESES_DE_TENDENCIA = 6;
/** Las áreas que muestra el gráfico: con más, el resto no cabe en una pantalla ni responde una pregunta. */
const MAXIMO_DE_AREAS = 12;

const promedio = (valores: readonly number[]): number =>
  Math.round((valores.reduce((suma, valor) => suma + valor, 0) / valores.length) * 10) / 10;

/**
 * Dashboard gerencial (RF-80). Lee los hallazgos de los informes emitidos —lo que la Gerencia y el órgano
 * aprobador pueden ver— y delega todas las cuentas en `calcularTablero`, para que las cifras salgan de la misma
 * regla de alertas que la lista de hallazgos. La satisfacción nunca se publica con pocas respuestas: se
 * promedia entre áreas y, con menos del mínimo, se sabría qué área contestó (Q-05).
 */
@Injectable()
export class TableroServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  async consultar(consulta: ConsultaTablero): Promise<RespuestaTablero> {
    const ahora = this.reloj.ahora();
    const hoy = formatearFechaNegocio(fechaDeNegocio(ahora, this.configuracion.zonaHoraria));
    const anio = Number(hoy.slice(0, 4));
    const origen = consulta.origen ?? null;
    const delOrigen = origen === null ? {} : { origen };
    const delInforme = { informe: { estado: 'emitido', eliminadoEn: null } };

    const [configuracion, filas, riesgos, cargos, plan, encuestas] = await Promise.all([
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { diasPorVencer: true },
      }),
      this.prisma.hallazgo.findMany({
        where: { eliminadoEn: null, ...delInforme, ...delOrigen },
        select: {
          estado: true,
          riesgo: true,
          cargoId: true,
          fechaCompromiso: true,
          cerradoEl: true,
          creadoEn: true,
        },
      }),
      this.prisma.riesgoAsumido.groupBy({
        by: ['estado'],
        where: { hallazgo: { eliminadoEn: null, ...delInforme, ...delOrigen } },
        _count: { _all: true },
      }),
      this.prisma.cargo.findMany({ select: { id: true, area: true } }),
      this.prisma.planAuditoria.findFirst({
        where: { anio, eliminadoEn: null, estado: { in: ['aprobado', 'enviado'] } },
        select: { id: true },
      }),
      this.prisma.encuesta.findMany({
        where: { respondidaEn: { not: null }, informe: { estado: 'emitido', eliminadoEn: null } },
        select: { claridad: true, utilidad: true, conducta: true },
      }),
    ]);

    const hallazgos: HallazgoParaTablero[] = filas.map((fila) => ({
      estado: fila.estado as EstadoHallazgo,
      riesgo: fila.riesgo as RiesgoHallazgo,
      cargoId: fila.cargoId,
      fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
      cerradoEl: fila.cerradoEl ? formatearFechaNegocio(fila.cerradoEl) : null,
      creadoEl: formatearFechaNegocio(
        fechaDeNegocio(fila.creadoEn, this.configuracion.zonaHoraria),
      ),
    }));
    const calculado = calcularTablero(hallazgos, {
      hoy,
      diasPorVencer: configuracion.diasPorVencer,
      mesesDeTendencia: MESES_DE_TENDENCIA,
    });

    const nombres = new Map(cargos.map((cargo) => [cargo.id, cargo.area]));
    const conteoDeRiesgos = new Map(riesgos.map((fila) => [fila.estado, fila._count._all]));

    const cumplimientoPaar = plan ? await this.cumplimientoDelPlan(plan.id, anio) : null;

    const calificadas = encuestas.flatMap((encuesta) =>
      encuesta.claridad !== null && encuesta.utilidad !== null && encuesta.conducta !== null
        ? [
            {
              claridad: encuesta.claridad,
              utilidad: encuesta.utilidad,
              conducta: encuesta.conducta,
            },
          ]
        : [],
    );
    const publicable = calificadas.length >= MINIMO_RESPUESTAS_SATISFACCION;

    return {
      generadoEn: ahora.toISOString(),
      hoy,
      origen,
      indicadores: calculado.indicadores,
      porEstado: calculado.porEstado,
      porRiesgo: calculado.porRiesgo,
      porCargo: calculado.porCargo
        .slice(0, MAXIMO_DE_AREAS)
        .map((cargo) => ({ ...cargo, nombre: nombres.get(cargo.cargoId) ?? '' })),
      antiguedad: calculado.antiguedad,
      recomendacionesEnPlazo: calculado.recomendacionesEnPlazo,
      riesgosAsumidos: {
        pendientesDeGerencia: conteoDeRiesgos.get('pendiente_gerencia') ?? 0,
        porConocer: conteoDeRiesgos.get('aprobado') ?? 0,
        conocidos: conteoDeRiesgos.get('conocido') ?? 0,
      },
      tendencia: calculado.tendencia,
      cumplimientoPaar,
      satisfaccion: {
        respuestas: calificadas.length,
        minimoParaPublicar: MINIMO_RESPUESTAS_SATISFACCION,
        claridad: publicable ? promedio(calificadas.map((fila) => fila.claridad)) : null,
        utilidad: publicable ? promedio(calificadas.map((fila) => fila.utilidad)) : null,
        conducta: publicable ? promedio(calificadas.map((fila) => fila.conducta)) : null,
      },
    };
  }

  /** Trabajos ejecutados frente a los vigentes del año: la misma fórmula del indicador `cumplimiento` (RF-21). */
  private async cumplimientoDelPlan(
    planId: string,
    anio: number,
  ): Promise<NonNullable<RespuestaTablero['cumplimientoPaar']>> {
    const [vigentes, ejecutados] = await Promise.all([
      this.prisma.actividadPlan.count({ where: { planId, ...ACTIVIDAD_VIGENTE } }),
      this.prisma.actividadPlan.count({
        where: { planId, ...ACTIVIDAD_VIGENTE, estado: 'ejecutada' },
      }),
    ]);
    return {
      anio,
      ejecutados,
      vigentes,
      porcentaje: vigentes === 0 ? null : Math.round((ejecutados / vigentes) * 100),
    };
  }
}
