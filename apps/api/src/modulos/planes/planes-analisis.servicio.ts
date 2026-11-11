import { Injectable } from '@nestjs/common';
import {
  calcularCapacidad,
  calcularCarga,
  evaluarCobertura,
  evaluarOrden,
  nivelDePuntaje,
  nivelesObligatorios,
  ordenSugerido,
  type RespuestaCapacidad,
  type RespuestaMapaCalor,
  type RespuestaPrioridad,
  type RespuestaUnidad,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import {
  aUnidadDeRiesgo,
  cargarActividadesVigentes,
  cargarMetodologia,
  presentarUnidad,
} from './planes.datos.js';
import { PlanesRepositorio } from './planes.repositorio.js';

/**
 * Lecturas calculadas del PAAR (05 §4.4): la matriz con sus niveles, el mapa de calor, el panel de
 * prioridad (RF-24 a RF-26) y la capacidad con la carga por persona (RF-16). Todo se calcula al leer con
 * la metodología vigente y las funciones puras de `packages/shared`, de modo que la interfaz y la API
 * dicen lo mismo. El alcance por fila lo aplica el repositorio: quien no ve el plan recibe 404.
 */
@Injectable()
export class PlanesAnalisisServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly planes: PlanesRepositorio,
  ) {}

  async unidades(actor: Actor, anio: number): Promise<RespuestaUnidad[]> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const [metodologia, unidades] = await Promise.all([
      cargarMetodologia(this.prisma),
      this.prisma.unidadAuditable.findMany({ where: { planId: plan.id } }),
    ]);
    return unidades
      .map((unidad) => presentarUnidad(unidad, metodologia))
      .sort((a, b) => b.puntaje - a.puntaje || a.codigo.localeCompare(b.codigo));
  }

  async mapaCalor(actor: Actor, anio: number): Promise<RespuestaMapaCalor> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const [metodologia, unidades] = await Promise.all([
      cargarMetodologia(this.prisma),
      this.prisma.unidadAuditable.findMany({
        where: { planId: plan.id },
        orderBy: { codigo: 'asc' },
      }),
    ]);
    const celdas: RespuestaMapaCalor['celdas'] = [];
    // De mayor a menor impacto, como se dibuja el mapa.
    for (let impacto = metodologia.tamano; impacto >= 1; impacto--) {
      for (let probabilidad = 1; probabilidad <= metodologia.tamano; probabilidad++) {
        const puntaje = impacto * probabilidad;
        const nivel = nivelDePuntaje(metodologia.niveles, puntaje);
        celdas.push({
          impacto,
          probabilidad,
          puntaje,
          nivel: nivel ? { nombre: nivel.nombre, color: nivel.color } : null,
          unidades: unidades
            .filter((u) => u.impacto === impacto && u.probabilidad === probabilidad)
            .map((u) => u.codigo),
        });
      }
    }
    return { tamano: metodologia.tamano, celdas };
  }

  async prioridad(actor: Actor, anio: number): Promise<RespuestaPrioridad> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const [metodologia, unidadesGuardadas, actividades] = await Promise.all([
      cargarMetodologia(this.prisma),
      this.prisma.unidadAuditable.findMany({ where: { planId: plan.id } }),
      cargarActividadesVigentes(this.prisma, plan.id),
    ]);
    const unidades = unidadesGuardadas.map(aUnidadDeRiesgo);
    const obligatorios = nivelesObligatorios(
      metodologia.niveles,
      metodologia.nivelesObligatorios,
    ).map((nivel) => nivel.nombre);
    const cobertura = evaluarCobertura(
      unidades,
      actividades,
      metodologia.niveles,
      metodologia.nivelesObligatorios,
    );
    const clasificada = (unidad: (typeof cobertura.sinActividad)[number]) => ({
      ...unidad,
      nivel: unidad.nivel ?? null,
    });
    return {
      nivelesObligatorios: obligatorios,
      ranking: ordenSugerido(unidades, actividades, metodologia.niveles).map((unidad) => ({
        ...unidad,
        nivel: unidad.nivel ?? null,
        obligatoria: unidad.nivel !== undefined && obligatorios.includes(unidad.nivel),
      })),
      sinActividad: cobertura.sinActividad.map(clasificada),
      sinJustificar: cobertura.sinJustificar.map(clasificada),
      advertenciasOrden: evaluarOrden(unidades, actividades),
    };
  }

  async capacidad(actor: Actor, anio: number): Promise<RespuestaCapacidad> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const supuestos = plan.capacidad ?? {
      personas: 0,
      diasLaborables: 0,
      horasPorDia: 0,
      horasCapacitacion: 0,
      porcentajeAdministracion: 0,
      porcentajeReserva: 0,
    };
    const [equipo, horasActividades, adicionales] = await Promise.all([
      this.prisma.integranteEquipoAuditoria.findMany({ orderBy: { creadoEn: 'asc' } }),
      this.prisma.horasActividad.findMany({
        where: {
          actividad: { planId: plan.id, eliminadoEn: null, estado: { not: 'cancelada' } },
        },
        select: { integranteId: true, horas: true, actividad: { select: { tipo: true } } },
      }),
      this.prisma.horasAdicionalesPlan.findMany({ where: { planId: plan.id } }),
    ]);

    const conHoras = new Set([
      ...horasActividades.map((h) => h.integranteId),
      ...adicionales
        .filter((h) => h.horasSeguimiento + h.horasInformes > 0)
        .map((h) => h.integranteId),
    ]);
    // Aparecen quienes están activos y quienes, aunque se hayan desactivado, tienen horas en este plan.
    const integrantes = equipo.filter(
      (integrante) => integrante.activo || conHoras.has(integrante.id),
    );

    const calculada = calcularCapacidad(supuestos);
    const carga = calcularCarga(
      calculada,
      integrantes.map(({ id, codigo, nombre }) => ({ id, codigo, nombre })),
      horasActividades.map((fila) => ({
        integranteId: fila.integranteId,
        tipoActividad: fila.actividad.tipo,
        horas: fila.horas,
      })),
      adicionales.map((fila) => ({
        integranteId: fila.integranteId,
        seguimiento: fila.horasSeguimiento,
        informes: fila.horasInformes,
      })),
    );
    return {
      supuestos: {
        personas: supuestos.personas,
        diasLaborables: supuestos.diasLaborables,
        horasPorDia: supuestos.horasPorDia,
        horasCapacitacion: supuestos.horasCapacitacion,
        porcentajeAdministracion: supuestos.porcentajeAdministracion,
        porcentajeReserva: supuestos.porcentajeReserva,
      },
      calculada,
      integrantes: carga.integrantes.map((fila) => ({
        ...fila,
        horasSeguimiento: fila.porDestino.seguimiento,
        horasInformes: fila.porDestino.informes,
      })),
      uso: carga.uso,
      totalAsignado: carga.totalAsignado,
      diferenciaConDisponibles: carga.diferenciaConDisponibles,
    };
  }
}
