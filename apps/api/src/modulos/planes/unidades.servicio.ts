/* eslint-disable security/detect-object-injection -- las claves salen de listas fijas de campos del propio código */
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EntradaActualizarUnidad, EntradaCrearUnidad } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
} from '../../comun/errores.js';
import { puedeEditarse } from '../../dominio/plan.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import {
  HistorialPlanServicio,
  textoHistorial,
  type EntradaHistorialPlan,
} from './historial-plan.servicio.js';
import { comoEstadoPlan } from './planes.datos.js';
import { lanzarRechazoPlan } from './planes.errores.js';

type Transaccion = Prisma.TransactionClient;

const ETIQUETAS: Record<keyof EntradaActualizarUnidad, string> = {
  nombre: 'nombre',
  duenoProceso: 'dueño del proceso',
  normativa: 'normativa',
  impacto: 'impacto',
  probabilidad: 'probabilidad',
  ultimaAuditoria: 'última auditoría',
  esNormativa: 'es normativa',
  justificacion: 'justificación del riesgo',
  justificacionSinTrabajo: 'justificación de que no se audite este año',
};

/**
 * Matriz de riesgos del plan (RF-11): alta, edición y baja de unidades auditables. Solo en borrador y
 * solo la Jefatura (`plan.editar_matriz`). El impacto y la probabilidad no pueden exceder el tamaño de la
 * escala configurada; el puntaje y el nivel no se guardan: se calculan al leer con la metodología vigente.
 */
@Injectable()
export class UnidadesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly historial: HistorialPlanServicio,
  ) {}

  async crear(anio: number, entrada: EntradaCrearUnidad, actor: Actor): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await this.planEditable(tx, anio);
      await this.exigirDentroDeLaEscala(tx, entrada.impacto, entrada.probabilidad);
      if (
        await tx.unidadAuditable.findUnique({
          where: { planId_codigo: { planId: plan.id, codigo: entrada.codigo } },
        })
      ) {
        throw new ErrorDeConflicto('DUPLICADO', 'Ya existe una unidad con ese código en el plan', {
          campo: 'codigo',
        });
      }
      const creada = await tx.unidadAuditable.create({ data: { planId: plan.id, ...entrada } });
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'unidad.creada',
          objeto: `Unidad ${entrada.codigo}`,
          despues: `${entrada.nombre} (impacto ${String(entrada.impacto)}, probabilidad ${String(entrada.probabilidad)})`,
          faseBorrador: true,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'unidad.creada',
          entidad: 'unidades_auditables',
          entidadId: creada.id,
          despues: { anio, ...entrada },
          actor,
        },
        tx,
      );
      return creada.codigo;
    });
  }

  async actualizar(
    anio: number,
    codigo: string,
    cambios: EntradaActualizarUnidad,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.planEditable(tx, anio);
      const antes = await this.buscar(tx, plan.id, codigo);
      await this.exigirDentroDeLaEscala(
        tx,
        cambios.impacto ?? antes.impacto,
        cambios.probabilidad ?? antes.probabilidad,
      );

      const campos = (Object.keys(ETIQUETAS) as (keyof EntradaActualizarUnidad)[]).filter(
        (campo) => cambios[campo] !== undefined && cambios[campo] !== antes[campo],
      );
      if (campos.length === 0) return;
      const datos = Object.fromEntries(campos.map((campo) => [campo, cambios[campo]]));
      await tx.unidadAuditable.update({ where: { id: antes.id }, data: datos });

      const entradas = campos.map((campo): EntradaHistorialPlan => ({
        accion: 'unidad.modificada',
        objeto: `Unidad ${codigo} · ${ETIQUETAS[campo]}`,
        antes: textoHistorial(antes[campo]),
        despues: textoHistorial(cambios[campo]),
        faseBorrador: true,
      }));
      await this.historial.registrar(tx, actor, plan.id, entradas);
      await this.bitacora.registrar(
        {
          accion: 'unidad.modificada',
          entidad: 'unidades_auditables',
          entidadId: antes.id,
          antes: Object.fromEntries(campos.map((campo) => [campo, antes[campo]])),
          despues: datos,
          actor,
        },
        tx,
      );
    });
  }

  async eliminar(anio: number, codigo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.planEditable(tx, anio);
      const unidad = await this.buscar(tx, plan.id, codigo);
      const actividades = await tx.actividadPlan.count({
        where: { planId: plan.id, codigoUnidad: codigo, eliminadoEn: null },
      });
      if (actividades > 0) {
        throw new ErrorDeNegocio(
          'UNIDAD_CON_ACTIVIDADES',
          'La unidad tiene actividades en el plan; elimínelas o muévalas primero',
          { actividades },
        );
      }
      await tx.unidadAuditable.delete({ where: { id: unidad.id } });
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'unidad.eliminada',
          objeto: `Unidad ${codigo}`,
          antes: `${unidad.nombre} (impacto ${String(unidad.impacto)}, probabilidad ${String(unidad.probabilidad)})`,
          faseBorrador: true,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'unidad.eliminada',
          entidad: 'unidades_auditables',
          entidadId: unidad.id,
          antes: { anio, codigo, nombre: unidad.nombre },
          actor,
        },
        tx,
      );
    });
  }

  // ───────────── Apoyo ─────────────

  private async planEditable(tx: Transaccion, anio: number) {
    const plan = await tx.planAuditoria.findFirst({ where: { anio, eliminadoEn: null } });
    if (!plan) throw new ErrorNoEncontrado('El plan no existe');
    const rechazo = puedeEditarse(comoEstadoPlan(plan.estado));
    if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);
    return plan;
  }

  private async buscar(tx: Transaccion, planId: string, codigo: string) {
    const unidad = await tx.unidadAuditable.findUnique({
      where: { planId_codigo: { planId, codigo } },
    });
    if (!unidad) throw new ErrorNoEncontrado('La unidad no existe');
    return unidad;
  }

  private async exigirDentroDeLaEscala(
    tx: Transaccion,
    impacto: number,
    probabilidad: number,
  ): Promise<void> {
    const { tamanoEscala } = await tx.configuracionAuditoria.findUniqueOrThrow({
      where: { id: 1 },
    });
    const campos: Record<string, string> = {};
    if (impacto > tamanoEscala) campos.impacto = 'FUERA_DE_ESCALA';
    if (probabilidad > tamanoEscala) campos.probabilidad = 'FUERA_DE_ESCALA';
    if (Object.keys(campos).length > 0) {
      throw new ErrorDeValidacion(campos, `El máximo de la escala es ${String(tamanoEscala)}`);
    }
  }
}
