import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  esquemaActualizarActividad,
  esquemaActualizarPlan,
  esquemaActualizarUnidad,
  esquemaAgregarDesdeCatalogo,
  esquemaAlternarMes,
  esquemaAnioPlan,
  esquemaAnularAprobacion,
  esquemaAprobarPlan,
  esquemaCerrarActividad,
  esquemaCrearActividad,
  esquemaDevolverPrograma,
  esquemaIniciarActividad,
  esquemaMotivoOpcional,
  esquemaRegistrarIndicador,
  esquemaConsultaCambiosPlan,
  esquemaConsultaSolicitudesCambio,
  esquemaCrearPlan,
  esquemaCrearSolicitudCambio,
  esquemaCrearUnidad,
  esquemaEliminarActividad,
  esquemaEliminarPlan,
  esquemaHorasAdicionales,
  esquemaIdentificador,
  esquemaParContexto,
  esquemaRechazarSolicitudCambio,
  esquemaRegistrarEnvio,
  type EntradaActualizarActividad,
  type EntradaActualizarPlan,
  type EntradaActualizarUnidad,
  type EntradaAgregarDesdeCatalogo,
  type EntradaAlternarMes,
  type ConsultaCambiosPlan,
  type ConsultaSolicitudesCambio,
  type EntradaAnularAprobacion,
  type EntradaAprobarPlan,
  type EntradaCerrarActividad,
  type EntradaCrearActividad,
  type EntradaDevolverPrograma,
  type EntradaIniciarActividad,
  type EntradaMotivoOpcional,
  type EntradaRegistrarIndicador,
  type EntradaCrearPlan,
  type EntradaCrearSolicitudCambio,
  type EntradaCrearUnidad,
  type EntradaEliminarActividad,
  type EntradaEliminarPlan,
  type EntradaHorasAdicionales,
  type EntradaRechazarSolicitudCambio,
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
import { historialACsv, HistorialPlanServicio } from './historial-plan.servicio.js';
import { PlanesAnalisisServicio } from './planes-analisis.servicio.js';
import { PlanesRepositorio, type PlanDetalle, type PlanResumen } from './planes.repositorio.js';
import { PlanesServicio } from './planes.servicio.js';
import { EjecucionServicio } from './ejecucion.servicio.js';
import { ExportacionPlanServicio } from './exportacion-plan.servicio.js';
import { IndicadoresServicio } from './indicadores.servicio.js';
import { SolicitudesCambioServicio } from './solicitudes-cambio.servicio.js';
import { UnidadesServicio } from './unidades.servicio.js';

