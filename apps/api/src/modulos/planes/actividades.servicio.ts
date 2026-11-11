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
import {
  comoEstadoActividad,
  comoTipoActividad,
  comoTipoSolicitud,
  obtenerPlanEditable,
} from './planes.datos.js';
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
  solicitudPendiente: true,
  inicio: { include: { cargoNotificado: true } },
} satisfies Prisma.ActividadPlanInclude;
export type ActividadConHoras = Prisma.ActividadPlanGetPayload<{ include: typeof INCLUIR_HORAS }>;

/** De dónde sale una modificación: el borrador (directo) o una solicitud de cambio resuelta (F-03). */
export interface OpcionesCambio {
  readonly faseBorrador: boolean;
  readonly motivo?: string | null;
  readonly solicitudCambioId?: string | null;
}

/** Los campos simples que se comparan para el historial (las horas y los meses se tratan aparte). */
const CAMPOS_SIMPLES = [
  ['nombre', 'nombre'],
  ['objetivo', 'objetivo'],
  ['tipo', 'tipo'],
  ['codigoUnidad', 'unidad'],
  ['textoPeriodo', 'periodo'],
  ['solicitadaPor', 'solicitada por'],
] as const;

function presentar(
  actividad: ActividadConHoras,
  nombres: ReadonlyMap<string, string>,
): RespuestaActividad {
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
    horasReales: actividad.horasReales,
    diasTrabajoCampo: actividad.diasTrabajoCampo,
    informeId: actividad.informeId,
    inicio: actividad.inicio
      ? {
          referenciaPrograma: actividad.inicio.referenciaPrograma,
          cargoNotificado: actividad.inicio.cargoNotificado?.area ?? null,
          declaradaPor: nombres.get(actividad.inicio.independenciaDeclaradaPor) ?? '',
          declaradaEn: actividad.inicio.declaradaEn.toISOString(),
          aprobadoPor: actividad.inicio.aprobadoPor
            ? (nombres.get(actividad.inicio.aprobadoPor) ?? '')
            : null,
          aprobadoEn: actividad.inicio.aprobadoEn
            ? actividad.inicio.aprobadoEn.toISOString()
            : null,
          notaDevolucion: actividad.inicio.notaDevolucion,
        }
      : null,
    cambioPendiente: actividad.solicitudPendiente
      ? {
          solicitudId: actividad.solicitudPendiente.id,
          tipo: comoTipoSolicitud(actividad.solicitudPendiente.tipo),
          motivo: actividad.solicitudPendiente.motivo,
          solicitadoPor: nombres.get(actividad.solicitudPendiente.solicitadoPor) ?? '',
        }
      : null,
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
    const personas = [
      ...new Set(
        actividades.flatMap((a) => [
          ...(a.solicitudPendiente ? [a.solicitudPendiente.solicitadoPor] : []),
          ...(a.inicio
            ? [
                a.inicio.independenciaDeclaradaPor,
                ...(a.inicio.aprobadoPor ? [a.inicio.aprobadoPor] : []),
              ]
            : []),
        ]),
      ),
    ];
    const usuarios =
      personas.length === 0
        ? []
        : await this.prisma.usuario.findMany({
            where: { id: { in: personas } },
            select: { id: true, nombreCompleto: true },
          });
    const nombres = new Map(usuarios.map((u) => [u.id, u.nombreCompleto]));
    return actividades.map((actividad) => presentar(actividad, nombres));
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
      const creada = await this.crearEnTransaccion(tx, plan, entrada, actor, {
        faseBorrador: true,
      });
      return creada.id;
    });
  }

  /**
   * Crea una actividad, con su historial y su bitácora, dentro de la transacción de quien llama. Lo usan
   * el alta en borrador y las solicitudes de cambio de tipo `agregar` (F-03). `pendienteDe` deja la
   * actividad enlazada a una solicitud sin resolver: no cuenta para las horas ni la cobertura hasta que se apruebe.
   */
  async crearEnTransaccion(
    tx: Transaccion,
    plan: { id: string; anio: number },
    entrada: EntradaCrearActividad,
    actor: Actor,
    opciones: OpcionesCambio & {
      readonly noPlanificada?: boolean;
      readonly pendienteDe?: string;
      /** No escribe el renglón de historial: lo escribe quien llama (un alta pendiente aún no existe en el plan). */
      readonly omitirHistorial?: boolean;
    },
  ): Promise<{ id: string; codigo: string }> {
    const datos = this.normalizar(entrada);
    await this.validar(tx, plan.id, datos);
    const horas = await this.validarHoras(tx, entrada.horas);

    const usados = new Set(
      (
        await tx.actividadPlan.findMany({ where: { planId: plan.id }, select: { codigo: true } })
      ).map((actividad) => actividad.codigo),
    );
    const codigo = codigoParaActividad(datos, usados);
    const creada = await this.insertar(tx, plan.id, codigo, datos, horas, actor, null, {
      noPlanificada: opciones.noPlanificada ?? false,
      solicitudPendienteId: opciones.pendienteDe ?? null,
    });

    if (opciones.omitirHistorial !== true) {
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'actividad.creada',
          objeto: `Actividad ${codigo}`,
          despues: `${datos.nombre} · ${describirMeses(datos.meses)}`,
          motivo: opciones.motivo ?? null,
          faseBorrador: opciones.faseBorrador,
          solicitudCambioId: opciones.solicitudCambioId ?? null,
        },
      ]);
    }
    await this.bitacora.registrar(
      {
        accion: 'actividad.creada',
        entidad: 'actividades_plan',
        entidadId: creada.id,
        despues: { anio: plan.anio, codigo, ...datos },
        actor,
      },
      tx,
    );
    return { id: creada.id, codigo };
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
      const preparada = await this.prepararModificacion(tx, plan.id, antes, cambios);
      await this.aplicarModificacion(tx, plan.id, antes, preparada, actor, { faseBorrador: true });
    });
  }

  /**
   * Calcula cómo quedaría la actividad con los cambios y valida el resultado, sin escribir nada. Sirve
   * para rechazar una solicitud de cambio mal formada desde que se pide, no al aprobarla.
   */
  async prepararModificacion(
    tx: Transaccion,
    planId: string,
    antes: ActividadConHoras,
    cambios: Omit<EntradaActualizarActividad, 'version'>,
  ) {
    const tipo = cambios.tipo ?? comoTipoActividad(antes.tipo);
    // Al dejar de ser una solicitud de la dirección se limpian sus datos; si la petición trae datos
    // de solicitud para otro tipo, se rechaza (CA-01.9).
    const arrastrar = tipo === 'solicitud_direccion';
    const fechaAnterior = antes.fechaSolicitud ? formatearFechaNegocio(antes.fechaSolicitud) : null;
    const resultante = this.normalizar({
      nombre: cambios.nombre ?? antes.nombre,
      objetivo: cambios.objetivo ?? antes.objetivo,
      tipo,
      codigoUnidad: cambios.codigoUnidad === undefined ? antes.codigoUnidad : cambios.codigoUnidad,
      meses: cambios.meses ?? antes.meses,
      textoPeriodo: cambios.textoPeriodo === undefined ? antes.textoPeriodo : cambios.textoPeriodo,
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
    await this.validar(tx, planId, resultante);
    const horasNuevas =
      cambios.horas === undefined ? undefined : await this.validarHoras(tx, cambios.horas);

    const diferencias: { campo: string; previo: string; nuevo: string }[] = [];
    const comparar = (campo: string, previo: unknown, nuevo: unknown) => {
      const textoPrevio = textoHistorial(previo);
      const textoNuevo = textoHistorial(nuevo);
      if (textoPrevio !== textoNuevo)
        diferencias.push({ campo, previo: textoPrevio, nuevo: textoNuevo });
    };
    for (const [campo, etiqueta] of CAMPOS_SIMPLES) {
      comparar(etiqueta, antes[campo], resultante[campo]);
    }
    comparar('meses', describirMeses(antes.meses), describirMeses(resultante.meses));
    comparar('fecha de la solicitud', fechaAnterior, resultante.fechaSolicitud);
    if (horasNuevas !== undefined) {
      comparar(
        'horas',
        textoHoras(antes.horas.map((r) => ({ codigo: r.integrante.codigo, horas: r.horas }))),
        textoHoras(horasNuevas.map((r) => ({ codigo: r.codigo, horas: r.horas }))),
      );
    }
    return { resultante, horasNuevas, diferencias };
  }

  /**
   * Escribe una modificación ya preparada con su historial (una fila por campo) y su bitácora. Devuelve
   * `false` si no cambiaba nada: entonces no sube la versión ni deja rastro.
   */
  async aplicarModificacion(
    tx: Transaccion,
    planId: string,
    antes: ActividadConHoras,
    preparada: Awaited<ReturnType<ActividadesServicio['prepararModificacion']>>,
    actor: Actor,
    opciones: OpcionesCambio,
    estadoNuevo?: string,
  ): Promise<boolean> {
    const { resultante, horasNuevas, diferencias } = preparada;
    if (diferencias.length === 0 && estadoNuevo === undefined) return false;

    const actualizadas = await tx.actividadPlan.updateMany({
      where: { id: antes.id, version: antes.version },
      data: {
        nombre: resultante.nombre,
        objetivo: resultante.objetivo,
        tipo: resultante.tipo,
        codigoUnidad: resultante.codigoUnidad,
        meses: resultante.meses,
        textoPeriodo: resultante.textoPeriodo,
        solicitadaPor: resultante.solicitadaPor,
        fechaSolicitud: resultante.fechaSolicitud ? fechaDeTexto(resultante.fechaSolicitud) : null,
        ...(estadoNuevo === undefined ? {} : { estado: estadoNuevo }),
        version: { increment: 1 },
        actualizadoPor: actor.usuarioId,
      },
    });
    if (actualizadas.count === 0) throw conflictoDeVersion(antes.version);
    if (horasNuevas !== undefined) await this.reemplazarHoras(tx, antes.id, horasNuevas);

    const entradas: EntradaHistorialPlan[] = diferencias.map((diferencia) => ({
      accion: 'actividad.modificada',
      objeto: `Actividad ${antes.codigo} · ${diferencia.campo}`,
      antes: diferencia.previo,
      despues: diferencia.nuevo,
      motivo: opciones.motivo ?? null,
      faseBorrador: opciones.faseBorrador,
      solicitudCambioId: opciones.solicitudCambioId ?? null,
    }));
    if (estadoNuevo !== undefined && estadoNuevo !== antes.estado) {
      entradas.push({
        accion: 'actividad.modificada',
        objeto: `Actividad ${antes.codigo} · estado`,
        antes: antes.estado,
        despues: estadoNuevo,
        motivo: opciones.motivo ?? null,
        faseBorrador: opciones.faseBorrador,
        solicitudCambioId: opciones.solicitudCambioId ?? null,
      });
    }
    await this.historial.registrar(tx, actor, planId, entradas);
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
    return true;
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

  async buscar(tx: Transaccion, planId: string, id: string) {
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
    extra: { noPlanificada: boolean; solicitudPendienteId: string | null } = {
      noPlanificada: false,
      solicitudPendienteId: null,
    },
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
        noPlanificada: extra.noPlanificada,
        solicitudPendienteId: extra.solicitudPendienteId,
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
