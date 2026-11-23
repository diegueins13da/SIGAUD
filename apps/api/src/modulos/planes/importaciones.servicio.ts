import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  tienePermiso,
  type EntradaConfirmarImportacion,
  type ModoImportacionPlan,
  type RespuestaImportacion,
  type ResultadoImportacion,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import {
  analizarLibro,
  horasTotales,
  normalizar,
  type ResultadoAnalisis,
} from '../../dominio/importacion-plan.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { ActividadesServicio } from './actividades.servicio.js';
import { HistorialPlanServicio } from './historial-plan.servicio.js';
import { ACTIVIDAD_VIGENTE, obtenerPlanEditable } from './planes.datos.js';
import { CAPACIDAD_INICIAL, contextoDeOrganizacion } from './planes.servicio.js';
import {
  ArchivoNoLegible,
  TAMANO_MAXIMO_ARCHIVO_IMPORTACION,
  leerArchivoDeImportacion,
  plantillaActividadesCsv,
} from './lectura-archivo.js';

type Transaccion = Prisma.TransactionClient;

/** Cuánto vive una vista previa sin confirmar. */
const VIGENCIA_VISTA_PREVIA_MS = 24 * 3_600_000;
const TIEMPO_MAXIMO_TRANSACCION_MS = 120_000;

interface DatosGuardados {
  readonly modo: ModoImportacionPlan;
  readonly anio: number;
  readonly analisis: ResultadoAnalisis;
}

const clave = (unidad: string | null, tipo: string, nombre: string): string =>
  `${unidad ?? ''}|${tipo}|${normalizar(nombre)}`;

/**
 * Importación del PAAR desde Excel o CSV (RF-14, CA-01.1) en dos pasos: analizar el archivo y mostrar la vista previa
 * con sus advertencias, y confirmar lo que la persona vio. Entre un paso y otro no se guarda nada del plan; lo analizado
 * queda en `importaciones` (con quién lo subió) y vence en 24 horas.
 */
