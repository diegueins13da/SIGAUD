/* eslint-disable security/detect-object-injection -- las claves salen de listas fijas de campos del propio código */
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  analizarPeriodo,
  describirMeses,
  normalizarMeses,
  type EntradaActualizarActividad,
  type EntradaAlternarMes,
  type EntradaCrearActividad,
  type EntradaHorasDeActividad,
  type RespuestaActividad,
  type RespuestaAgregarDesdeCatalogo,
  type RespuestaCatalogoNormativo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { formatearFechaNegocio } from '../../comun/fechas.js';
import { ErrorDeValidacion, ErrorNoEncontrado, conflictoDeVersion } from '../../comun/errores.js';
import { camposInvalidosDeActividad, codigoParaActividad } from '../../dominio/actividad.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import {
  HistorialPlanServicio,
  textoHistorial,
  type EntradaHistorialPlan,
} from './historial-plan.servicio.js';
import { comoEstadoActividad, comoTipoActividad, obtenerPlanEditable } from './planes.datos.js';
import { PlanesRepositorio } from './planes.repositorio.js';

type Transaccion = Prisma.TransactionClient;

/** Fecha de negocio `AAAA-MM-DD` como medianoche UTC, que es como se guardan las columnas `date`. */
const vacioANulo = (texto: string | null | undefined): string | null => {
  const limpio = texto?.trim();
  return limpio === undefined || limpio === '' ? null : limpio;
};

const fechaDeTexto = (texto: string): Date => new Date(`${texto}T00:00:00.000Z`);

const INCLUIR_HORAS = {
  horas: { include: { integrante: true }, orderBy: { integrante: { codigo: 'asc' } } },
} satisfies Prisma.ActividadPlanInclude;
type ActividadConHoras = Prisma.ActividadPlanGetPayload<{ include: typeof INCLUIR_HORAS }>;

/** Los campos simples que se comparan para el historial (las horas y los meses se tratan aparte). */
const CAMPOS_SIMPLES = [
  ['nombre', 'nombre'],
  ['objetivo', 'objetivo'],
  ['tipo', 'tipo'],
  ['codigoUnidad', 'unidad'],
  ['textoPeriodo', 'periodo'],
  ['solicitadaPor', 'solicitada por'],
] as const;

function presentar(actividad: ActividadConHoras): RespuestaActividad {
  const horas = actividad.horas.map((registro) => ({
    integranteId: registro.integranteId,
    codigo: registro.integrante.codigo,
    nombre: registro.integrante.nombre,
    horas: registro.horas,
  }));
  return {
    id: actividad.id,
    codigo: actividad.codigo,
    nombre: actividad.nombre,
    objetivo: actividad.objetivo,
    tipo: comoTipoActividad(actividad.tipo),
    estado: comoEstadoActividad(actividad.estado),
    codigoUnidad: actividad.codigoUnidad,
    meses: actividad.meses,
    textoPeriodo: actividad.textoPeriodo,
    noPlanificada: actividad.noPlanificada,
    solicitadaPor: actividad.solicitadaPor,
    fechaSolicitud: actividad.fechaSolicitud
      ? formatearFechaNegocio(actividad.fechaSolicitud)
      : null,
    actividadNormativaId: actividad.actividadNormativaId,
    horas,
    totalHoras: horas.reduce((suma, registro) => suma + registro.horas, 0),
    version: actividad.version,
  };
}

function textoHoras(horas: readonly { codigo: string; horas: number }[]): string {
  return horas.length === 0
    ? '—'
    : horas.map((registro) => `${registro.codigo} ${String(registro.horas)} h`).join(' · ');
}

/**
 * Actividades y cronograma del PAAR (RF-12 a RF-15, RF-21): alta, edición, mes por clic, baja lógica y
 * alta desde el catálogo normativo. Solo en borrador y por quien tiene `plan.editar_borrador`; sobre un
 * plan aprobado los cambios entran como solicitudes (F-03, Entrega 3). Cada cambio escribe una fila
 * por campo en el historial del plan y en la bitácora.
 */
