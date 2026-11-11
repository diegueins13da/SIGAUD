import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import {
  esquemaActualizarActividad,
  esquemaActualizarPlan,
  esquemaActualizarUnidad,
  esquemaAgregarDesdeCatalogo,
  esquemaAlternarMes,
  esquemaAnioPlan,
  esquemaAnularAprobacion,
  esquemaAprobarPlan,
  esquemaCrearActividad,
  esquemaCrearPlan,
  esquemaCrearUnidad,
  esquemaEliminarActividad,
  esquemaEliminarPlan,
  esquemaHorasAdicionales,
  esquemaIdentificador,
  esquemaParContexto,
  esquemaRegistrarEnvio,
  type EntradaActualizarActividad,
  type EntradaActualizarPlan,
  type EntradaActualizarUnidad,
  type EntradaAgregarDesdeCatalogo,
  type EntradaAlternarMes,
  type EntradaAnularAprobacion,
  type EntradaAprobarPlan,
  type EntradaCrearActividad,
  type EntradaCrearPlan,
  type EntradaCrearUnidad,
  type EntradaEliminarActividad,
  type EntradaEliminarPlan,
  type EntradaHorasAdicionales,
  type EntradaRegistrarEnvio,
  type RespuestaPlan,
} from '@sigaud/shared';
import { z } from 'zod';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { formatearFechaNegocio } from '../../comun/fechas.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { ActividadesServicio } from './actividades.servicio.js';
import { comoEstadoPlan } from './planes.datos.js';
import { PlanesAnalisisServicio } from './planes-analisis.servicio.js';
import { PlanesRepositorio, type PlanDetalle, type PlanResumen } from './planes.repositorio.js';
import { PlanesServicio } from './planes.servicio.js';
import { UnidadesServicio } from './unidades.servicio.js';

const anioDeRuta = () => new TuberiaZod(esquemaAnioPlan);
const identificadorDeRuta = () => new TuberiaZod(esquemaIdentificador);
const codigoDeRuta = () =>
  new TuberiaZod(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z][A-Z0-9]{0,9}$/),
  );

function presentarResumenPlan(plan: PlanResumen) {
  return {
    anio: plan.anio,
    estado: comoEstadoPlan(plan.estado),
    numeroActaAprobacion: plan.numeroActaAprobacion,
    enviadoEn: plan.enviadoEn ? formatearFechaNegocio(plan.enviadoEn) : null,
    version: plan.version,
  };
}

const esquemaContexto = z.array(esquemaParContexto);

/** El `contexto` es JSON libre en la base: solo se entregan los pares válidos. */
function presentarContexto(contexto: unknown): { etiqueta: string; valor: string }[] {
  const analizado = esquemaContexto.safeParse(contexto);
  return analizado.success ? analizado.data : [];
}

/** Rutas de `/api/v1/planes` (05 §4.4): el plan, su matriz de riesgos, las actividades y el cronograma. */
@Controller('planes')
export class PlanesControlador {
  constructor(
    private readonly planes: PlanesRepositorio,
    private readonly servicio: PlanesServicio,
    private readonly unidades: UnidadesServicio,
    private readonly actividades: ActividadesServicio,
    private readonly analisis: PlanesAnalisisServicio,
    private readonly prisma: PrismaServicio,
  ) {}

  // ───── Consulta ─────

