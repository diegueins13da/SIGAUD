import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  esquemaActaRiesgo,
  esquemaActualizarAvance,
  esquemaAgregarEnlacePapel,
  esquemaActualizarHallazgo,
  esquemaConsultaHallazgos,
  esquemaCrearHallazgo,
  esquemaEliminarHallazgo,
  esquemaIdentificador,
  esquemaMotivoRiesgo,
  esquemaNotaHallazgo,
  esquemaReabrirHallazgo,
  esquemaRegistrarVerificacion,
  esquemaSolicitarReprogramacion,
  esquemaResponderHallazgo,
  type ConsultaHallazgos,
  type EntradaActaRiesgo,
  type EntradaActualizarAvance,
  type EntradaMotivoRiesgo,
  type EntradaNotaHallazgo,
  type EntradaReabrirHallazgo,
  type EntradaRegistrarVerificacion,
  type EntradaSolicitarReprogramacion,
  type EntradaResponderHallazgo,
  type EntradaActualizarHallazgo,
  type EntradaCrearHallazgo,
  type EntradaEliminarHallazgo,
} from '@sigaud/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { tablaACsv } from '../../comun/csv.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import {
  ENCABEZADO_EXPORTACION,
  filaDeExportacion,
  presentarDetalleHallazgo,
  presentarResumenHallazgo,
} from './hallazgos.presentacion.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { HallazgosServicio } from './hallazgos.servicio.js';
import { VerificacionPosteriorServicio } from './verificacion-posterior.servicio.js';
import { ReprogramacionServicio } from './reprogramacion.servicio.js';
import { CierreHallazgoServicio } from './cierre-hallazgo.servicio.js';
import { ErrorDeValidacion } from '../../comun/errores.js';
import { EvidenciasServicio, type EvidenciaSubida } from './evidencias.servicio.js';
import { RespuestaHallazgoServicio } from './respuesta-hallazgo.servicio.js';
import { RiesgoAsumidoServicio } from './riesgo-asumido.servicio.js';

const identificador = () => new TuberiaZod(esquemaIdentificador, '(identificador)');

/** Rutas de `/api/v1/hallazgos` (05 §4.6). La respuesta, el plan, las evidencias y el cierre llegan con T-507 a T-512. */
@Controller('hallazgos')
export class HallazgosControlador {
  constructor(
    private readonly hallazgos: HallazgosRepositorio,
    private readonly servicio: HallazgosServicio,
    private readonly respuestas: RespuestaHallazgoServicio,
    private readonly riesgos: RiesgoAsumidoServicio,
    private readonly evidencias: EvidenciasServicio,
    private readonly cierre: CierreHallazgoServicio,
    private readonly reprogramaciones: ReprogramacionServicio,
    private readonly verificaciones: VerificacionPosteriorServicio,
  ) {}