@Injectable()
export class ActividadesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly planes: PlanesRepositorio,
  ) {}

  // ───────────── Consulta ─────────────

  async listar(actor: Actor, anio: number): Promise<RespuestaActividad[]> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const actividades = await this.prisma.actividadPlan.findMany({
      where: { planId: plan.id, eliminadoEn: null },
      include: INCLUIR_HORAS,
      orderBy: { codigo: 'asc' },
    });
    return actividades.map(presentar);
  }

  /** El catálogo normativo con los meses que se entienden de cada periodicidad y si ya está en el plan. */
  async catalogo(actor: Actor, anio: number): Promise<RespuestaCatalogoNormativo[]> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const [catalogo, enElPlan] = await Promise.all([
      this.prisma.actividadNormativa.findMany({
        where: { activa: true },
        include: { integranteResponsable: true },
        orderBy: { nombre: 'asc' },
      }),
      this.prisma.actividadPlan.findMany({
        where: { planId: plan.id, eliminadoEn: null, actividadNormativaId: { not: null } },
        select: { codigo: true, actividadNormativaId: true },
      }),
    ]);
    const codigoPorItem = new Map(
      enElPlan.map((actividad) => [actividad.actividadNormativaId, actividad.codigo]),
    );
    return catalogo.map((item) => {
      const periodo = analizarPeriodo(item.periodicidad);
      return {
        id: item.id,
        nombre: item.nombre,
        periodicidad: item.periodicidad,
        horasSugeridas: item.horasSugeridas,
        responsable: item.integranteResponsable
          ? {
              id: item.integranteResponsable.id,
              codigo: item.integranteResponsable.codigo,
              nombre: item.integranteResponsable.nombre,
            }
          : null,
        mesesSugeridos: periodo.meses,
        periodoReconocido: periodo.reconocido,
        yaEnPlan: codigoPorItem.get(item.id) ?? null,
      };
    });
  }

  // ───────────── Cambios ─────────────

  async crear(anio: number, entrada: EntradaCrearActividad, actor: Actor): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await obtenerPlanEditable(tx, anio);
      const datos = this.normalizar(entrada);
      await this.validar(tx, plan.id, datos);
      const horas = await this.validarHoras(tx, entrada.horas);

      const usados = new Set(
        (
          await tx.actividadPlan.findMany({ where: { planId: plan.id }, select: { codigo: true } })
        ).map((actividad) => actividad.codigo),
      );
      const codigo = codigoParaActividad(datos, usados);
      const creada = await this.insertar(tx, plan.id, codigo, datos, horas, actor, null);

      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'actividad.creada',
          objeto: `Actividad ${codigo}`,
          despues: `${datos.nombre} · ${describirMeses(datos.meses)}`,
          faseBorrador: true,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'actividad.creada',
          entidad: 'actividades_plan',
          entidadId: creada.id,
          despues: { anio, codigo, ...datos },
          actor,
        },
        tx,
      );
      return creada.id;
    });
  }

  async actualizar(
    anio: number,
    id: string,
    cambios: EntradaActualizarActividad,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await obtenerPlanEditable(tx, anio);
      const antes = await this.buscar(tx, plan.id, id);
      if (antes.version !== cambios.version) throw conflictoDeVersion(antes.version);

      const tipo = cambios.tipo ?? comoTipoActividad(antes.tipo);
      // Al dejar de ser una solicitud de la dirección se limpian sus datos; si la petición trae datos
      // de solicitud para otro tipo, se rechaza (CA-01.9).
      const arrastrar = tipo === 'solicitud_direccion';
      const fechaAnterior = antes.fechaSolicitud
        ? formatearFechaNegocio(antes.fechaSolicitud)
        : null;
      const resultante = this.normalizar({
        nombre: cambios.nombre ?? antes.nombre,
        objetivo: cambios.objetivo ?? antes.objetivo,
        tipo,
        codigoUnidad:
          cambios.codigoUnidad === undefined ? antes.codigoUnidad : cambios.codigoUnidad,
        meses: cambios.meses ?? antes.meses,
        textoPeriodo:
          cambios.textoPeriodo === undefined ? antes.textoPeriodo : cambios.textoPeriodo,
        solicitadaPor:
          cambios.solicitadaPor === undefined
            ? arrastrar
              ? antes.solicitadaPor
              : null
            : cambios.solicitadaPor,
        fechaSolicitud:
          cambios.fechaSolicitud === undefined
            ? arrastrar
              ? fechaAnterior
              : null
            : cambios.fechaSolicitud,
      });
      await this.validar(tx, plan.id, resultante);
      const horasNuevas =
        cambios.horas === undefined ? undefined : await this.validarHoras(tx, cambios.horas);

      const entradas: EntradaHistorialPlan[] = [];
      const objeto = (campo: string) => `Actividad ${antes.codigo} · ${campo}`;
      const registrarSiCambia = (campo: string, previo: unknown, nuevo: unknown) => {
        if (textoHistorial(previo) === textoHistorial(nuevo)) return;
        entradas.push({
          accion: 'actividad.modificada',
          objeto: objeto(campo),
          antes: textoHistorial(previo),
          despues: textoHistorial(nuevo),
          faseBorrador: true,
        });
      };
      for (const [campo, etiqueta] of CAMPOS_SIMPLES) {
        registrarSiCambia(etiqueta, antes[campo], resultante[campo]);
      }
      if (describirMeses(antes.meses) !== describirMeses(resultante.meses)) {
        registrarSiCambia('meses', describirMeses(antes.meses), describirMeses(resultante.meses));
      }
      const fechaAntes = antes.fechaSolicitud ? formatearFechaNegocio(antes.fechaSolicitud) : null;
      registrarSiCambia('fecha de la solicitud', fechaAntes, resultante.fechaSolicitud);
      if (horasNuevas !== undefined) {
        registrarSiCambia(
          'horas',
          textoHoras(antes.horas.map((r) => ({ codigo: r.integrante.codigo, horas: r.horas }))),
          textoHoras(horasNuevas.map((r) => ({ codigo: r.codigo, horas: r.horas }))),
        );
      }
      if (entradas.length === 0) return;

      const actualizadas = await tx.actividadPlan.updateMany({
        where: { id: antes.id, version: cambios.version },
        data: {
          nombre: resultante.nombre,
          objetivo: resultante.objetivo,
          tipo: resultante.tipo,
          codigoUnidad: resultante.codigoUnidad,
          meses: resultante.meses,
          textoPeriodo: resultante.textoPeriodo,
          solicitadaPor: resultante.solicitadaPor,
          fechaSolicitud: resultante.fechaSolicitud
            ? fechaDeTexto(resultante.fechaSolicitud)
            : null,
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (actualizadas.count === 0) throw conflictoDeVersion(antes.version);
      if (horasNuevas !== undefined) await this.reemplazarHoras(tx, antes.id, horasNuevas);

      await this.historial.registrar(tx, actor, plan.id, entradas);
      await this.bitacora.registrar(
        {
          accion: 'actividad.modificada',
          entidad: 'actividades_plan',
          entidadId: antes.id,
          antes: { codigo: antes.codigo, meses: antes.meses, nombre: antes.nombre },
          despues: { cambios: entradas.map((entrada) => entrada.objeto) },
          actor,
        },
        tx,
      );
    });
  }

  /** Marca o desmarca un mes (un clic en el cronograma). Es un cambio más: deja su fila de historial. */
  async alternarMes(
    anio: number,
    id: string,
    entrada: EntradaAlternarMes,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await obtenerPlanEditable(tx, anio);
      const antes = await this.buscar(tx, plan.id, id);
      if (antes.version !== entrada.version) throw conflictoDeVersion(antes.version);

      const conjunto = new Set(antes.meses);
      if (entrada.activo) conjunto.add(entrada.mes);
      else conjunto.delete(entrada.mes);
      const meses = normalizarMeses([...conjunto]);
      if (describirMeses(meses) === describirMeses(antes.meses)) return;

      const actualizadas = await tx.actividadPlan.updateMany({
        where: { id: antes.id, version: entrada.version },
        data: { meses, version: { increment: 1 }, actualizadoPor: actor.usuarioId },
      });
      if (actualizadas.count === 0) throw conflictoDeVersion(antes.version);

      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'actividad.modificada',
          objeto: `Actividad ${antes.codigo} · meses`,
          antes: describirMeses(antes.meses),
          despues: describirMeses(meses),
          faseBorrador: true,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'actividad.modificada',
          entidad: 'actividades_plan',
          entidadId: antes.id,
          antes: { meses: antes.meses },
          despues: { meses },
          actor,
        },
        tx,
      );
    });
  }

  async eliminar(
    anio: number,
    id: string,
    motivo: string | undefined,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await obtenerPlanEditable(tx, anio);
      const actividad = await this.buscar(tx, plan.id, id);
      await tx.actividadPlan.update({
        where: { id: actividad.id },
        data: {
          eliminadoEn: new Date(),
          actualizadoPor: actor.usuarioId,
          version: { increment: 1 },
        },
      });
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'actividad.eliminada',
          objeto: `Actividad ${actividad.codigo}`,
          antes: `${actividad.nombre} · ${describirMeses(actividad.meses)}`,
          motivo: vacioANulo(motivo),
          faseBorrador: true,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'actividad.eliminada',
          entidad: 'actividades_plan',
          entidadId: actividad.id,
          antes: { anio, codigo: actividad.codigo, nombre: actividad.nombre },
          despues: motivo?.trim() ? { motivo: motivo.trim() } : undefined,
          actor,
        },
        tx,
      );
    });
  }

  /**
   * Agrega al plan las actividades normativas elegidas del catálogo (RF-21): tipo normativa, con la
   * periodicidad como periodo, los meses que se entienden de ella, las horas sugeridas para su
   * responsable y el responsable. Las que ya están en el plan no se repiten.
   */
  async agregarDesdeCatalogo(
    anio: number,
    ids: readonly string[],
    actor: Actor,
  ): Promise<RespuestaAgregarDesdeCatalogo> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await obtenerPlanEditable(tx, anio);
      const unicos = [...new Set(ids)];
      const items = await tx.actividadNormativa.findMany({
        where: { id: { in: unicos }, activa: true },
        include: { integranteResponsable: true },
      });
      if (items.length !== unicos.length) {
        throw new ErrorDeValidacion({ actividadesNormativasIds: 'NO_EXISTE' });
      }
      const yaAgregados = new Set(
        (
          await tx.actividadPlan.findMany({
            where: { planId: plan.id, eliminadoEn: null, actividadNormativaId: { in: unicos } },
            select: { actividadNormativaId: true },
          })
        ).map((actividad) => actividad.actividadNormativaId),
      );
      const usados = new Set(
        (
          await tx.actividadPlan.findMany({ where: { planId: plan.id }, select: { codigo: true } })
        ).map((actividad) => actividad.codigo),
      );

      const agregadas: string[] = [];
      const omitidas: string[] = [];
      for (const id of unicos) {
        const item = items.find((candidato) => candidato.id === id);
        if (!item) continue;
        if (yaAgregados.has(item.id)) {
          omitidas.push(item.id);
          continue;
        }
        const periodo = analizarPeriodo(item.periodicidad);
        const responsable = item.integranteResponsable;
        const horas =
          responsable?.activo && item.horasSugeridas > 0
            ? [
                {
                  integranteId: responsable.id,
                  codigo: responsable.codigo,
                  horas: item.horasSugeridas,
                },
              ]
            : [];
        const datos = this.normalizar({
          nombre: item.nombre,
          objetivo: '',
          tipo: 'normativa',
          codigoUnidad: null,
          meses: periodo.meses,
          textoPeriodo: item.periodicidad === '' ? null : item.periodicidad,
          solicitadaPor: null,
          fechaSolicitud: null,
        });
        const codigo = codigoParaActividad(datos, usados);
        usados.add(codigo);
        const creada = await this.insertar(tx, plan.id, codigo, datos, horas, actor, item.id);
        agregadas.push(codigo);

        await this.historial.registrar(tx, actor, plan.id, [
          {
            accion: 'actividad.creada',
            objeto: `Actividad ${codigo}`,
            despues: `${datos.nombre} · ${describirMeses(datos.meses)} (desde el catálogo normativo)`,
            faseBorrador: true,
          },
        ]);
        await this.bitacora.registrar(
          {
            accion: 'actividad.creada',
            entidad: 'actividades_plan',
            entidadId: creada.id,
            despues: { anio, codigo, origen: 'catalogo_normativo', actividadNormativaId: item.id },
            actor,
          },
          tx,
        );
      }
      return { agregadas, omitidas };
    });
  }

  // ───────────── Apoyo ─────────────

  private async buscar(tx: Transaccion, planId: string, id: string) {
    const actividad = await tx.actividadPlan.findFirst({
      where: { id, planId, eliminadoEn: null },
      include: INCLUIR_HORAS,
    });
    if (!actividad) throw new ErrorNoEncontrado('La actividad no existe');
    return actividad;
  }

  /** Deja los datos listos: meses ordenados y sin repetir, textos sin espacios sobrantes. */
  private normalizar(entrada: {
    nombre: string;
    objetivo: string;
    tipo: EntradaCrearActividad['tipo'];
    codigoUnidad: string | null;
    meses: readonly number[];
    textoPeriodo: string | null;
    solicitadaPor: string | null;
    fechaSolicitud: string | null;
  }) {
    return {
      nombre: entrada.nombre,
      objetivo: entrada.objetivo,
      tipo: entrada.tipo,
      codigoUnidad: entrada.codigoUnidad,
      meses: normalizarMeses(entrada.meses),
      textoPeriodo: vacioANulo(entrada.textoPeriodo),
      solicitadaPor: vacioANulo(entrada.solicitadaPor),
      fechaSolicitud: entrada.fechaSolicitud,
    };
  }

  private async validar(
    tx: Transaccion,
    planId: string,
    datos: ReturnType<ActividadesServicio['normalizar']>,
  ): Promise<void> {
    const invalidos: Record<string, string> = { ...camposInvalidosDeActividad(datos) };
    if (datos.codigoUnidad) {
      const unidad = await tx.unidadAuditable.findUnique({
        where: { planId_codigo: { planId, codigo: datos.codigoUnidad } },
        select: { id: true },
      });
      if (!unidad) invalidos.codigoUnidad = 'NO_EXISTE';
    }
    if (Object.keys(invalidos).length > 0) throw new ErrorDeValidacion(invalidos);
  }

  /** Las personas deben ser del equipo y estar activas; una persona no se repite en la actividad. */
  private async validarHoras(
    tx: Transaccion,
    horas: readonly EntradaHorasDeActividad[],
  ): Promise<{ integranteId: string; codigo: string; horas: number }[]> {
    const ids = horas.map((registro) => registro.integranteId);
    if (new Set(ids).size !== ids.length) throw new ErrorDeValidacion({ horas: 'REPETIDO' });
    const integrantes = await tx.integranteEquipoAuditoria.findMany({
      where: { id: { in: ids }, activo: true },
      select: { id: true, codigo: true },
    });
    if (integrantes.length !== ids.length) throw new ErrorDeValidacion({ horas: 'NO_EXISTE' });
    return horas.map((registro) => ({
      integranteId: registro.integranteId,
      horas: registro.horas,
      codigo:
        integrantes.find((integrante) => integrante.id === registro.integranteId)?.codigo ?? '',
    }));
  }

  private async insertar(
    tx: Transaccion,
    planId: string,
    codigo: string,
    datos: ReturnType<ActividadesServicio['normalizar']>,
    horas: readonly { integranteId: string; horas: number }[],
    actor: Actor,
    actividadNormativaId: string | null,
  ) {
    const creada = await tx.actividadPlan.create({
      data: {
        planId,
        codigo,
        codigoUnidad: datos.codigoUnidad,
        nombre: datos.nombre,
        objetivo: datos.objetivo,
        tipo: datos.tipo,
        meses: datos.meses,
        textoPeriodo: datos.textoPeriodo,
        solicitadaPor: datos.solicitadaPor,
        fechaSolicitud: datos.fechaSolicitud ? fechaDeTexto(datos.fechaSolicitud) : null,
        actividadNormativaId,
        creadoPor: actor.usuarioId,
      },
    });
    if (horas.length > 0) {
      await tx.horasActividad.createMany({
        data: horas.map((registro) => ({
          actividadId: creada.id,
          integranteId: registro.integranteId,
          horas: registro.horas,
        })),
      });
    }
    return creada;
  }

  private async reemplazarHoras(
    tx: Transaccion,
    actividadId: string,
    horas: readonly { integranteId: string; horas: number }[],
  ): Promise<void> {
    await tx.horasActividad.deleteMany({ where: { actividadId } });
    if (horas.length > 0) {
      await tx.horasActividad.createMany({
        data: horas.map((registro) => ({
          actividadId,
          integranteId: registro.integranteId,
          horas: registro.horas,
        })),
      });
    }
  }
}
