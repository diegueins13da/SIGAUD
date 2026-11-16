import { Injectable } from '@nestjs/common';
import { nivelDePuntaje, puntajeDeRiesgo, type RespuestaIndicador } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeValidacion, ErrorNoEncontrado } from '../../comun/errores.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { HistorialPlanServicio } from './historial-plan.servicio.js';
import { ACTIVIDAD_VIGENTE, cargarMetodologia, comoEstadoPlan } from './planes.datos.js';
import { PlanesRepositorio } from './planes.repositorio.js';

/** Orden en que se muestran los indicadores automáticos; los manuales van después, por clave. */
const ORDEN_AUTOMATICOS = [
  'cumplimiento',
  'cobertura',
  'normativas_a_tiempo',
  'informes_30_dias',
  'recomendaciones_en_plazo',
  'desviacion_horas',
] as const;

type Calculo = Pick<RespuestaIndicador, 'valor' | 'detalle' | 'sinDato'>;

const porcentaje = (parte: number, total: number): number => Math.round((parte / total) * 100);
const sinBase: Calculo = { valor: null, detalle: null, sinDato: 'sin_base' };

/**
 * Indicadores del PAAR (RF-21). Los automáticos se calculan al leer con los datos del plan; los que
 * dependen de informes y hallazgos (Hito 5) o de fechas de entrega que aún no se registran salen sin dato,
 * con el motivo, en lugar de inventar un número. Los manuales los registra la Jefatura.
 * Fórmulas: cumplimiento = trabajos ejecutados / trabajos vigentes del año; cobertura = unidades del nivel
 * más alto con al menos un trabajo ejecutado / unidades de ese nivel; desviación = suma, trabajo por trabajo, de
 * |horas reales − horas planificadas| / horas planificadas, sobre los trabajos ya ejecutados.
 */
