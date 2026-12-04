import { Inject, Injectable } from '@nestjs/common';
import {
  ESTADOS_HALLAZGO_CERRADO,
  MINIMO_RESPUESTAS_SATISFACCION,
  nivelDePuntaje,
  type ConsultaTablero,
  type EstadoHallazgo,
  type IndicadorTablero,
  type RespuestaTablero,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  ESTADOS_ESPERANDO_DECISION,
  abiertosAl,
  cuellosDeDecision,
  cumplimientoDeFechas,
  cumplimientoPaarALaFecha,
  semaforoDe,
  serieDeAbiertos,
  sumarDias,
} from '../../dominio/indicadores.js';
import { fotosParaComparar, variacionDe } from '../../dominio/instantaneas.js';
import { acusesPendientes, informesEnProceso } from '../../dominio/seguimiento-informes.js';
import {
  avancePorInforme,
  coberturaPorNivel,
  hallazgosCriticos,
  vencimientosProximos,
  type HallazgoParaAccion,
} from '../../dominio/tablero-accion.js';
import { calcularTablero, type HallazgoParaTablero } from '../../dominio/tablero.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { ACTIVIDAD_VIGENTE, cargarMetodologia } from '../planes/planes.datos.js';

const MESES_DE_SERIE = 6;
/** Las áreas que muestra el gráfico: con más, el resto no cabe en una pantalla ni responde una pregunta. */
const MAXIMO_DE_AREAS = 12;
const DIAS_DE_COMPARACION = 30;
/** Cuántas filas trae cada lista de «lo que conviene atender». */
const MAXIMO_DE_ACCION = 8;
/** Hasta cuántos días adelante se miran los próximos vencimientos. */
const VENTANA_DE_VENCIMIENTOS = 30;
const MAXIMO_DE_INFORMES = 8;
const MAXIMO_DE_ATRASADAS = 6;

const promedio = (valores: readonly number[]): number =>
  Math.round((valores.reduce((suma, valor) => suma + valor, 0) / valores.length) * 10) / 10;

interface Meta {
  readonly meta: number;
  readonly operador: '>=' | '<=';
}

/**
 * Dashboard gerencial (RF-80). Lee los hallazgos de los informes emitidos —lo que la Gerencia y el órgano
 * aprobador pueden ver— y delega las cuentas en `dominio/tablero.ts` y `dominio/indicadores.ts`, para que las
 * cifras salgan de la misma regla de alertas que la lista de hallazgos. Las metas y su sentido (más es mejor o
 * menos es mejor) salen de los indicadores que la cooperativa configuró (RF-94): nunca están fijas en el código.
 * La satisfacción no se publica con pocas respuestas: se promedia entre áreas y, con menos del mínimo, se sabría
 * qué área contestó (Q-05).
 */