  @RequierePermiso('plan.ver')
  @Get()
  async listar(@ActorActual() actor: Actor) {
    return { datos: (await this.planes.listar(actor)).map(presentarResumenPlan) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio')
  async obtener(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const configuracion = await this.prisma.configuracionAuditoria.findUniqueOrThrow({
      where: { id: 1 },
    });
    return { datos: this.presentarDetalle(plan, configuracion.fechaLimiteEnvio) };
  }

  private presentarDetalle(plan: PlanDetalle, fechaLimiteEnvio: string | null): RespuestaPlan {
    return {
      ...presentarResumenPlan(plan),
      aprobadoEn: plan.aprobadoEn ? plan.aprobadoEn.toISOString() : null,
      origen: plan.origen,
      contexto: presentarContexto(plan.contexto),
      objetivos: plan.objetivos,
      brechas: plan.brechas,
      capacidad: plan.capacidad
        ? {
            personas: plan.capacidad.personas,
            diasLaborables: plan.capacidad.diasLaborables,
            horasPorDia: plan.capacidad.horasPorDia,
            horasCapacitacion: plan.capacidad.horasCapacitacion,
            porcentajeAdministracion: plan.capacidad.porcentajeAdministracion,
            porcentajeReserva: plan.capacidad.porcentajeReserva,
          }
        : null,
      cantidadUnidades: plan._count.unidades,
      cantidadActividades: plan._count.actividades,
      fechaLimiteEnvio,
    };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/unidades')
  async listarUnidades(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.analisis.unidades(actor, anio) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/actividades')
  async listarActividades(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.actividades.listar(actor, anio) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/catalogo-normativo')
  async catalogoNormativo(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.actividades.catalogo(actor, anio) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/mapa-calor')
  async mapaCalor(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.analisis.mapaCalor(actor, anio) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/prioridad')
  async prioridad(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.analisis.prioridad(actor, anio) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/capacidad')
  async capacidad(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.analisis.capacidad(actor, anio) };
  }

  // ───── Crear, editar y eliminar ─────

  @RequierePermiso('plan.crear')
  @Post()
  async crear(
    @Body(new TuberiaZod(esquemaCrearPlan)) entrada: EntradaCrearPlan,
    @ActorActual() actor: Actor,
  ) {
    return { datos: await this.servicio.crear(entrada, actor) };
  }

  @RequierePermiso('plan.editar_matriz')
  @Patch(':anio')
  @HttpCode(204)
  async actualizar(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaActualizarPlan)) entrada: EntradaActualizarPlan,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.servicio.actualizar(anio, entrada, actor);
  }

  @RequierePermiso('plan.eliminar_borrador')
  @Delete(':anio')
  @HttpCode(204)
  async eliminar(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaEliminarPlan)) entrada: EntradaEliminarPlan,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.servicio.eliminar(anio, entrada?.motivo, actor);
  }

  @RequierePermiso('plan.editar_matriz')
  @Put(':anio/horas-adicionales')
  @HttpCode(204)
  async guardarHorasAdicionales(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaHorasAdicionales)) entrada: EntradaHorasAdicionales,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.servicio.guardarHorasAdicionales(anio, entrada, actor);
  }

  // ───── Aprobación ─────

  @RequierePermiso('plan.aprobar')
  @Post(':anio/aprobar')
  @HttpCode(204)
  async aprobar(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaAprobarPlan)) entrada: EntradaAprobarPlan,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.servicio.aprobar(anio, entrada.acta, actor);
  }

  @RequierePermiso('plan.anular_aprobacion')
  @Post(':anio/anular-aprobacion')
  @HttpCode(204)
  async anularAprobacion(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaAnularAprobacion)) entrada: EntradaAnularAprobacion,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.servicio.anularAprobacion(anio, entrada.motivo, actor);
  }

  @RequierePermiso('plan.registrar_envio')
  @Post(':anio/envio')
  @HttpCode(200)
  async registrarEnvio(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaRegistrarEnvio)) entrada: EntradaRegistrarEnvio,
    @ActorActual() actor: Actor,
  ) {
    return { datos: await this.servicio.registrarEnvio(anio, entrada.enviadoEl, actor) };
  }

  // ───── Matriz de riesgos ─────

  @RequierePermiso('plan.editar_matriz')
  @Post(':anio/unidades')
  async crearUnidad(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaCrearUnidad)) entrada: EntradaCrearUnidad,
    @ActorActual() actor: Actor,
  ) {
    return { datos: { codigo: await this.unidades.crear(anio, entrada, actor) } };
  }

  @RequierePermiso('plan.editar_matriz')
  @Patch(':anio/unidades/:codigo')
  @HttpCode(204)
  async actualizarUnidad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('codigo', codigoDeRuta()) codigo: string,
    @Body(new TuberiaZod(esquemaActualizarUnidad)) entrada: EntradaActualizarUnidad,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.unidades.actualizar(anio, codigo, entrada, actor);
  }

  @RequierePermiso('plan.editar_matriz')
  @Delete(':anio/unidades/:codigo')
  @HttpCode(204)
  async eliminarUnidad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('codigo', codigoDeRuta()) codigo: string,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.unidades.eliminar(anio, codigo, actor);
  }

  // ───── Actividades y cronograma ─────

  @RequierePermiso('plan.editar_borrador')
  @Post(':anio/actividades')
  async crearActividad(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaCrearActividad)) entrada: EntradaCrearActividad,
    @ActorActual() actor: Actor,
  ) {
    return { datos: { id: await this.actividades.crear(anio, entrada, actor) } };
  }

  @RequierePermiso('plan.editar_borrador')
  @Post(':anio/actividades/desde-catalogo')
  @HttpCode(200)
  async agregarDesdeCatalogo(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaAgregarDesdeCatalogo)) entrada: EntradaAgregarDesdeCatalogo,
    @ActorActual() actor: Actor,
  ) {
    return {
      datos: await this.actividades.agregarDesdeCatalogo(
        anio,
        entrada.actividadesNormativasIds,
        actor,
      ),
    };
  }

  @RequierePermiso('plan.editar_borrador')
  @Patch(':anio/actividades/:id')
  @HttpCode(204)
  async actualizarActividad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaActualizarActividad)) entrada: EntradaActualizarActividad,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.actividades.actualizar(anio, id, entrada, actor);
  }

  @RequierePermiso('plan.editar_borrador')
  @Post(':anio/actividades/:id/meses')
  @HttpCode(204)
  async alternarMes(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaAlternarMes)) entrada: EntradaAlternarMes,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.actividades.alternarMes(anio, id, entrada, actor);
  }

  @RequierePermiso('plan.editar_borrador')
  @Delete(':anio/actividades/:id')
  @HttpCode(204)
  async eliminarActividad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaEliminarActividad)) entrada: EntradaEliminarActividad,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.actividades.eliminar(anio, id, entrada?.motivo, actor);
  }
}
