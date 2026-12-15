import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  TAMANO_MAXIMO_LOGO_BYTES,
  validarEscala,
  validarNiveles,
  type EntradaActualizarActividadNormativa,
  type EntradaActualizarAprobacion,
  type EntradaActualizarEscala,
  type EntradaActualizarIndicador,
  type EntradaActualizarIntegrante,
  type EntradaActualizarOrganizacion,
  type EntradaActualizarRol,
  type EntradaCrearActividadNormativa,
  type EntradaCrearIndicador,
  type EntradaCrearIntegrante,
  type PersonaDelDirectorio,
  type EntradaCrearRol,
  type EntradaNivelRiesgo,
  type EntradaSubirLogo,
  type RespuestaConfiguracionAuditoria,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  conflictoDeVersion,
  ErrorDeValidacion,
  ErrorNoEncontrado,
} from '../../comun/errores.js';
import { siguienteCodigoIntegrante } from '../../dominio/codigo-integrante.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

type Transaccion = Prisma.TransactionClient;

/** Firmas (primeros bytes) de los formatos de imagen aceptados para el logo. */
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FIRMA_JPEG = Buffer.from([0xff, 0xd8, 0xff]);
/** Un SVG puede llevar scripts: se rechazan los elementos y atributos que los permiten. */
const PATRON_SVG_PELIGROSO =
  /<script|<foreignObject|<iframe|<embed|<object|\son\w+\s*=|javascript:/i;

export interface LogoGuardado {
  readonly contenido: Buffer;
  readonly tipoMime: string;
  readonly nombreOriginal: string;
  readonly sha256: string;
}

function esLogoValido(contenido: Buffer, tipoMime: EntradaSubirLogo['tipoMime']): boolean {
  if (tipoMime === 'image/png') return contenido.subarray(0, 8).equals(FIRMA_PNG);
  if (tipoMime === 'image/jpeg') return contenido.subarray(0, 3).equals(FIRMA_JPEG);
  const texto = contenido.toString('utf-8').trimStart();
  // El texto está acotado a 400 KB y la expresión no anida cuantificadores sobre el mismo texto.
  return (
    // eslint-disable-next-line security/detect-unsafe-regex
    /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(texto) &&
    !PATRON_SVG_PELIGROSO.test(texto)
  );
}

/**
 * Configuración de la cooperativa y de la auditoría (RF-90 a RF-97, 05 §4.9). Cada cambio corre en
 * una transacción, valida la versión cuando la fila la tiene y deja en la bitácora el valor anterior y
 * el nuevo (CA-13.4). Todo son parámetros: nada de esto se escribe en el código (AGENTS regla 1).
 */
