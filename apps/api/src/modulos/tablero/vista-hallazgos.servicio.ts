import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsultaTablero,
  type EstadoHallazgo,
  type RespuestaVistaHallazgos,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  MINIMO_DE_CASOS,
  armarVistaDeHallazgos,
  type HallazgoDeLaVista,
} from '../../dominio/vista-hallazgos.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/** Eventos con los que el área responde un hallazgo: su plan, su discrepancia o la propuesta de asumir el riesgo. */
const EVENTOS_DE_RESPUESTA = ['plan_enviado', 'discrepancia_enviada', 'riesgo_asumido_propuesto'];

/**
 * Vista de hallazgos del dashboard (H2 a H7). Reúne las fechas de los hallazgos de informes emitidos y delega las
 * cuentas en `dominio/vista-hallazgos.ts`. Los plazos, la meta y los días para responder salen de la configuración.
 */
@Injectable()
export class VistaHallazgosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private dia(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  async consultar(consulta: ConsultaTablero): Promise<RespuestaVistaHallazgos> {
    const ahora = this.reloj.ahora();
    const hoy = this.dia(ahora);
    const origen = consulta.origen ?? null;

    const [auditoria, regla, definicion, filas] = await Promise.all([
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { plazoDiasAlto: true, plazoDiasMedio: true, plazoDiasBajo: true },
      }),
      this.prisma.reglaAlerta.findUnique({ where: { clave: 'sin_plan_despues_de' } }),
      this.prisma.definicionIndicador.findFirst({
        where: { activo: true, clave: 'recomendaciones_en_plazo' },
        select: { meta: true },
      }),
      this.prisma.hallazgo.findMany({
        where: {
          eliminadoEn: null,
          informe: { estado: 'emitido', eliminadoEn: null, ...(origen ? { origen } : {}) },
        },
        select: {
          id: true,
          estado: true,
          riesgo: true,
          fechaCompromiso: true,
          fechaCompromisoOriginal: true,
          cerradoEl: true,
          cantidadReprogramaciones: true,
          reincidenciaDeId: true,
          cargo: { select: { area: true } },
          informe: { select: { emitidoEn: true } },
        },
      }),
    ]);

    const respuestas = filas.length
      ? await this.prisma.eventoHallazgo.groupBy({
          by: ['hallazgoId'],
          where: {
            hallazgoId: { in: filas.map((fila) => fila.id) },
            tipo: { in: EVENTOS_DE_RESPUESTA },
          },
          _min: { ocurridoEn: true },
        })
      : [];
    const primeraRespuesta = new Map(
      respuestas.map((fila) => [fila.hallazgoId, fila._min.ocurridoEn]),
    );

    const hallazgos: HallazgoDeLaVista[] = filas.flatMap((fila) => {
      if (!fila.informe.emitidoEn) return [];
      const respondido = primeraRespuesta.get(fila.id);
      return [
        {
          id: fila.id,
          estado: fila.estado as EstadoHallazgo,
          riesgo: fila.riesgo as RiesgoHallazgo,
          area: fila.cargo.area,
          emitidoEl: this.dia(fila.informe.emitidoEn),
          respondidoEl: respondido ? this.dia(respondido) : null,
          fechaCompromiso: fila.fechaCompromiso
            ? formatearFechaNegocio(fila.fechaCompromiso)
            : null,
          fechaCompromisoOriginal: fila.fechaCompromisoOriginal
            ? formatearFechaNegocio(fila.fechaCompromisoOriginal)
            : null,
          cerradoEl: fila.cerradoEl ? formatearFechaNegocio(fila.cerradoEl) : null,
          reprogramaciones: fila.cantidadReprogramaciones,
          esReincidencia: fila.reincidenciaDeId !== null,
        },
      ];
    });

    const parametros = {
      hoy,
      diasParaResponder: regla?.dias ?? 10,
      plazoDeCierre: {
        alto: auditoria.plazoDiasAlto,
        medio: auditoria.plazoDiasMedio,
        bajo: auditoria.plazoDiasBajo,
      },
      metaCumplimiento: definicion?.meta ?? null,
    };
    const vista = armarVistaDeHallazgos(hallazgos, parametros);
    const porEstado = new Map<string, number>();
    const porRiesgo = new Map<RiesgoHallazgo, number>();
    for (const hallazgo of hallazgos) {
      porEstado.set(hallazgo.estado, (porEstado.get(hallazgo.estado) ?? 0) + 1);
      porRiesgo.set(hallazgo.riesgo, (porRiesgo.get(hallazgo.riesgo) ?? 0) + 1);
    }
    return {
      generadoEn: ahora.toISOString(),
      hoy,
      origen,
      minimoDeCasos: MINIMO_DE_CASOS,
      distribucion: {
        porEstado: [...porEstado].map(([estado, total]) => ({ estado, total })),
        porRiesgo: [...porRiesgo].map(([riesgo, total]) => ({ riesgo, total })),
      },
      parametros: {
        diasParaResponder: parametros.diasParaResponder,
        plazoDeCierre: parametros.plazoDeCierre,
        metaCumplimiento: parametros.metaCumplimiento,
      },
      ...vista,
    };
  }
}