@Injectable()
export class IndicadoresServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly planes: PlanesRepositorio,
  ) {}

  async listar(actor: Actor, anio: number): Promise<RespuestaIndicador[]> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const [definiciones, manuales, actividades, unidades, metodologia] = await Promise.all([
      this.prisma.definicionIndicador.findMany({ where: { activo: true } }),
      this.prisma.valorIndicadorPlan.findMany({ where: { planId: plan.id } }),
      this.prisma.actividadPlan.findMany({
        where: { planId: plan.id, ...ACTIVIDAD_VIGENTE },
        include: { horas: true },
      }),
      this.prisma.unidadAuditable.findMany({ where: { planId: plan.id } }),
      cargarMetodologia(this.prisma),
    ]);

    const ejecutadas = actividades.filter((a) => a.estado === 'ejecutada');
    const valoresManuales = new Map(manuales.map((v) => [v.claveIndicador, v.valor]));

    const cumplimiento = (): Calculo =>
      actividades.length === 0
        ? sinBase
        : {
            valor: porcentaje(ejecutadas.length, actividades.length),
            detalle: `${String(ejecutadas.length)} de ${String(actividades.length)} trabajos`,
            sinDato: null,
          };

    const cobertura = (): Calculo => {
      const mayor = metodologia.niveles.at(-1);
      const delNivel = unidades.filter(
        (unidad) =>
          nivelDePuntaje(metodologia.niveles, puntajeDeRiesgo(unidad))?.nombre === mayor?.nombre,
      );
      if (delNivel.length === 0) return sinBase;
      const auditadas = delNivel.filter((unidad) =>
        ejecutadas.some((a) => a.codigoUnidad === unidad.codigo),
      );
      return {
        valor: porcentaje(auditadas.length, delNivel.length),
        detalle: `${String(auditadas.length)} de ${String(delNivel.length)} unidades de nivel ${mayor?.nombre ?? ''}`,
        sinDato: null,
      };
    };

    const desviacion = (): Calculo => {
      const medidas = ejecutadas.filter((a) => a.horasReales !== null);
      const planificadas = medidas.reduce(
        (s, a) => s + a.horas.reduce((h, r) => h + r.horas, 0),
        0,
      );
      const reales = medidas.reduce((s, a) => s + (a.horasReales ?? 0), 0);
      if (planificadas === 0) return sinBase;
      // La desviación se mide trabajo por trabajo y en valor absoluto: si un trabajo se pasó y otro ahorró, los excesos
      // y los ahorros no se anulan entre sí.
      const desvio = medidas.reduce(
        (s, a) => s + Math.abs((a.horasReales ?? 0) - a.horas.reduce((h, r) => h + r.horas, 0)),
        0,
      );
      return {
        valor: porcentaje(desvio, planificadas),
        detalle: `${String(desvio)} h de desvío (en valor absoluto) sobre ${String(planificadas)} h planificadas; ${String(reales)} h reales`,
        sinDato: null,
      };
    };

    const automaticos: Record<string, () => Calculo> = {
      cumplimiento,
      cobertura,
      normativas_a_tiempo: () => ({ valor: null, detalle: null, sinDato: 'sin_calculo' }),
      informes_30_dias: () => ({ valor: null, detalle: null, sinDato: 'requiere_informes' }),
      recomendaciones_en_plazo: () => ({
        valor: null,
        detalle: null,
        sinDato: 'requiere_hallazgos',
      }),
      desviacion_horas: desviacion,
    };

    const posicion = (clave: string): number => {
      const indice = (ORDEN_AUTOMATICOS as readonly string[]).indexOf(clave);
      return indice === -1 ? ORDEN_AUTOMATICOS.length : indice;
    };
    return definiciones
      .toSorted((a, b) => posicion(a.clave) - posicion(b.clave) || a.clave.localeCompare(b.clave))
      .map((definicion): RespuestaIndicador => {
        const operador = definicion.operador === '<=' ? '<=' : '>=';
        const esAutomatico = definicion.tipo === 'automatico';
        const calculo: Calculo = esAutomatico
          ? (automaticos[definicion.clave]?.() ?? {
              valor: null,
              detalle: null,
              sinDato: 'sin_calculo',
            })
          : valoresManuales.has(definicion.clave)
            ? { valor: valoresManuales.get(definicion.clave) ?? null, detalle: null, sinDato: null }
            : { valor: null, detalle: null, sinDato: 'sin_registro' };
        return {
          clave: definicion.clave,
          nombre: definicion.nombre,
          criterio: definicion.criterio,
          operador,
          meta: definicion.meta,
          tipo: esAutomatico ? 'automatico' : 'manual',
          ...calculo,
          cumple:
            calculo.valor === null
              ? null
              : operador === '>='
                ? calculo.valor >= definicion.meta
                : calculo.valor <= definicion.meta,
        };
      });
  }

  /** Registra el valor de un indicador manual. Los automáticos no se editan (`NO_EDITABLE`). */
  async registrar(anio: number, clave: string, valor: number, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await tx.planAuditoria.findFirst({ where: { anio, eliminadoEn: null } });
      if (!plan) throw new ErrorNoEncontrado('El plan no existe');
      const definicion = await tx.definicionIndicador.findUnique({ where: { clave } });
      if (!definicion?.activo) throw new ErrorNoEncontrado('El indicador no existe');
      if (definicion.tipo !== 'manual') throw new ErrorDeValidacion({ clave: 'NO_EDITABLE' });

      const anterior = await tx.valorIndicadorPlan.findUnique({
        where: { planId_claveIndicador: { planId: plan.id, claveIndicador: clave } },
      });
      if (anterior?.valor === valor) return;
      await tx.valorIndicadorPlan.upsert({
        where: { planId_claveIndicador: { planId: plan.id, claveIndicador: clave } },
        create: { planId: plan.id, claveIndicador: clave, valor, registradoPor: actor.usuarioId },
        update: { valor, registradoPor: actor.usuarioId, registradoEn: new Date() },
      });
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'indicador.registrado',
          objeto: `Indicador · ${definicion.nombre}`,
          antes: anterior ? String(anterior.valor) : '—',
          despues: String(valor),
          faseBorrador: comoEstadoPlan(plan.estado) === 'borrador',
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'indicador.registrado',
          entidad: 'valores_indicador_plan',
          entidadId: plan.id,
          antes: anterior ? { valor: anterior.valor } : undefined,
          despues: { anio, clave, valor },
          actor,
        },
        tx,
      );
    });
  }
}