@Injectable()
export class ConfiguracionAuditoriaServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
  ) {}

  // ───────────── Lectura ─────────────

  async obtener(): Promise<RespuestaConfiguracionAuditoria> {
    const [
      organizacion,
      equipo,
      conHoras,
      puntos,
      niveles,
      normativas,
      indicadores,
      configuracion,
      roles,
    ] = await Promise.all([
      this.prisma.organizacion.findUniqueOrThrow({ where: { id: 1 } }),
      this.prisma.integranteEquipoAuditoria.findMany({ orderBy: { creadoEn: 'asc' } }),
      this.integrantesConHoras(this.prisma),
      this.prisma.puntoEscalaRiesgo.findMany({ orderBy: [{ eje: 'asc' }, { valor: 'asc' }] }),
      this.prisma.nivelRiesgo.findMany({ orderBy: { desdePuntaje: 'asc' } }),
      this.prisma.actividadNormativa.findMany({ orderBy: { nombre: 'asc' } }),
      this.prisma.definicionIndicador.findMany({ orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }] }),
      this.prisma.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } }),
      this.prisma.rol.findMany({
        orderBy: { nombre: 'asc' },
        include: { _count: { select: { usuarios: true } } },
      }),
    ]);

    const eje = (nombreEje: 'impacto' | 'probabilidad') =>
      puntos
        .filter((punto) => punto.eje === nombreEje)
        .map(({ valor, nombre, criterio }) => ({ valor, nombre, criterio }));

    return {
      organizacion: {
        nombre: organizacion.nombre,
        nombreCorto: organizacion.nombreCorto,
        ruc: organizacion.ruc,
        ciudad: organizacion.ciudad,
        segmento: organizacion.segmento,
        siglaEnteControl: organizacion.siglaEnteControl,
        nombreEnteControl: organizacion.nombreEnteControl,
        referenciaActivos: organizacion.referenciaActivos,
        referenciaCartera: organizacion.referenciaCartera,
        referenciaMorosidad: organizacion.referenciaMorosidad,
        referenciaSocios: organizacion.referenciaSocios,
        referenciaAgencias: organizacion.referenciaAgencias,
        tieneLogo: organizacion.archivoLogoId !== null,
      },
      roles: roles.map((rol) => ({
        clave: rol.clave,
        nombre: rol.nombre,
        descripcion: rol.descripcion,
        claveBase: rol.claveRolBase ?? rol.clave,
        personalizado: rol.claveRolBase !== null,
        usuarios: rol._count.usuarios,
        version: rol.version,
      })),
      equipo: equipo.map((integrante) => ({
        id: integrante.id,
        codigo: integrante.codigo,
        nombre: integrante.nombre,
        puesto: integrante.puesto,
        especialidad: integrante.especialidad,
        usuarioId: integrante.usuarioId,
        activo: integrante.activo,
        version: integrante.version,
        conHoras: conHoras.has(integrante.id),
      })),
      escala: {
        tamano: configuracion.tamanoEscala,
        impacto: eje('impacto'),
        probabilidad: eje('probabilidad'),
      },
      niveles: niveles.map((nivel) => ({
        id: nivel.id,
        nombre: nivel.nombre,
        desdePuntaje: nivel.desdePuntaje,
        color: nivel.color as RespuestaConfiguracionAuditoria['niveles'][number]['color'],
        frecuenciaAuditoria: nivel.frecuenciaAuditoria,
      })),
      actividadesNormativas: normativas.map((actividad) => ({
        id: actividad.id,
        nombre: actividad.nombre,
        periodicidad: actividad.periodicidad,
        horasSugeridas: actividad.horasSugeridas,
        integranteResponsableId: actividad.integranteResponsableId,
        activa: actividad.activa,
        version: actividad.version,
      })),
      indicadores: indicadores.map((indicador) => ({
        id: indicador.id,
        clave: indicador.clave,
        nombre: indicador.nombre,
        criterio: indicador.criterio,
        operador: indicador.operador as '>=' | '<=',
        meta: indicador.meta,
        tipo: indicador.tipo as 'automatico' | 'manual',
        activo: indicador.activo,
        version: indicador.version,
      })),
      aprobacion: {
        organoAprobador: configuracion.organoAprobador,
        firmaElabora: configuracion.firmaElabora,
        firmaAprueba: configuracion.firmaAprueba,
        fechaLimiteEnvio: configuracion.fechaLimiteEnvio,
        plazoDiasAlto: configuracion.plazoDiasAlto,
        plazoDiasMedio: configuracion.plazoDiasMedio,
        plazoDiasBajo: configuracion.plazoDiasBajo,
        diasPorVencer: configuracion.diasPorVencer,
        diasVerificacionPosterior: configuracion.diasVerificacionPosterior,
        nivelesCoberturaObligatoria: configuracion.nivelesCoberturaObligatoria,
        patronCodigoInformeInf: configuracion.patronCodigoInformeInf,
        patronCodigoInformeInt: configuracion.patronCodigoInformeInt,
        aniosRetencion: configuracion.aniosRetencion,
        version: configuracion.version,
      },
    };
  }

  /** Integrantes que tienen horas asignadas en alguna actividad o en el plan (no se pueden quitar). */
  private async integrantesConHoras(
    cliente: Pick<Transaccion, 'horasActividad' | 'horasAdicionalesPlan'>,
  ): Promise<Set<string>> {
    const [enActividades, enPlanes] = await Promise.all([
      cliente.horasActividad.findMany({
        select: { integranteId: true },
        distinct: ['integranteId'],
      }),
      cliente.horasAdicionalesPlan.findMany({
        select: { integranteId: true },
        distinct: ['integranteId'],
      }),
    ]);
    return new Set([...enActividades, ...enPlanes].map((fila) => fila.integranteId));
  }

  // ───────────── Cooperativa ─────────────

  async actualizarOrganizacion(
    entrada: EntradaActualizarOrganizacion,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.organizacion.findUniqueOrThrow({ where: { id: 1 } });
      const cambios = quitarIndefinidos(entrada);
      const despues = await tx.organizacion.update({ where: { id: 1 }, data: cambios });
      await this.registrar(
        tx,
        actor,
        'organizacion',
        '1',
        diferencia(antes, despues, Object.keys(cambios)),
      );
    });
  }

  async subirLogo(entrada: EntradaSubirLogo, actor: Actor): Promise<void> {
    const contenido = Buffer.from(entrada.contenidoBase64, 'base64');
    if (contenido.length === 0 || contenido.length > TAMANO_MAXIMO_LOGO_BYTES) {
      throw new ErrorDeNegocio('ARCHIVO_MUY_GRANDE', 'El logo pesa más de 400 KB', {
        maximoBytes: TAMANO_MAXIMO_LOGO_BYTES,
      });
    }
    if (!esLogoValido(contenido, entrada.tipoMime)) {
      throw new ErrorDeNegocio(
        'TIPO_ARCHIVO_NO_PERMITIDO',
        'El contenido no es una imagen PNG, JPG o SVG válida',
      );
    }
    const sha256 = createHash('sha256').update(contenido).digest('hex');

    await this.prisma.$transaction(async (tx) => {
      const organizacion = await tx.organizacion.findUniqueOrThrow({ where: { id: 1 } });
      const archivo = await tx.archivo.create({
        data: {
          almacenamiento: 'bd',
          rutaRelativa: '',
          nombreOriginal: entrada.nombreArchivo,
          tipoMime: entrada.tipoMime,
          tamanoBytes: BigInt(contenido.length),
          sha256,
          contenido: new Uint8Array(contenido),
          creadoPor: actor.usuarioId,
        },
      });
      await tx.organizacion.update({ where: { id: 1 }, data: { archivoLogoId: archivo.id } });
      // El logo anterior solo lo usaba la cooperativa: se borra para no acumular archivos huérfanos.
      if (organizacion.archivoLogoId) {
        await tx.archivo.delete({ where: { id: organizacion.archivoLogoId } });
      }
      await this.registrar(tx, actor, 'organizacion', '1', {
        antes: { logo: organizacion.archivoLogoId !== null },
        despues: {
          logo: {
            nombre: entrada.nombreArchivo,
            tipo: entrada.tipoMime,
            bytes: contenido.length,
            sha256,
          },
        },
      });
    });
  }

  async quitarLogo(actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const organizacion = await tx.organizacion.findUniqueOrThrow({ where: { id: 1 } });
      if (!organizacion.archivoLogoId) throw new ErrorNoEncontrado('La cooperativa no tiene logo');
      await tx.organizacion.update({ where: { id: 1 }, data: { archivoLogoId: null } });
      await tx.archivo.delete({ where: { id: organizacion.archivoLogoId } });
      await this.registrar(tx, actor, 'organizacion', '1', {
        antes: { logo: true },
        despues: { logo: false },
      });
    });
  }

  async obtenerLogo(): Promise<LogoGuardado> {
    const organizacion = await this.prisma.organizacion.findUniqueOrThrow({
      where: { id: 1 },
      include: { archivoLogo: true },
    });
    const archivo = organizacion.archivoLogo;
    if (!archivo?.contenido) throw new ErrorNoEncontrado('La cooperativa no tiene logo');
    return {
      contenido: Buffer.from(archivo.contenido),
      tipoMime: archivo.tipoMime,
      nombreOriginal: archivo.nombreOriginal,
      sha256: archivo.sha256,
    };
  }

  // ───────────── Equipo de auditoría ─────────────

  /**
   * Cuentas activas que todavía no integran el equipo: las del directorio (con cargo y departamento)
   * y las locales. La Jefatura las ve aunque no administre usuarios: la pestaña Equipo las necesita.
   */

  async personasDelDirectorio(): Promise<PersonaDelDirectorio[]> {
    const [usuarios, integrantes] = await Promise.all([
      this.prisma.usuario.findMany({
        where: { activo: true },
        select: {
          id: true,
          nombreCompleto: true,
          correo: true,
          origenAutenticacion: true,
          atributosDirectorio: true,
        },
        orderBy: { nombreCompleto: 'asc' },
      }),
      this.prisma.integranteEquipoAuditoria.findMany({
        where: { usuarioId: { not: null } },
        select: { usuarioId: true },
      }),
    ]);
    const enEquipo = new Set(integrantes.map((integrante) => integrante.usuarioId));
    return usuarios
      .filter((usuario) => !enEquipo.has(usuario.id))
      .map((usuario) => {
        const atributos = usuario.atributosDirectorio;
        const registro =
          typeof atributos === 'object' && atributos !== null && !Array.isArray(atributos)
            ? atributos
            : {};
        const texto = (valor: unknown): string | null =>
          typeof valor === 'string' && valor !== '' ? valor : null;
        return {
          id: usuario.id,
          nombreCompleto: usuario.nombreCompleto,
          correo: usuario.correo,
          origen: usuario.origenAutenticacion === 'ldap' ? 'ldap' : 'local',
          cargo: texto(registro.cargo),
          departamento: texto(registro.departamento),
        };
      });
  }

  /**
   * El código lo asigna el servidor (A1, A2…; AI para la Jefatura). La entrada no lo trae, así
   * que el integrante nunca choca con uno existente salvo por una carrera entre dos altas.
   */
  async crearIntegrante(entrada: EntradaCrearIntegrante, actor: Actor): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const usuario = await this.exigirUsuario(tx, entrada.usuarioId);
      const existentes = await tx.integranteEquipoAuditoria.findMany({ select: { codigo: true } });
      const codigo = siguienteCodigoIntegrante(
        existentes.map((integrante) => integrante.codigo),
        usuario?.rolUsuario?.rol.claveRolBase === 'jefatura_auditoria',
      );
      const datos = { ...entrada, codigo };
      const creado = await tx.integranteEquipoAuditoria.create({ data: datos });
      await this.registrar(tx, actor, 'integrantes_equipo_auditoria', creado.id, {
        antes: null,
        despues: datos,
      });
      return creado.id;
    });
  }

  async actualizarIntegrante(
    id: string,
    { version, ...cambios }: EntradaActualizarIntegrante,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.integranteEquipoAuditoria.findUnique({ where: { id } });
      if (!antes) throw new ErrorNoEncontrado('El integrante no existe');
      if (cambios.usuarioId) await this.exigirUsuario(tx, cambios.usuarioId);
      const datos = quitarIndefinidos(cambios);
      const resultado = await tx.integranteEquipoAuditoria.updateMany({
        where: { id, version },
        data: { ...datos, version: { increment: 1 } },
      });
      if (resultado.count === 0) throw conflictoDeVersion(antes.version);
      const despues = await tx.integranteEquipoAuditoria.findUniqueOrThrow({ where: { id } });
      await this.registrar(
        tx,
        actor,
        'integrantes_equipo_auditoria',
        id,
        diferencia(antes, despues, Object.keys(datos)),
      );
    });
  }

  async eliminarIntegrante(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.integranteEquipoAuditoria.findUnique({ where: { id } });
      if (!antes) throw new ErrorNoEncontrado('El integrante no existe');
      if ((await this.integrantesConHoras(tx)).has(id)) {
        throw new ErrorDeNegocio(
          'INTEGRANTE_CON_HORAS',
          'El integrante tiene horas asignadas; desactívelo en lugar de quitarlo',
        );
      }
      // El catálogo normativo conserva sus actividades, solo que sin responsable.
      await tx.actividadNormativa.updateMany({
        where: { integranteResponsableId: id },
        data: { integranteResponsableId: null },
      });
      await tx.integranteEquipoAuditoria.delete({ where: { id } });
      await this.registrar(tx, actor, 'integrantes_equipo_auditoria', id, { antes, despues: null });
    });
  }

  /** Devuelve la cuenta con su rol (o `null` si el integrante es externo) y valida que exista. */
  private async exigirUsuario(tx: Transaccion, usuarioId: string | null | undefined) {
    if (!usuarioId) return null;
    const usuario = await tx.usuario.findUnique({
      where: { id: usuarioId },
      include: { rolUsuario: { include: { rol: true } } },
    });
    if (!usuario) throw new ErrorDeValidacion({ usuarioId: 'NO_EXISTE' });
    return usuario;
  }

  // ───────────── Metodología de riesgo ─────────────

  /**
   * Cambia la escala. Si el tamaño baja, los puntajes de las unidades auditables de los PAAR en
   * borrador se acotan al nuevo máximo; los planes aprobados no se tocan (AGENTS regla 4).
   */
  async actualizarEscala(
    entrada: EntradaActualizarEscala,
    actor: Actor,
  ): Promise<{ unidadesAjustadas: number }> {
    const problemasEscala = validarEscala(entrada);
    if (problemasEscala.length > 0) {
      const campos: Record<string, string> = {};
      for (const problema of problemasEscala) {
        campos[
          problema.startsWith('PUNTOS_IMPACTO')
            ? 'impacto'
            : problema.startsWith('PUNTOS_PROB')
              ? 'probabilidad'
              : 'tamano'
        ] = problema;
      }
      throw new ErrorDeValidacion(campos);
    }

    return this.prisma.$transaction(async (tx) => {
      const configuracion = await tx.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } });
      const puntosAntes = await tx.puntoEscalaRiesgo.findMany({
        orderBy: [{ eje: 'asc' }, { valor: 'asc' }],
      });
      const nivelesAntes = await tx.nivelRiesgo.findMany({ orderBy: { desdePuntaje: 'asc' } });

      const nivelesFinales = entrada.niveles ?? nivelesAntes;
      this.exigirNivelesValidos(entrada.tamano, nivelesFinales);

      await tx.configuracionAuditoria.update({
        where: { id: 1 },
        data: { tamanoEscala: entrada.tamano },
      });
      await tx.puntoEscalaRiesgo.deleteMany();
      await tx.puntoEscalaRiesgo.createMany({
        data: [
          ...entrada.impacto.map((punto) => ({ eje: 'impacto', ...punto })),
          ...entrada.probabilidad.map((punto) => ({ eje: 'probabilidad', ...punto })),
        ],
      });
      if (entrada.niveles) await this.reemplazarNiveles(tx, entrada.niveles);

      let unidadesAjustadas = 0;
      if (entrada.tamano < configuracion.tamanoEscala) {
        const enBorrador = { plan: { estado: 'borrador' } };
        const impacto = await tx.unidadAuditable.updateMany({
          where: { ...enBorrador, impacto: { gt: entrada.tamano } },
          data: { impacto: entrada.tamano },
        });
        const probabilidad = await tx.unidadAuditable.updateMany({
          where: { ...enBorrador, probabilidad: { gt: entrada.tamano } },
          data: { probabilidad: entrada.tamano },
        });
        unidadesAjustadas = impacto.count + probabilidad.count;
      }

      await this.registrar(tx, actor, 'escala_riesgo', '1', {
        antes: {
          tamano: configuracion.tamanoEscala,
          puntos: puntosAntes,
          niveles: entrada.niveles ? nivelesAntes : undefined,
        },
        despues: {
          tamano: entrada.tamano,
          impacto: entrada.impacto,
          probabilidad: entrada.probabilidad,
          niveles: entrada.niveles,
          unidadesAjustadas,
        },
      });
      return { unidadesAjustadas };
    });
  }

  async actualizarNiveles(niveles: readonly EntradaNivelRiesgo[], actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const configuracion = await tx.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } });
      this.exigirNivelesValidos(configuracion.tamanoEscala, niveles);
      const antes = await tx.nivelRiesgo.findMany({ orderBy: { desdePuntaje: 'asc' } });
      await this.reemplazarNiveles(tx, niveles);
      await this.registrar(tx, actor, 'niveles_riesgo', '1', { antes, despues: niveles });
    });
  }

  private exigirNivelesValidos(
    tamano: number,
    niveles: readonly { nombre: string; desdePuntaje: number }[],
  ): void {
    const problemas = validarNiveles(tamano, niveles);
    if (problemas.length > 0) {
      throw new ErrorDeNegocio('NIVELES_RIESGO_INVALIDOS', 'Los niveles de riesgo no son válidos', {
        problemas,
      });
    }
  }

  private async reemplazarNiveles(
    tx: Transaccion,
    niveles: readonly EntradaNivelRiesgo[],
  ): Promise<void> {
    const ordenados = [...niveles].sort((a, b) => a.desdePuntaje - b.desdePuntaje);
    await tx.nivelRiesgo.deleteMany();
    await tx.nivelRiesgo.createMany({
      data: ordenados.map((nivel, orden) => ({ ...nivel, orden })),
    });
  }

  // ───────────── Catálogo normativo ─────────────

  async crearActividadNormativa(
    entrada: EntradaCrearActividadNormativa,
    actor: Actor,
  ): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      await this.exigirIntegrante(tx, entrada.integranteResponsableId);
      const creada = await tx.actividadNormativa.create({ data: entrada });
      await this.registrar(tx, actor, 'actividades_normativas', creada.id, {
        antes: null,
        despues: entrada,
      });
      return creada.id;
    });
  }

  async actualizarActividadNormativa(
    id: string,
    { version, ...cambios }: EntradaActualizarActividadNormativa,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.actividadNormativa.findUnique({ where: { id } });
      if (!antes) throw new ErrorNoEncontrado('La actividad normativa no existe');
      await this.exigirIntegrante(tx, cambios.integranteResponsableId);
      const datos = quitarIndefinidos(cambios);
      const resultado = await tx.actividadNormativa.updateMany({
        where: { id, version },
        data: { ...datos, version: { increment: 1 } },
      });
      if (resultado.count === 0) throw conflictoDeVersion(antes.version);
      const despues = await tx.actividadNormativa.findUniqueOrThrow({ where: { id } });
      await this.registrar(
        tx,
        actor,
        'actividades_normativas',
        id,
        diferencia(antes, despues, Object.keys(datos)),
      );
    });
  }

  async eliminarActividadNormativa(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.actividadNormativa.findUnique({ where: { id } });
      if (!antes) throw new ErrorNoEncontrado('La actividad normativa no existe');
      await tx.actividadNormativa.delete({ where: { id } });
      await this.registrar(tx, actor, 'actividades_normativas', id, { antes, despues: null });
    });
  }

  private async exigirIntegrante(tx: Transaccion, id: string | null | undefined): Promise<void> {
    if (id && !(await tx.integranteEquipoAuditoria.findUnique({ where: { id } }))) {
      throw new ErrorDeValidacion({ integranteResponsableId: 'NO_EXISTE' });
    }
  }

  // ───────────── Indicadores ─────────────

  async crearIndicador(entrada: EntradaCrearIndicador, actor: Actor): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      // Los indicadores creados por la cooperativa se identifican como `personalizado_<n>` (05 §4.9).
      const existentes = await tx.definicionIndicador.findMany({
        where: { clave: { startsWith: 'personalizado_' } },
        select: { clave: true },
      });
      const siguiente =
        Math.max(
          0,
          ...existentes.map(({ clave }) => Number(clave.slice('personalizado_'.length)) || 0),
        ) + 1;
      const creado = await tx.definicionIndicador.create({
        data: { ...entrada, clave: `personalizado_${String(siguiente)}`, tipo: 'manual' },
      });
      await this.registrar(tx, actor, 'definiciones_indicador', creado.id, {
        antes: null,
        despues: entrada,
      });
      return creado.id;
    });
  }

  async actualizarIndicador(
    id: string,
    { version, ...cambios }: EntradaActualizarIndicador,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.definicionIndicador.findUnique({ where: { id } });
      if (!antes) throw new ErrorNoEncontrado('El indicador no existe');
      if (antes.tipo === 'automatico' && cambios.operador !== undefined) {
        throw new ErrorDeValidacion(
          { operador: 'NO_EDITABLE' },
          'El operador de un indicador automático es fijo',
        );
      }
      const datos = quitarIndefinidos(cambios);
      const resultado = await tx.definicionIndicador.updateMany({
        where: { id, version },
        data: { ...datos, version: { increment: 1 } },
      });
      if (resultado.count === 0) throw conflictoDeVersion(antes.version);
      const despues = await tx.definicionIndicador.findUniqueOrThrow({ where: { id } });
      await this.registrar(
        tx,
        actor,
        'definiciones_indicador',
        id,
        diferencia(antes, despues, Object.keys(datos)),
      );
    });
  }

  async eliminarIndicador(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.definicionIndicador.findUnique({ where: { id } });
      if (!antes) throw new ErrorNoEncontrado('El indicador no existe');
      if (antes.tipo !== 'manual') {
        throw new ErrorDeConflicto(
          'TRANSICION_INVALIDA',
          'Los indicadores automáticos no se eliminan; desactívelo',
        );
      }
      await tx.definicionIndicador.delete({ where: { id } });
      await this.registrar(tx, actor, 'definiciones_indicador', id, { antes, despues: null });
    });
  }

  // ───────────── Aprobación y plazos ─────────────

  async actualizarAprobacion(
    { version, ...cambios }: EntradaActualizarAprobacion,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } });
      const datos = quitarIndefinidos(cambios);
      const inf = datos.patronCodigoInformeInf ?? antes.patronCodigoInformeInf;
      const int = datos.patronCodigoInformeInt ?? antes.patronCodigoInformeInt;
      if (inf === int) {
        // Dos tipos de informe con el mismo patrón generarían códigos repetidos.
        throw new ErrorDeValidacion({ patronCodigoInformeInt: 'PATRON_REPETIDO' });
      }
      const resultado = await tx.configuracionAuditoria.updateMany({
        where: { id: 1, version },
        data: { ...datos, version: { increment: 1 }, actualizadoPor: actor.usuarioId },
      });
      if (resultado.count === 0) throw conflictoDeVersion(antes.version);
      const despues = await tx.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } });
      await this.registrar(
        tx,
        actor,
        'configuracion_auditoria',
        '1',
        diferencia(antes, despues, Object.keys(datos)),
      );
    });
  }

  // ───────────── Roles ─────────────

  /** Crea un rol con los permisos de un rol base (RF-96): su clave es `personalizado_<n>`. */
  async crearRol(entrada: EntradaCrearRol, actor: Actor): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const existentes = await tx.rol.findMany({ select: { clave: true, nombre: true } });
      this.exigirNombreLibre(existentes, entrada.nombre, undefined);
      const siguiente =
        Math.max(
          0,
          ...existentes.map((rol) => Number(/^personalizado_(\d+)$/.exec(rol.clave)?.[1] ?? 0)),
        ) + 1;
      const rol = await tx.rol.create({
        data: {
          clave: `personalizado_${String(siguiente)}`,
          nombre: entrada.nombre,
          descripcion: entrada.descripcion,
          claveRolBase: entrada.claveRolBase,
        },
      });
      await this.bitacora.registrar(
        {
          accion: 'rol.creado',
          entidad: 'roles',
          entidadId: rol.clave,
          despues: { nombre: rol.nombre, claveBase: entrada.claveRolBase },
          actor,
        },
        tx,
      );
      return rol.clave;
    });
  }

  /** Renombra un rol y cambia su descripción: los permisos no cambian (CA-13.3). */
  async actualizarRol(
    clave: string,
    { version, ...cambios }: EntradaActualizarRol,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await tx.rol.findUnique({ where: { clave } });
      if (!antes) throw new ErrorNoEncontrado('El rol no existe');
      if (cambios.nombre !== undefined) {
        const otros = await tx.rol.findMany({ select: { clave: true, nombre: true } });
        this.exigirNombreLibre(otros, cambios.nombre, clave);
      }
      const datos = quitarIndefinidos(cambios);
      const resultado = await tx.rol.updateMany({
        where: { clave, version },
        data: { ...datos, version: { increment: 1 } },
      });
      if (resultado.count === 0) throw conflictoDeVersion(antes.version);
      const despues = await tx.rol.findUniqueOrThrow({ where: { clave } });
      await this.registrar(
        tx,
        actor,
        'roles',
        clave,
        diferencia(antes, despues, Object.keys(datos)),
      );
    });
  }

  /** Solo se elimina un rol creado por la cooperativa que nadie usa. */
  async eliminarRol(clave: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rol = await tx.rol.findUnique({
        where: { clave },
        include: { _count: { select: { usuarios: true } } },
      });
      if (!rol) throw new ErrorNoEncontrado('El rol no existe');
      if (rol.claveRolBase === null) {
        throw new ErrorDeNegocio(
          'ROL_BASE_NO_ELIMINABLE',
          'Los roles base no se eliminan: renómbrelos',
        );
      }
      const enReglas = await tx.reglaAlerta.count({ where: { rolesCopia: { has: clave } } });
      if (rol._count.usuarios > 0 || enReglas > 0) {
        throw new ErrorDeNegocio(
          'ROL_EN_USO',
          'El rol tiene personas asignadas o se usa en una regla de alerta',
          { usuarios: rol._count.usuarios, reglas: enReglas },
        );
      }
      await tx.rol.delete({ where: { clave } });
      await this.bitacora.registrar(
        {
          accion: 'rol.eliminado',
          entidad: 'roles',
          entidadId: clave,
          antes: { nombre: rol.nombre, claveBase: rol.claveRolBase },
          actor,
        },
        tx,
      );
    });
  }

  /** Dos roles con el mismo nombre confundirían a quien asigna (se compara sin mayúsculas). */
  private exigirNombreLibre(
    roles: readonly { clave: string; nombre: string }[],
    nombre: string,
    excluirClave: string | undefined,
  ): void {
    const buscado = nombre.trim().toLowerCase();
    const repetido = roles.some(
      (rol) => rol.clave !== excluirClave && rol.nombre.trim().toLowerCase() === buscado,
    );
    if (repetido) throw new ErrorDeConflicto('DUPLICADO', 'Ya existe un rol con ese nombre');
  }

  // ───────────── Bitácora ─────────────

  private async registrar(
    tx: Transaccion,
    actor: Actor,
    entidad: string,
    entidadId: string,
    cambio: unknown,
  ): Promise<void> {
    const { antes, despues } = (cambio ?? {}) as { antes?: unknown; despues?: unknown };
    await this.bitacora.registrar(
      { accion: 'configuracion.actualizada', entidad, entidadId, antes, despues, actor },
      tx,
    );
  }
}

/** Quita las claves que llegaron sin valor para no pisar datos con `undefined`. */
function quitarIndefinidos<T extends object>(
  entrada: T,
): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(entrada).filter(([, valor]) => valor !== undefined)) as {
    [K in keyof T]: Exclude<T[K], undefined>;
  };
}

/** Solo los campos que cambiaron, con su valor anterior y el nuevo (CA-13.4). */
function diferencia(
  antes: object,
  despues: object,
  campos: readonly string[],
): { antes: Record<string, unknown>; despues: Record<string, unknown> } {
  /* eslint-disable security/detect-object-injection -- los campos salen de las claves del propio objeto validado */
  const registroAntes: Record<string, unknown> = {};
  const registroDespues: Record<string, unknown> = {};
  for (const campo of campos) {
    registroAntes[campo] = (antes as Record<string, unknown>)[campo];
    registroDespues[campo] = (despues as Record<string, unknown>)[campo];
  }
  /* eslint-enable security/detect-object-injection */
  return { antes: registroAntes, despues: registroDespues };
}