@Injectable()
export class TableroServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private dia(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  async consultar(consulta: ConsultaTablero, actor: Actor | null): Promise<RespuestaTablero> {
    const ahora = this.reloj.ahora();
    const hoy = this.dia(ahora);
    const anio = Number(hoy.slice(0, 4));
    const mesActual = Number(hoy.slice(5, 7));
    const origen = consulta.origen ?? null;
    const delOrigen = origen === null ? {} : { origen };
    const delInforme = { informe: { estado: 'emitido', eliminadoEn: null } };

    const [configuracion, filas, riesgos, cargos, plan, encuestas, definiciones, informesEmitidos] =
      await Promise.all([
        this.prisma.configuracionAuditoria.findUniqueOrThrow({
          where: { id: 1 },
          select: { diasPorVencer: true },
        }),
        this.prisma.hallazgo.findMany({
          where: { eliminadoEn: null, ...delInforme, ...delOrigen },
          select: {
            id: true,
            codigo: true,
            estado: true,
            riesgo: true,
            cargoId: true,
            // Solo el identificador: el informe (200 filas) se trae aparte, no unido a cada uno de los hallazgos.
            informeId: true,
            fechaCompromiso: true,
            cerradoEl: true,
            creadoEn: true,
            actualizadoEn: true,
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
        this.prisma.definicionIndicador.findMany({
          where: { activo: true, clave: { in: ['recomendaciones_en_plazo', 'cumplimiento'] } },
          select: { clave: true, meta: true, operador: true },
        }),
        this.prisma.informeAuditoria.findMany({
          where: { estado: 'emitido', eliminadoEn: null, ...delOrigen },
          select: { id: true, codigo: true, asunto: true },
        }),
      ]);

    // Desde cuándo está cada hallazgo en su estado: el último movimiento de su historial (insert-only).
    const esperando = filas.filter((fila) =>
      (ESTADOS_ESPERANDO_DECISION as readonly string[]).includes(fila.estado),
    );
    const ultimos = esperando.length
      ? await this.prisma.eventoHallazgo.groupBy({
          by: ['hallazgoId'],
          where: { hallazgoId: { in: esperando.map((fila) => fila.id) } },
          _max: { ocurridoEn: true },
        })
      : [];
    const ultimoMovimiento = new Map(
      ultimos.map((fila) => [fila.hallazgoId, fila._max.ocurridoEn]),
    );

    const hallazgos: HallazgoParaTablero[] = filas.map((fila) => {
      const cerrado = (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(fila.estado);
      const ultimo = ultimoMovimiento.get(fila.id) ?? null;
      return {
        estado: fila.estado as EstadoHallazgo,
        riesgo: fila.riesgo as RiesgoHallazgo,
        cargoId: fila.cargoId,
        fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
        // Un cierre sin fecha guardada se fecha con su última modificación: así no desaparece de la serie.
        cerradoEl: fila.cerradoEl
          ? formatearFechaNegocio(fila.cerradoEl)
          : cerrado
            ? this.dia(fila.actualizadoEn)
            : null,
        creadoEl: this.dia(fila.creadoEn),
        enEstadoDesde: ultimo ? this.dia(ultimo) : this.dia(fila.actualizadoEn),
      };
    });

    // Los borradores son trabajo interno de Auditoría (Q-10): solo ellos ven cuáles informes están detenidos.
    const trabajaBorradores =
      actor?.rolBase === 'auditor' || actor?.rolBase === 'jefatura_auditoria';
    const [distribuciones, enProceso] = await Promise.all([
      this.prisma.distribucionInforme.findMany({
        where: { informe: { estado: 'emitido', eliminadoEn: null, ...delOrigen } },
        select: { acuseEn: true, informe: { select: { emitidoEn: true } } },
      }),
      trabajaBorradores
        ? this.prisma.informeAuditoria.findMany({
            where: { estado: { not: 'emitido' }, eliminadoEn: null, ...delOrigen },
            select: { estado: true, creadoEn: true },
          })
        : Promise.resolve(null),
    ]);

    const calculado = calcularTablero(hallazgos, {
      hoy,
      diasPorVencer: configuracion.diasPorVencer,
    });
    const umbralDias = configuracion.diasPorVencer;
    const decisiones = cuellosDeDecision(hallazgos, hoy, umbralDias);
    const fechas = cumplimientoDeFechas(hallazgos, hoy);
    const hace30 = sumarDias(hoy, -DIAS_DE_COMPARACION);
    const abiertosAntes = abiertosAl(hallazgos, hace30);

    const metas = new Map<string, Meta>(
      definiciones.map((fila) => [
        fila.clave,
        { meta: fila.meta, operador: fila.operador === '<=' ? '<=' : '>=' },
      ]),
    );

    const actividades = plan
      ? await this.prisma.actividadPlan.findMany({
          where: { planId: plan.id, ...ACTIVIDAD_VIGENTE },
          select: { codigo: true, codigoUnidad: true, nombre: true, estado: true, meses: true },
        })
      : null;
    const avancePaar = actividades ? cumplimientoPaarALaFecha(actividades, mesActual) : null;

    const nombres = new Map(cargos.map((cargo) => [cargo.id, cargo.area]));
    const conteoDeRiesgos = new Map(riesgos.map((fila) => [fila.estado, fila._count._all]));
    const porConocer = conteoDeRiesgos.get('aprobado') ?? 0;

    const indicador = (
      parcial: Pick<IndicadorTablero, 'clave' | 'valor' | 'unidad'> &
        Partial<Pick<IndicadorTablero, 'anterior' | 'anteriorEl' | 'atencion' | 'base'>>,
      meta: Meta | undefined,
    ): IndicadorTablero => {
      const anterior = parcial.anterior ?? null;
      return {
        clave: parcial.clave,
        valor: parcial.valor,
        unidad: parcial.unidad,
        meta: meta?.meta ?? null,
        operador: meta?.operador ?? null,
        semaforo: semaforoDe(parcial.valor, meta?.meta ?? null, meta?.operador ?? null),
        anterior,
        anteriorEl: anterior === null ? null : (parcial.anteriorEl ?? null),
        variacion: variacionDe(parcial.valor, anterior),
        atencion: parcial.atencion ?? false,
        base: parcial.base ?? null,
      };
    };

    const indicadoresDelDia: IndicadorTablero[] = [
      indicador(
        {
          clave: 'abiertos',
          valor: calculado.conteos.abiertos,
          unidad: 'cantidad',
          anterior: abiertosAntes,
          anteriorEl: hace30,
        },
        undefined,
      ),
      indicador(
        {
          clave: 'vencidos',
          valor: calculado.conteos.vencidos,
          unidad: 'cantidad',
          atencion: calculado.conteos.vencidos > 0,
        },
        undefined,
      ),
      indicador(
        {
          clave: 'cumplimiento_fechas',
          valor: fechas.porcentaje,
          unidad: 'porcentaje',
          base: fechas.exigibles === 0 ? null : { parte: fechas.cumplen, total: fechas.exigibles },
        },
        metas.get('recomendaciones_en_plazo'),
      ),
      indicador(
        {
          clave: 'paar_a_la_fecha',
          valor: avancePaar?.porcentaje ?? null,
          unidad: 'porcentaje',
          base:
            avancePaar && avancePaar.planificadas > 0
              ? { parte: avancePaar.ejecutadas, total: avancePaar.planificadas }
              : null,
        },
        metas.get('cumplimiento'),
      ),
      indicador(
        {
          clave: 'decisiones_estancadas',
          valor: decisiones.estancados,
          unidad: 'cantidad',
          atencion: decisiones.estancados > 0,
          base:
            decisiones.total === 0
              ? null
              : { parte: decisiones.estancados, total: decisiones.total },
        },
        undefined,
      ),
      indicador(
        {
          clave: 'riesgos_por_conocer',
          valor: porConocer,
          unidad: 'cantidad',
          atencion: porConocer > 0,
        },
        undefined,
      ),
    ];

    // Lo que no se puede reconstruir con fechas (vencidos, cumplimiento, PAAR…) se compara con la última foto mensual.
    const fotos = fotosParaComparar(
      (
        await this.prisma.instantaneaIndicador.findMany({
          where: { alcance: origen ?? 'todos', corteEl: { lt: new Date(`${hoy}T00:00:00Z`) } },
          select: { clave: true, valor: true, corteEl: true },
        })
      ).map((foto) => ({
        clave: foto.clave,
        valor: foto.valor,
        corteEl: formatearFechaNegocio(foto.corteEl),
      })),
      hoy,
    );
    const indicadores = indicadoresDelDia.map((fila): IndicadorTablero => {
      const foto = fotos.get(fila.clave);
      if (fila.anterior !== null || foto?.valor === undefined || foto.valor === null) return fila;
      return {
        ...fila,
        anterior: foto.valor,
        anteriorEl: foto.corteEl,
        variacion: variacionDe(fila.valor, foto.valor),
      };
    });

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

    const informePorId = new Map(informesEmitidos.map((informe) => [informe.id, informe]));
    const paraAccion: HallazgoParaAccion[] = filas.map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      // El título solo importa a los pocos que se muestran: se completa abajo.
      titulo: '',
      riesgo: fila.riesgo as RiesgoHallazgo,
      area: nombres.get(fila.cargoId) ?? '',
      estado: fila.estado as EstadoHallazgo,
      fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
      informe: informePorId.get(fila.informeId) ?? { id: fila.informeId, codigo: '', asunto: '' },
    }));
    const criticosSinTitulo = hallazgosCriticos(paraAccion, hoy, umbralDias, MAXIMO_DE_ACCION);
    const proximosSinTitulo = vencimientosProximos(
      paraAccion,
      hoy,
      VENTANA_DE_VENCIMIENTOS,
      MAXIMO_DE_ACCION,
    );
    const idsMostrados = [
      ...new Set([
        ...criticosSinTitulo.filas.map((fila) => fila.id),
        ...proximosSinTitulo.filas.map((fila) => fila.id),
      ]),
    ];
    const titulos = new Map(
      idsMostrados.length === 0
        ? []
        : (
            await this.prisma.hallazgo.findMany({
              where: { id: { in: idsMostrados } },
              select: { id: true, titulo: true },
            })
          ).map((fila) => [fila.id, fila.titulo]),
    );
    const conTitulo = <T extends { id: string; titulo: string }>(fila: T): T => ({
      ...fila,
      titulo: titulos.get(fila.id) ?? fila.titulo,
    });
    const criticos = {
      ...criticosSinTitulo,
      filas: criticosSinTitulo.filas.map((fila) => conTitulo(fila)),
    };
    const proximos = {
      ...proximosSinTitulo,
      filas: proximosSinTitulo.filas.map((fila) => conTitulo(fila)),
    };

    let cobertura: RespuestaTablero['cobertura'] = null;
    if (plan && actividades) {
      const [metodologia, unidades] = await Promise.all([
        cargarMetodologia(this.prisma),
        this.prisma.unidadAuditable.findMany({
          where: { planId: plan.id },
          select: { codigo: true, impacto: true, probabilidad: true },
        }),
      ]);
      const niveles = [...metodologia.niveles].sort((a, b) => b.desdePuntaje - a.desdePuntaje);
      cobertura = {
        anio,
        niveles: coberturaPorNivel(
          unidades.map((unidad) => ({
            codigo: unidad.codigo,
            nivel: nivelDePuntaje(niveles, unidad.impacto * unidad.probabilidad)?.nombre ?? '',
          })),
          actividades,
          niveles.map((nivel) => nivel.nombre),
        ),
      };
    }

    return {
      generadoEn: ahora.toISOString(),
      hoy,
      origen,
      indicadores,
      serieAbiertos: serieDeAbiertos(hallazgos, hoy, MESES_DE_SERIE),
      decisiones: {
        total: decisiones.total,
        estancados: decisiones.estancados,
        umbralDias,
        masAntiguoDias: decisiones.masAntiguoDias,
        porEstado: decisiones.porEstado.map((fila) => ({ ...fila })),
      },
      porCargo: calculado.porCargo
        .slice(0, MAXIMO_DE_AREAS)
        .map((cargo) => ({ ...cargo, nombre: nombres.get(cargo.cargoId) ?? '' })),
      antiguedad: calculado.antiguedad,
      paar: avancePaar
        ? {
            anio,
            planificadasALaFecha: avancePaar.planificadas,
            ejecutadasDeEllas: avancePaar.ejecutadas,
            atrasadas: avancePaar.atrasadas.slice(0, MAXIMO_DE_ATRASADAS),
            vigentes: avancePaar.vigentes,
            ejecutadasEnElAnio: avancePaar.ejecutadasEnElAnio,
          }
        : null,
      distribucion: {
        enPlazo: Math.max(
          0,
          calculado.conteos.abiertos -
            calculado.conteos.vencidos -
            calculado.conteos.porVencer -
            calculado.conteos.sinPlan,
        ),
        porVencer: calculado.conteos.porVencer,
        vencidos: calculado.conteos.vencidos,
        sinPlan: calculado.conteos.sinPlan,
        cerrados: hallazgos.length - calculado.conteos.abiertos,
      },
      accion: {
        criticos,
        proximos: { ...proximos, ventanaDias: VENTANA_DE_VENCIMIENTOS },
      },
      porInforme: avancePorInforme(paraAccion, hoy, umbralDias, MAXIMO_DE_INFORMES),
      cobertura,
      acuses: acusesPendientes(
        distribuciones.flatMap((fila) =>
          fila.informe.emitidoEn
            ? [{ emitidoEl: this.dia(fila.informe.emitidoEn), acusado: fila.acuseEn !== null }]
            : [],
        ),
        hoy,
      ),
      informesEnProceso: enProceso
        ? informesEnProceso(
            enProceso.map((fila) => ({ estado: fila.estado, creadoEl: this.dia(fila.creadoEn) })),
            hoy,
          )
        : null,
      riesgosAsumidos: {
        pendientesDeGerencia: conteoDeRiesgos.get('pendiente_gerencia') ?? 0,
        porConocer,
        conocidos: conteoDeRiesgos.get('conocido') ?? 0,
      },
      satisfaccion: {
        respuestas: calificadas.length,
        minimoParaPublicar: MINIMO_RESPUESTAS_SATISFACCION,
        claridad: publicable ? promedio(calificadas.map((fila) => fila.claridad)) : null,
        utilidad: publicable ? promedio(calificadas.map((fila) => fila.utilidad)) : null,
        conducta: publicable ? promedio(calificadas.map((fila) => fila.conducta)) : null,
      },
    };
  }
}