@Injectable()
export class ImportacionesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly actividades: ActividadesServicio,
    private readonly reloj: Reloj,
  ) {}

  // ───── Paso 1: analizar ─────

  async analizar(
    actor: Actor,
    entrada: { contenido: Buffer; nombreArchivo: string; modo: ModoImportacionPlan; anio: number },
  ): Promise<RespuestaImportacion> {
    if (entrada.contenido.length === 0) throw new ErrorDeValidacion({ archivo: 'REQUERIDO' });
    if (entrada.contenido.length > TAMANO_MAXIMO_ARCHIVO_IMPORTACION) {
      throw new ErrorDeNegocio('ARCHIVO_MUY_GRANDE', 'El archivo pesa más de 5 MB');
    }
    const plan = await this.prisma.planAuditoria.findFirst({
      where: { anio: entrada.anio, eliminadoEn: null },
      include: {
        unidades: { select: { codigo: true } },
        actividades: { where: ACTIVIDAD_VIGENTE },
      },
    });
    if (entrada.modo === 'actividades' && !plan) {
      throw new ErrorNoEncontrado(
        `No hay un plan de ${String(entrada.anio)}: importe el plan completo`,
      );
    }
    if (plan && plan.estado !== 'borrador') {
      throw new ErrorDeNegocio(
        'PLAN_BLOQUEADO',
        'El plan ya está aprobado: los cambios entran como solicitudes',
      );
    }

    let hojas;
    try {
      hojas = await leerArchivoDeImportacion(entrada.contenido, entrada.nombreArchivo);
    } catch (error) {
      if (error instanceof ArchivoNoLegible) {
        throw new ErrorDeNegocio('ARCHIVO_NO_LEGIBLE', error.message);
      }
      throw error;
    }
    const [integrantes, configuracion] = await Promise.all([
      this.prisma.integranteEquipoAuditoria.findMany({
        where: { activo: true },
        select: { codigo: true, nombre: true },
      }),
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { tamanoEscala: true },
      }),
    ]);
    const analisis = analizarLibro(
      hojas,
      {
        integrantes,
        tamanoEscala: configuracion.tamanoEscala,
        unidadesExistentes: plan?.unidades.map((unidad) => unidad.codigo) ?? [],
      },
      entrada.modo,
    );

    const guardada = await this.prisma.importacion.create({
      data: {
        tipo: entrada.modo === 'completo' ? 'plan_completo' : 'actividades_plan',
        nombreArchivo: entrada.nombreArchivo,
        resumen: {
          unidades: analisis.unidades.length,
          actividades: analisis.actividades.length,
          horas: horasTotales(analisis.actividades),
          confirmada: false,
        },
        advertencias: analisis.advertencias as unknown as Prisma.InputJsonValue,
        datos: {
          modo: entrada.modo,
          anio: entrada.anio,
          analisis,
        } as unknown as Prisma.InputJsonValue,
        creadoPor: actor.usuarioId,
      },
    });
    await this.bitacora.registrar({
      accion: 'plan.importacion_analizada',
      entidad: 'importaciones',
      entidadId: guardada.id,
      despues: { archivo: entrada.nombreArchivo, modo: entrada.modo, anio: entrada.anio },
      actor,
    });
    return this.presentar(
      guardada.id,
      entrada.nombreArchivo,
      { modo: entrada.modo, anio: entrada.anio, analisis },
      plan
        ? {
            unidades: new Set(plan.unidades.map((u) => u.codigo)),
            trabajos: new Set(plan.actividades.map((a) => clave(a.codigoUnidad, a.tipo, a.nombre))),
          }
        : undefined,
    );
  }

  private presentar(
    id: string,
    nombreArchivo: string,
    datos: DatosGuardados,
    existente: { unidades: ReadonlySet<string>; trabajos: ReadonlySet<string> } | undefined,
  ): RespuestaImportacion {
    const { analisis } = datos;
    const repetida = (a: ResultadoAnalisis['actividades'][number]): boolean =>
      existente?.trabajos.has(clave(a.codigoUnidad, a.tipo, a.nombre)) ?? false;
    return {
      importacionId: id,
      modo: datos.modo,
      anio: datos.anio,
      nombreArchivo,
      planExiste: existente !== undefined,
      unidades: analisis.unidades.map((unidad) => ({
        codigo: unidad.codigo,
        nombre: unidad.nombre,
        impacto: unidad.impacto,
        probabilidad: unidad.probabilidad,
        puntaje: unidad.impacto * unidad.probabilidad,
        esNormativa: unidad.esNormativa,
        existe: existente?.unidades.has(unidad.codigo) ?? false,
      })),
      actividades: analisis.actividades.map((actividad) => ({
        tipo: actividad.tipo,
        codigoUnidad: actividad.codigoUnidad,
        nombre: actividad.nombre,
        meses: [...actividad.meses],
        textoPeriodo: actividad.textoPeriodo,
        horas: actividad.horas.map((h) => ({ codigo: h.codigoIntegrante, horas: h.horas })),
        totalHoras: actividad.totalHoras,
        repetida: repetida(actividad),
      })),
      advertencias: analisis.advertencias.map((a) => ({ ...a })),
      filasCronograma: analisis.filasCronograma,
      resumen: {
        unidades: analisis.unidades.length,
        actividades: analisis.actividades.length,
        horasTotales: horasTotales(analisis.actividades),
        sinMeses: analisis.actividades.filter((a) => a.meses.length === 0).length,
        repetidas: analisis.actividades.filter(repetida).length,
        omitidas: analisis.advertencias.filter((a) => a.omitida).length,
        trae: {
          capacidad: analisis.capacidad !== null,
          contexto: analisis.contexto.length > 0,
          objetivos: analisis.objetivos.length,
          brechas: analisis.brechas.length,
          horasAdicionales: analisis.horasAdicionales.length,
        },
      },
    };
  }

  // ───── Paso 2: confirmar ─────

  async confirmar(
    actor: Actor,
    importacionId: string,
    entrada: EntradaConfirmarImportacion,
  ): Promise<ResultadoImportacion> {
    const registro = await this.prisma.importacion.findUnique({ where: { id: importacionId } });
    // Una vista previa es de quien la subió; para los demás no existe.
    if (registro?.creadoPor !== actor.usuarioId) {
      throw new ErrorNoEncontrado('La importación no existe');
    }
    if (this.reloj.ahora().getTime() - registro.creadoEn.getTime() > VIGENCIA_VISTA_PREVIA_MS) {
      throw new ErrorNoEncontrado('La vista previa venció: suba el archivo de nuevo');
    }
    const resumen = (registro.resumen ?? {}) as { confirmada?: boolean };
    if (resumen.confirmada === true) {
      throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'Esta importación ya se confirmó');
    }
    const datos = registro.datos as unknown as DatosGuardados | null;
    if (!datos) throw new ErrorNoEncontrado('La importación no tiene datos');
    const { analisis, modo } = datos;
    if (analisis.unidades.length === 0 && analisis.actividades.length === 0) {
      throw new ErrorDeNegocio(
        'IMPORTACION_VACIA',
        'El archivo no trae unidades ni trabajos que importar',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const resultado = await this.aplicar(
            tx,
            actor,
            registro.nombreArchivo,
            modo,
            analisis,
            entrada,
          );
          await tx.importacion.update({
            where: { id: importacionId },
            data: { resumen: { ...resumen, confirmada: true, resultado } },
          });
          return resultado;
        },
        { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorDeNegocio(
          'PLAN_ANIO_EXISTE',
          `Ya existe un plan para ${String(entrada.anioDestino)}`,
        );
      }
      throw error;
    }
  }

  private async aplicar(
    tx: Transaccion,
    actor: Actor,
    nombreArchivo: string,
    modo: ModoImportacionPlan,
    analisis: ResultadoAnalisis,
    entrada: EntradaConfirmarImportacion,
  ): Promise<ResultadoImportacion> {
    const existente = await tx.planAuditoria.findFirst({
      where: { anio: entrada.anioDestino, eliminadoEn: null },
    });
    let planCreado = false;
    let plan: { id: string; anio: number };
    if (existente) {
      plan = await obtenerPlanEditable(tx, entrada.anioDestino);
    } else {
      if (modo !== 'completo') {
        throw new ErrorNoEncontrado(`No hay un plan de ${String(entrada.anioDestino)}`);
      }
      if (!tienePermiso(actor.rolBase, 'plan.crear')) {
        throw new ErrorProhibido('PROHIBIDO', 'El rol no puede crear un plan nuevo');
      }
      plan = await this.crearPlan(tx, actor, nombreArchivo, analisis, entrada.anioDestino);
      planCreado = true;
    }

    // Integrantes por código: el equipo pudo cambiar entre la vista previa y la confirmación.
    const integrantes = new Map(
      (
        await tx.integranteEquipoAuditoria.findMany({
          where: { activo: true },
          select: { id: true, codigo: true },
        })
      ).map((integrante) => [integrante.codigo.toUpperCase(), integrante.id]),
    );

    // Unidades: las que el plan ya tiene se dejan como están.
    const codigosExistentes = new Set(
      (
        await tx.unidadAuditable.findMany({ where: { planId: plan.id }, select: { codigo: true } })
      ).map((unidad) => unidad.codigo),
    );
    const nuevas = analisis.unidades.filter((unidad) => !codigosExistentes.has(unidad.codigo));
    if (nuevas.length > 0) {
      await tx.unidadAuditable.createMany({
        data: nuevas.map((unidad) => ({
          planId: plan.id,
          codigo: unidad.codigo,
          nombre: unidad.nombre,
          duenoProceso: unidad.duenoProceso,
          normativa: unidad.normativa,
          impacto: unidad.impacto,
          probabilidad: unidad.probabilidad,
          ultimaAuditoria: unidad.ultimaAuditoria,
          esNormativa: unidad.esNormativa,
          justificacion: unidad.justificacion,
        })),
      });
    }

    // Trabajos: con «omitir repetidas» se deja el que el plan ya tenía (misma unidad, tipo y nombre).
    const yaEstan = new Set(
      (await tx.actividadPlan.findMany({ where: { planId: plan.id, ...ACTIVIDAD_VIGENTE } })).map(
        (a) => clave(a.codigoUnidad, a.tipo, a.nombre),
      ),
    );
    let creadas = 0;
    let omitidas = 0;
    for (const actividad of analisis.actividades) {
      if (
        entrada.estrategia === 'omitir_repetidas' &&
        yaEstan.has(clave(actividad.codigoUnidad, actividad.tipo, actividad.nombre))
      ) {
        omitidas += 1;
        continue;
      }
      const horas = actividad.horas.flatMap((registro) => {
        const integranteId = integrantes.get(registro.codigoIntegrante.toUpperCase());
        return integranteId ? [{ integranteId, horas: registro.horas }] : [];
      });
      await this.actividades.crearEnTransaccion(
        tx,
        plan,
        {
          nombre: actividad.nombre,
          objetivo: actividad.objetivo,
          tipo: actividad.tipo,
          codigoUnidad: actividad.codigoUnidad,
          meses: [...actividad.meses],
          textoPeriodo: actividad.textoPeriodo,
          solicitadaPor: actividad.solicitadaPor,
          fechaSolicitud: actividad.fechaSolicitud,
          horas,
        },
        actor,
        { faseBorrador: true, omitirHistorial: true },
      );
      creadas += 1;
    }

    if (planCreado && analisis.horasAdicionales.length > 0) {
      const filas = analisis.horasAdicionales.flatMap((registro) => {
        const integranteId = integrantes.get(registro.codigoIntegrante.toUpperCase());
        return integranteId
          ? [
              {
                planId: plan.id,
                integranteId,
                horasSeguimiento: registro.horasSeguimiento,
                horasInformes: registro.horasInformes,
              },
            ]
          : [];
      });
      if (filas.length > 0) await tx.horasAdicionalesPlan.createMany({ data: filas });
    }

    const resultado: ResultadoImportacion = {
      anio: plan.anio,
      planCreado,
      unidadesCreadas: nuevas.length,
      unidadesOmitidas: analisis.unidades.length - nuevas.length,
      actividadesCreadas: creadas,
      actividadesOmitidas: omitidas,
    };
    await this.historial.registrar(tx, actor, plan.id, [
      {
        accion: 'plan.importado',
        objeto: 'Plan',
        despues: `${String(creadas)} trabajos y ${String(nuevas.length)} unidades desde «${nombreArchivo}»`,
        faseBorrador: true,
      },
    ]);
    await this.bitacora.registrar(
      {
        accion: 'plan.importado',
        entidad: 'planes_auditoria',
        entidadId: plan.id,
        despues: { archivo: nombreArchivo, estrategia: entrada.estrategia, ...resultado },
        actor,
      },
      tx,
    );
    return resultado;
  }

  /** Plan nuevo con lo que trae el archivo; lo que no trae toma los valores de un plan en blanco. */
  private async crearPlan(
    tx: Transaccion,
    actor: Actor,
    nombreArchivo: string,
    analisis: ResultadoAnalisis,
    anio: number,
  ): Promise<{ id: string; anio: number }> {
    const [organizacion, equipoActivo] = await Promise.all([
      tx.organizacion.findUniqueOrThrow({ where: { id: 1 } }),
      tx.integranteEquipoAuditoria.count({ where: { activo: true } }),
    ]);
    const plan = await tx.planAuditoria.create({
      data: {
        anio,
        estado: 'borrador',
        origen: `importacion:${nombreArchivo}`,
        contexto:
          analisis.contexto.length > 0
            ? [...analisis.contexto]
            : contextoDeOrganizacion(organizacion),
        objetivos: [...analisis.objetivos],
        brechas: [...analisis.brechas],
        creadoPor: actor.usuarioId,
      },
    });
    const capacidad = { personas: equipoActivo, ...CAPACIDAD_INICIAL, ...analisis.capacidad };
    await tx.capacidadPlan.create({ data: { planId: plan.id, ...capacidad } });
    return plan;
  }

  // ───── Plantilla ─────

  async plantillaActividades(): Promise<string> {
    const equipo = await this.prisma.integranteEquipoAuditoria.findMany({
      where: { activo: true },
      orderBy: { creadoEn: 'asc' },
      select: { codigo: true },
    });
    return plantillaActividadesCsv(equipo.map((integrante) => integrante.codigo));
  }
}