  /** Lista paginada; con `?formato=csv` descarga todo lo filtrado, listo para Excel. */
  @RequierePermiso('hallazgo.ver')
  @Get()
  async listar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaHallazgos)) consulta: ConsultaHallazgos,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const contexto = await this.hallazgos.contextoAlertas(actor);
    if (consulta.formato === 'csv') {
      const filas = await this.hallazgos.listarTodos(actor, consulta, contexto);
      void respuesta.header('Content-Disposition', 'attachment; filename="hallazgos.csv"');
      return new StreamableFile(
        Buffer.from(
          tablaACsv(
            ENCABEZADO_EXPORTACION,
            filas.map((fila) => filaDeExportacion(fila, contexto)),
          ),
          'utf-8',
        ),
        { type: 'text/csv; charset=utf-8' },
      );
    }
    const { filas, total } = await this.hallazgos.listar(actor, consulta, contexto);
    return {
      datos: filas.map((fila) => presentarResumenHallazgo(fila, actor, contexto)),
      pagina: consulta.pagina,
      tamanoPagina: consulta.tamanoPagina,
      total,
    };
  }

  @RequierePermiso('hallazgo.ver')
  @Get(':id')
  async obtener(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    const contexto = await this.hallazgos.contextoAlertas(actor);
    return {
      datos: presentarDetalleHallazgo(await this.hallazgos.obtener(actor, id), actor, contexto),
    };
  }

  /** Quién abrió cada evidencia y cuándo (RF-46, RF-52). Para el equipo de auditoría; el resto recibe una lista vacía. */
  @RequierePermiso('hallazgo.ver')
  @Get(':id/accesos-evidencias')
  async accesosAEvidencias(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    return { datos: await this.hallazgos.accesosAEvidencias(actor, id) };
  }

  @RequierePermiso('hallazgo.crear')
  @Post()
  async crear(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCrearHallazgo)) entrada: EntradaCrearHallazgo,
  ) {
    return { datos: await this.servicio.crear(entrada, actor) };
  }

  @RequierePermiso('hallazgo.editar')
  @HttpCode(204)
  @Patch(':id')
  async actualizar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarHallazgo)) entrada: EntradaActualizarHallazgo,
  ): Promise<void> {
    await this.servicio.actualizar(id, entrada, actor);
  }

  @RequierePermiso('hallazgo.eliminar')
  @HttpCode(204)
  @Delete(':id')
  async eliminar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaEliminarHallazgo)) entrada: EntradaEliminarHallazgo,
  ): Promise<void> {
    await this.servicio.eliminar(id, entrada.motivo, actor);
  }

  // ───── Respuesta de la administración (F-05) ─────

  /** El área acepta con un plan, discrepa o propone asumir el riesgo. La respuesta dice si exige la Jefatura. */
  @RequierePermiso('hallazgo.responder')
  @HttpCode(200)
  @Post(':id/respuesta')
  async responder(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaResponderHallazgo)) entrada: EntradaResponderHallazgo,
  ) {
    return { datos: await this.respuestas.responder(id, entrada, actor) };
  }

  /** El servicio decide el nivel: el auditor dueño y, si la fecha excede el plazo, después la Jefatura. */
  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/plan-accion/aprobar')
  async aprobarPlan(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.respuestas.aprobarPlan(id, actor);
  }

  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/plan-accion/devolver')
  async devolverPlan(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaNotaHallazgo)) entrada: EntradaNotaHallazgo,
  ): Promise<void> {
    await this.respuestas.devolverPlan(id, entrada.nota, actor);
  }

  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/discrepancia/mantener')
  async mantenerHallazgo(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaNotaHallazgo)) entrada: EntradaNotaHallazgo,
  ): Promise<void> {
    await this.respuestas.mantenerHallazgo(id, entrada.nota, actor);
  }

  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/discrepancia/aceptar')
  async aceptarDescargo(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.respuestas.aceptarDescargo(id, actor);
  }

  // ───── Riesgo asumido (RF-44, SoD-7) ─────

  @RequierePermiso('riesgo_asumido.aprobar')
  @HttpCode(204)
  @Post(':id/riesgo-asumido/aprobar')
  async aprobarRiesgo(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.riesgos.aprobar(id, actor);
  }

  @RequierePermiso('riesgo_asumido.aprobar')
  @HttpCode(204)
  @Post(':id/riesgo-asumido/rechazar')
  async rechazarRiesgo(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaMotivoRiesgo)) entrada: EntradaMotivoRiesgo,
  ): Promise<void> {
    await this.riesgos.rechazar(id, entrada.motivo, actor);
  }

  @RequierePermiso('riesgo_asumido.tomar_conocimiento')
  @HttpCode(204)
  @Post(':id/riesgo-asumido/tomar-conocimiento')
  async tomarConocimiento(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActaRiesgo)) entrada: EntradaActaRiesgo,
  ): Promise<void> {
    await this.riesgos.tomarConocimiento(id, entrada.acta, actor);
  }

  // ───── Avance y evidencias del área (F-06) ─────

  @RequierePermiso('avance.actualizar')
  @HttpCode(204)
  @Patch(':id/avance')
  async actualizarAvance(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarAvance)) entrada: EntradaActualizarAvance,
  ): Promise<void> {
    await this.evidencias.registrarAvance(id, entrada.porcentajeAvance, actor);
  }

  /**
   * Sube una o varias evidencias (*multipart*, campo `archivo`) o registra un enlace de SharePoint
   * (`{nombre, url}` en JSON). Un nombre ya usado se guarda como una versión nueva.
   */
  @RequierePermiso('evidencia.subir')
  @Post(':id/evidencias')
  async subirEvidencias(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Req() peticion: FastifyRequest,
    @Body() cuerpo: unknown,
  ) {
    const subidas: EvidenciaSubida[] = [];
    if (!peticion.isMultipart()) {
      const analizado = esquemaAgregarEnlacePapel.safeParse(cuerpo);
      if (!analizado.success) {
        throw new ErrorDeValidacion(
          Object.fromEntries(
            analizado.error.issues.map((problema) => [
              String(problema.path[0] ?? 'cuerpo'),
              'INVALIDO',
            ]),
          ),
        );
      }
      subidas.push(await this.evidencias.agregarEnlace(id, analizado.data, actor));
      return { datos: { evidencias: subidas } };
    }
    for await (const parte of peticion.parts()) {
      if (parte.type !== 'file') continue;
      try {
        subidas.push(
          await this.evidencias.subirArchivo(
            id,
            {
              flujo: parte.file,
              nombreOriginal: parte.filename,
              fueTruncado: () => parte.file.truncated,
            },
            actor,
          ),
        );
      } catch (error) {
        // Se vacía lo que falta del archivo para no dejar la subida colgada.
        parte.file.resume();
        throw error;
      }
    }
    if (subidas.length === 0) throw new ErrorDeValidacion({ archivo: 'REQUERIDO' });
    return { datos: { evidencias: subidas } };
  }

  @RequierePermiso('evidencia.enviar')
  @HttpCode(204)
  @Post(':id/evidencias/enviar')
  async enviarEvidencias(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.evidencias.enviar(id, actor);
  }

  @RequierePermiso('evidencia.enviar')
  @HttpCode(204)
  @Post(':id/evidencias/retirar')
  async retirarEnvio(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.evidencias.retirar(id, actor);
  }

  // ───── Revisión de evidencias y cierre en dos niveles (RF-47) ─────

  /** 1.er nivel: el auditor dueño valida. Un hallazgo de riesgo alto pasa a la Jefatura; los demás se cierran. */
  @RequierePermiso('evidencia.validar')
  @HttpCode(204)
  @Post(':id/evidencias/validar')
  async validarEvidencias(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.cierre.validar(id, actor);
  }

  @RequierePermiso('evidencia.validar')
  @HttpCode(204)
  @Post(':id/evidencias/devolver')
  async devolverEvidencias(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaNotaHallazgo)) entrada: EntradaNotaHallazgo,
  ): Promise<void> {
    await this.cierre.devolverEvidencias(id, entrada.nota, actor);
  }

  /** 2.º nivel: la Jefatura aprueba el cierre de un hallazgo de riesgo alto. */
  @RequierePermiso('evidencia.aprobar_cierre')
  @HttpCode(204)
  @Post(':id/cierre/aprobar')
  async aprobarCierre(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.cierre.aprobarCierre(id, actor);
  }

  @RequierePermiso('evidencia.aprobar_cierre')
  @HttpCode(204)
  @Post(':id/cierre/devolver')
  async devolverCierre(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaNotaHallazgo)) entrada: EntradaNotaHallazgo,
  ): Promise<void> {
    await this.cierre.devolverCierre(id, entrada.nota, actor);
  }

  @RequierePermiso('hallazgo.reabrir')
  @HttpCode(204)
  @Post(':id/reabrir')
  async reabrir(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaReabrirHallazgo)) entrada: EntradaReabrirHallazgo,
  ): Promise<void> {
    await this.cierre.reabrir(id, entrada.motivo, actor);
  }

  // ───── Reprogramación (F-07, RF-48) ─────

  /** El área pide una fecha compromiso nueva; la respuesta dice quién la aprobará (`nivel`). */
  @RequierePermiso('reprogramacion.solicitar')
  @HttpCode(200)
  @Post(':id/reprogramaciones')
  async solicitarReprogramacion(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaSolicitarReprogramacion)) entrada: EntradaSolicitarReprogramacion,
  ) {
    return { datos: await this.reprogramaciones.solicitar(id, entrada, actor) };
  }

  // ───── Verificación posterior y reincidencia (F-08, RF-49) ─────

  /** El auditor dueño registra «confirmada» o «reincidente»; con reincidencia nace el hallazgo `<original>-R`. */
  @RequierePermiso('verificacion.registrar')
  @HttpCode(200)
  @Post(':id/verificacion')
  async registrarVerificacion(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaRegistrarVerificacion)) entrada: EntradaRegistrarVerificacion,
  ) {
    return { datos: await this.verificaciones.registrar(id, entrada, actor) };
  }
}