const anioDeRuta = () => new TuberiaZod(esquemaAnioPlan);
const identificadorDeRuta = () => new TuberiaZod(esquemaIdentificador, '(identificador)');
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
    private readonly solicitudes: SolicitudesCambioServicio,
    private readonly ejecucion: EjecucionServicio,
    private readonly indicadores: IndicadoresServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly analisis: PlanesAnalisisServicio,
    private readonly exportacion: ExportacionPlanServicio,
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
  @Get(':anio/solicitudes-cambio')
  async listarSolicitudes(
    @ActorActual() actor: Actor,
    @Param('anio', anioDeRuta()) anio: number,
    @Query(new TuberiaZod(esquemaConsultaSolicitudesCambio)) consulta: ConsultaSolicitudesCambio,
  ) {
    return { datos: await this.solicitudes.listar(actor, anio, consulta) };
  }

  /** Historial del plan (RF-19). `?formato=csv` descarga todo el historial filtrado, listo para Excel. */
  @RequierePermiso('plan.ver')
  @Get(':anio/cambios')
  async cambios(
    @ActorActual() actor: Actor,
    @Param('anio', anioDeRuta()) anio: number,
    @Query(new TuberiaZod(esquemaConsultaCambiosPlan)) consulta: ConsultaCambiosPlan,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    if (consulta.formato === 'csv') {
      const { filas } = await this.historial.listar(actor, anio, consulta, true);
      void respuesta.header(
        'Content-Disposition',
        `attachment; filename="historial-paar-${String(anio)}.csv"`,
      );
      return new StreamableFile(Buffer.from(historialACsv(filas), 'utf-8'), {
        type: 'text/csv; charset=utf-8',
      });
    }
    const { filas, total } = await this.historial.listar(actor, anio, consulta);
    return { datos: filas, pagina: consulta.pagina, tamanoPagina: consulta.tamanoPagina, total };
  }

  /** Exporta el PAAR (RF-22): `?formato=xlsx` (por defecto) es el libro completo y `pdf` el resumen para el órgano aprobador. */
  @RequierePermiso('plan.ver')
  @Get(':anio/exportar')
  async exportar(
    @ActorActual() actor: Actor,
    @Param('anio', anioDeRuta()) anio: number,
    @Query(new TuberiaZod(z.object({ formato: z.enum(['xlsx', 'pdf']).default('xlsx') })))
    consulta: { formato: 'xlsx' | 'pdf' },
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const archivo = await this.exportacion.exportar(actor, anio, consulta.formato);
    void respuesta.header('Content-Disposition', `attachment; filename="${archivo.nombre}"`);
    return new StreamableFile(archivo.contenido, { type: archivo.tipo });
  }

  @RequierePermiso('plan.ver')
  @Get(':anio/indicadores')
  async listarIndicadores(@ActorActual() actor: Actor, @Param('anio', anioDeRuta()) anio: number) {
    return { datos: await this.indicadores.listar(actor, anio) };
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

  @RequierePermiso('plan.editar_borrador')
  @Post(':anio/listo')
  @HttpCode(204)
  async avisarListo(
    @Param('anio', anioDeRuta()) anio: number,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.servicio.avisarListo(anio, actor);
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

  // ───── Cambios al plan aprobado (F-03) ─────

  /** Pide un cambio; si lo pide la Jefatura se aplica de inmediato (`estado: aplicada`). */
  @RequierePermiso('plan.solicitar_cambio')
  @Post(':anio/solicitudes-cambio')
  async crearSolicitud(
    @Param('anio', anioDeRuta()) anio: number,
    @Body(new TuberiaZod(esquemaCrearSolicitudCambio)) entrada: EntradaCrearSolicitudCambio,
    @ActorActual() actor: Actor,
  ) {
    return { datos: await this.solicitudes.crear(anio, entrada, actor) };
  }

  @RequierePermiso('plan.resolver_cambio')
  @Post(':anio/solicitudes-cambio/:id/aprobar')
  @HttpCode(204)
  async aprobarSolicitud(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.solicitudes.aprobar(anio, id, actor);
  }

  @RequierePermiso('plan.resolver_cambio')
  @Post(':anio/solicitudes-cambio/:id/rechazar')
  @HttpCode(204)
  async rechazarSolicitud(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaRechazarSolicitudCambio)) entrada: EntradaRechazarSolicitudCambio,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.solicitudes.rechazar(anio, id, entrada.motivo, actor);
  }

  // ───── Indicadores manuales ─────

  /** Registra el valor de un indicador manual (RF-21); los automáticos se calculan solos. */
  @RequierePermiso('plan.editar_matriz')
  @Put(':anio/indicadores/:clave')
  @HttpCode(204)
  async registrarIndicador(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('clave') clave: string,
    @Body(new TuberiaZod(esquemaRegistrarIndicador)) entrada: EntradaRegistrarIndicador,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.indicadores.registrar(anio, clave, entrada.valor, actor);
  }

  // ───── Ejecución de actividades (F-02) ─────

  @RequierePermiso('actividad.iniciar')
  @Post(':anio/actividades/:id/iniciar')
  @HttpCode(200)
  async iniciarActividad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaIniciarActividad)) entrada: EntradaIniciarActividad,
    @ActorActual() actor: Actor,
  ) {
    return { datos: await this.ejecucion.iniciar(anio, id, entrada, actor) };
  }

  @RequierePermiso('actividad.aprobar_programa')
  @Post(':anio/actividades/:id/iniciar/aprobar')
  @HttpCode(204)
  async aprobarPrograma(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.ejecucion.aprobarPrograma(anio, id, actor);
  }

  @RequierePermiso('actividad.aprobar_programa')
  @Post(':anio/actividades/:id/iniciar/devolver')
  @HttpCode(204)
  async devolverPrograma(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaDevolverPrograma)) entrada: EntradaDevolverPrograma,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.ejecucion.devolverPrograma(anio, id, entrada.nota, actor);
  }

  @RequierePermiso('actividad.cerrar')
  @Post(':anio/actividades/:id/cerrar')
  @HttpCode(204)
  async cerrarActividad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaCerrarActividad)) entrada: EntradaCerrarActividad,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.ejecucion.cerrar(anio, id, entrada, actor);
  }

  @RequierePermiso('actividad.iniciar')
  @Post(':anio/actividades/:id/revertir-inicio')
  @HttpCode(204)
  async revertirInicio(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaMotivoOpcional)) entrada: EntradaMotivoOpcional,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.ejecucion.revertirInicio(anio, id, entrada?.motivo, actor);
  }

  @RequierePermiso('actividad.iniciar')
  @Post(':anio/actividades/:id/reabrir')
  @HttpCode(204)
  async reabrirActividad(
    @Param('anio', anioDeRuta()) anio: number,
    @Param('id', identificadorDeRuta()) id: string,
    @Body(new TuberiaZod(esquemaMotivoOpcional)) entrada: EntradaMotivoOpcional,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.ejecucion.reabrir(anio, id, entrada?.motivo, actor);
  }
}
