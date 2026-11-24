import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ESTADOS_HALLAZGO_CERRADO,
  type EntradaActualizarCargo,
  type EntradaCambioDeTitular,
  type EntradaCrearCargo,
  type EntradaEliminarCargo,
  type EntradaSuplencia,
  type DatosDelTraspaso,
  type PrevisualizacionTraspaso,
  type RespuestaAreaSugerida,
  type RespuestaCargo,
  type RespuestaResponsabilidades,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorNoEncontrado,
  conflictoDeVersion,
} from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  DIAS_DE_VIGENCIA_DEL_TRASPASO,
  estadoDeLaSuplencia,
  hastaDelTitularAnterior,
  periodoEsValido,
  periodosSeSolapan,
  puedeEliminarseElCargo,
  cargoQueCubre,
  claveDeArea,
  sugerenciaYaExiste,
} from '../../dominio/cargo.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { BandejaSalidaServicio } from '../notificaciones/bandeja-salida.servicio.js';
import { armarCorreoHtml } from '../notificaciones/plantilla-correo.js';

const hashDeToken = (token: string): string => createHash('sha256').update(token).digest('hex');
const dia = (fecha: Date): string => formatearFechaNegocio(fecha);
const alDia = (texto: string): Date => new Date(`${texto}T00:00:00.000Z`);

const SIN_CERRAR = { estado: { notIn: [...ESTADOS_HALLAZGO_CERRADO] as string[] } };

/**
 * Cargos, titulares y suplencias (RF-60 a RF-63, F-09 y F-10). Los hallazgos se asignan a un cargo y no a una
 * persona: cambiar el titular no mueve ningún hallazgo, solo cambia quién responde por ellos, y deja constancia en cada
 * hallazgo abierto, en la bitácora y en un correo al nuevo titular con el detalle y un enlace para confirmar la recepción.
 */
@Injectable()
export class CargosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly bandeja: BandejaSalidaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private hoy(): string {
    return dia(fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria));
  }

  // ───── Consulta ─────

  async listar(): Promise<RespuestaCargo[]> {
    const hoy = this.hoy();
    const filas = await this.prisma.cargo.findMany({
      where: { eliminadoEn: null },
      orderBy: { area: 'asc' },
      include: {
        titulares: { where: { hasta: null }, orderBy: { desde: 'desc' }, take: 1 },
        suplencias: {
          where: { terminadaEn: null, hasta: { gte: alDia(hoy) } },
          orderBy: { desde: 'asc' },
        },
        _count: { select: { hallazgos: { where: { eliminadoEn: null } } } },
      },
    });
    const abiertos = await this.prisma.hallazgo.groupBy({
      by: ['cargoId'],
      where: { eliminadoEn: null, ...SIN_CERRAR },
      _count: { id: true },
    });
    const abiertosPorCargo = new Map(abiertos.map((fila) => [fila.cargoId, fila._count.id]));
    return filas.map((cargo) => this.presentar(cargo, hoy, abiertosPorCargo.get(cargo.id) ?? 0));
  }

  /** Áreas habituales de una cooperativa; marca las que ya tienen un cargo para no ofrecerlas otra vez (ADR-069). */
  async areasSugeridas(): Promise<RespuestaAreaSugerida[]> {
    const [sugeridas, cargos] = await Promise.all([
      this.prisma.areaSugerida.findMany({ orderBy: { orden: 'asc' } }),
      this.prisma.cargo.findMany({
        where: { eliminadoEn: null },
        select: { area: true, denominacion: true },
      }),
    ]);
    const areas = cargos;
    return sugeridas.map((sugerida) => ({
      id: sugerida.id,
      nombre: sugerida.nombre,
      denominacion: sugerida.denominacion,
      descripcion: sugerida.descripcion,
      existe: sugerenciaYaExiste(areas, sugerida),
    }));
  }

  /**
   * Lo que un Auditado ve depende de los cargos de los que es titular o suplente (alcance de datos), así que la persona
   * elegida debe ser una cuenta activa con ese rol. Nombre y correo salen de la cuenta, no de lo que mande el cliente:
   * los avisos del cargo no pueden ir a un correo distinto del de la cuenta que gana el acceso.
   */
  private async resolverPersona(
    persona: { usuarioId: string },
    cliente: ClienteBaseDatos,
  ): Promise<{ nombre: string; correo: string; usuarioId: string }> {
    const usuario = await cliente.usuario.findUnique({
      where: { id: persona.usuarioId },
      include: { rolUsuario: { include: { rol: true } } },
    });
    const rol = usuario?.rolUsuario?.rol;
    if (
      !usuario?.activo ||
      usuario.correo === null ||
      (rol?.claveRolBase ?? rol?.clave) !== 'auditado'
    ) {
      throw new ErrorDeNegocio(
        'PERSONA_NO_ES_AUDITADO',
        'La persona debe tener una cuenta activa con el rol de Auditado y un correo',
      );
    }
    return { nombre: usuario.nombreCompleto, correo: usuario.correo, usuarioId: usuario.id };
  }

  /**
   * El jefe del área se elige entre las cuentas (de cualquier rol: suele ser una jefatura o la Gerencia) y se guarda su
   * nombre y correo, que se mantienen al día cuando se edita la persona (ADR-071).
   */
  private async resolverJefe(
    usuarioId: string,
    cliente: ClienteBaseDatos,
  ): Promise<{ nombre: string; correo: string }> {
    const usuario = await cliente.usuario.findUnique({ where: { id: usuarioId } });
    if (!usuario?.activo || usuario.correo === null) {
      throw new ErrorDeNegocio(
        'JEFE_NO_VALIDO',
        'El jefe del área debe ser una cuenta activa con correo registrado',
      );
    }
    return { nombre: usuario.nombreCompleto, correo: usuario.correo };
  }

  private presentar(
    cargo: Prisma.CargoGetPayload<{
      include: { titulares: true; suplencias: true; _count: { select: { hallazgos: true } } };
    }>,
    hoy: string,
    abiertos: number,
  ): RespuestaCargo {
    const titular = cargo.titulares[0];
    return {
      id: cargo.id,
      area: cargo.area,
      denominacion: cargo.denominacion,
      aliasCorreo: cargo.aliasCorreo,
      nombreJefe: cargo.nombreJefe,
      correoJefe: cargo.correoJefe,
      version: cargo.version,
      titular: titular
        ? {
            id: titular.id,
            nombre: titular.nombreTitular,
            correo: titular.correoTitular,
            desde: dia(titular.desde),
            confirmado:
              titular.hashTokenTraspaso === null || titular.confirmacionTraspasoEn !== null,
            venceTraspasoEn: titular.venceTraspasoEn?.toISOString() ?? null,
          }
        : null,
      suplencias: cargo.suplencias.map((suplente) => ({
        id: suplente.id,
        nombre: suplente.nombre,
        correo: suplente.correo,
        desde: dia(suplente.desde),
        hasta: dia(suplente.hasta),
        estado: estadoDeLaSuplencia(
          { desde: dia(suplente.desde), hasta: dia(suplente.hasta) },
          hoy,
        ),
      })),
      hallazgosAbiertos: abiertos,
      hallazgosTotales: cargo._count.hallazgos,
    };
  }

  private async cargoVigente(id: string, cliente: ClienteBaseDatos = this.prisma) {
    const cargo = await cliente.cargo.findFirst({ where: { id, eliminadoEn: null } });
    if (!cargo) throw new ErrorNoEncontrado('El cargo no existe');
    return cargo;
  }

  // ───── Alta, edición y baja ─────

  async crear(entrada: EntradaCrearCargo, actor: Actor): Promise<string> {
    return this.prisma.$transaction((tx) => this.crearEn(tx, entrada, actor));
  }

  /**
   * Convierte una sugerencia del catálogo en un cargo, dentro de la transacción de quien llama: así se puede asignar un
   * área a una persona sin haberla creado antes (ADR-072). Si el cargo ya existe, devuelve el existente.
   */
  async cargoDesdeSugerenciaEn(
    tx: ClienteBaseDatos,
    areaSugeridaId: string,
    actor: Actor,
  ): Promise<string> {
    const sugerida = await tx.areaSugerida.findUnique({ where: { id: areaSugeridaId } });
    if (!sugerida) throw new ErrorNoEncontrado('El área sugerida no existe');
    // Si algún cargo ya cubre esa área (por su nombre o por su puesto) se usa ese: no se crea un segundo para lo mismo.
    const vigentes = await tx.cargo.findMany({
      where: { eliminadoEn: null },
      select: { id: true, area: true, denominacion: true },
    });
    const existente = cargoQueCubre(vigentes, sugerida);
    if (existente) return existente.id;
    return this.crearEn(tx, { area: sugerida.nombre, denominacion: sugerida.denominacion }, actor);
  }

  async crearEn(tx: ClienteBaseDatos, entrada: EntradaCrearCargo, actor: Actor): Promise<string> {
    const existente = await tx.cargo.findUnique({ where: { area: entrada.area } });
    if (existente?.eliminadoEn === null) {
      throw new ErrorDeConflicto('DUPLICADO', 'Ya existe un cargo con ese nombre de área');
    }
    // «Tesorería», «TESORERIA» y «Tesoreria » son la misma área: cada una tiene un solo titular.
    const parecidos = await tx.cargo.findMany({
      where: { eliminadoEn: null },
      select: { area: true },
    });
    if (parecidos.some((otro) => claveDeArea(otro.area) === claveDeArea(entrada.area))) {
      throw new ErrorDeConflicto('DUPLICADO', 'Ya existe un cargo con ese nombre de área');
    }
    const jefe = entrada.jefeUsuarioId
      ? await this.resolverJefe(entrada.jefeUsuarioId, tx)
      : undefined;
    const cargo = existente
      ? await tx.cargo.update({
          where: { id: existente.id },
          data: {
            eliminadoEn: null,
            denominacion: entrada.denominacion,
            aliasCorreo: entrada.aliasCorreo ?? null,
            nombreJefe: jefe?.nombre ?? null,
            correoJefe: jefe?.correo ?? null,
            version: { increment: 1 },
          },
        })
      : await tx.cargo.create({
          data: {
            area: entrada.area,
            denominacion: entrada.denominacion,
            aliasCorreo: entrada.aliasCorreo ?? null,
            nombreJefe: jefe?.nombre ?? null,
            correoJefe: jefe?.correo ?? null,
          },
        });
    const titular = entrada.titular ? await this.resolverPersona(entrada.titular, tx) : undefined;
    if (entrada.titular && titular) {
      await tx.titularCargo.create({
        data: {
          cargoId: cargo.id,
          nombreTitular: titular.nombre,
          correoTitular: titular.correo,
          usuarioId: titular.usuarioId,
          desde: alDia(entrada.titular.desde),
        },
      });
    }
    await this.bitacora.registrar(
      {
        accion: 'cargo.creado',
        entidad: 'cargos',
        entidadId: cargo.id,
        despues: { area: cargo.area, titular: titular?.nombre ?? null },
        actor,
      },
      tx,
    );
    return cargo.id;
  }

  async actualizar(
    id: string,
    { version, ...cambios }: EntradaActualizarCargo,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await this.cargoVigente(id, tx);
      if (cambios.area && cambios.area !== antes.area) {
        const otro = await tx.cargo.findUnique({ where: { area: cambios.area } });
        if (otro)
          throw new ErrorDeConflicto('DUPLICADO', 'Ya existe un cargo con ese nombre de área');
      }
      // `null` quita al jefe; un identificador lo cambia por los datos de esa cuenta.
      const jefe =
        typeof cambios.jefeUsuarioId === 'string'
          ? await this.resolverJefe(cambios.jefeUsuarioId, tx)
          : undefined;
      const cambiaElJefe = cambios.jefeUsuarioId !== undefined;
      const resultado = await tx.cargo.updateMany({
        where: { id, version },
        data: {
          ...(cambios.area !== undefined && { area: cambios.area }),
          ...(cambios.denominacion !== undefined && { denominacion: cambios.denominacion }),
          ...(cambios.aliasCorreo !== undefined && { aliasCorreo: cambios.aliasCorreo }),
          ...(cambiaElJefe && {
            nombreJefe: jefe?.nombre ?? null,
            correoJefe: jefe?.correo ?? null,
          }),
          version: { increment: 1 },
        },
      });
      if (resultado.count === 0) throw conflictoDeVersion(antes.version);
      await this.bitacora.registrar(
        {
          accion: 'cargo.actualizado',
          entidad: 'cargos',
          entidadId: id,
          antes: { area: antes.area, denominacion: antes.denominacion, jefe: antes.nombreJefe },
          despues: { ...cambios, ...(cambiaElJefe ? { jefe: jefe?.nombre ?? null } : {}) },
          actor,
        },
        tx,
      );
    });
  }

  /** Un cargo con hallazgos no se elimina (RF-63): se edita o se le cambia el titular. */
  async eliminar(id: string, { motivo }: EntradaEliminarCargo, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const cargo = await this.cargoVigente(id, tx);
      const hallazgos = await tx.hallazgo.count({ where: { cargoId: id } });
      if (!puedeEliminarseElCargo(hallazgos)) {
        throw new ErrorDeNegocio(
          'CARGO_CON_HALLAZGOS',
          'El cargo tiene hallazgos: edítelo o cámbiele el titular',
          { hallazgos },
        );
      }
      await tx.cargo.update({
        where: { id },
        data: { eliminadoEn: this.reloj.ahora(), version: { increment: 1 } },
      });
      await this.bitacora.registrar(
        {
          accion: 'cargo.eliminado',
          entidad: 'cargos',
          entidadId: id,
          antes: { area: cargo.area },
          despues: { motivo },
          actor,
        },
        tx,
      );
    });
  }

  // ───── Cambio de titular (F-09) ─────

  private async hallazgosAbiertosDelCargo(
    cargoId: string,
    cliente: ClienteBaseDatos = this.prisma,
  ) {
    return cliente.hallazgo.findMany({
      where: { cargoId, eliminadoEn: null, ...SIN_CERRAR },
      select: { id: true, codigo: true, titulo: true, estado: true, fechaCompromiso: true },
      orderBy: { codigo: 'asc' },
    });
  }

  /** Quiénes reciben copia del traspaso: la Jefatura y el equipo de auditoría con correo, y el jefe del cargo. */
  private async copiasDelTraspaso(cargoCorreoJefe: string | null): Promise<string[]> {
    const usuarios = await this.prisma.usuario.findMany({
      where: {
        activo: true,
        correo: { not: null },
        rolUsuario: {
          is: {
            rol: {
              OR: [
                { clave: { in: ['auditor', 'jefatura_auditoria'] } },
                { claveRolBase: { in: ['auditor', 'jefatura_auditoria'] } },
              ],
            },
          },
        },
      },
      select: { correo: true },
    });
    return [
      ...new Set(
        [...usuarios.map((u) => u.correo ?? ''), cargoCorreoJefe ?? ''].filter((c) => c !== ''),
      ),
    ];
  }

  async previsualizarTraspaso(
    id: string,
    entrada: EntradaCambioDeTitular,
  ): Promise<PrevisualizacionTraspaso> {
    const cargo = await this.cargoVigente(id);
    const hallazgos = await this.hallazgosAbiertosDelCargo(id);
    const persona = await this.resolverPersona(entrada, this.prisma);
    return {
      asunto: `Traspaso de hallazgos del cargo ${cargo.area}`,
      destinatarios: [persona.correo],
      conCopia: await this.copiasDelTraspaso(cargo.correoJefe),
      hallazgos: hallazgos.map((h) => ({
        codigo: h.codigo,
        titulo: h.titulo,
        estado: h.estado,
        fechaCompromiso: h.fechaCompromiso ? dia(h.fechaCompromiso) : null,
      })),
    };
  }

  /**
   * Registra al nuevo titular: el anterior queda hasta el día previo, cada hallazgo abierto deja constancia del
   * cambio, se envía el correo con el detalle y el enlace de confirmación (15 días) y todo queda en la bitácora.
   */
  async cambiarTitular(id: string, entrada: EntradaCambioDeTitular, actor: Actor): Promise<void> {
    await this.prisma.$transaction((tx) => this.cambiarTitularEn(tx, id, entrada, actor));
  }

  /**
   * El mismo cambio, dentro de la transacción de quien lo llama: la baja de una persona lo usa para traspasar sus
   * áreas y desactivar la cuenta de una sola vez (ADR-070).
   */
  async cambiarTitularEn(
    tx: ClienteBaseDatos,
    id: string,
    entrada: EntradaCambioDeTitular,
    actor: Actor,
  ): Promise<void> {
    const ahora = this.reloj.ahora();
    const token = randomBytes(32).toString('base64url');
    const organizacion = await tx.organizacion.findUniqueOrThrow({
      where: { id: 1 },
      select: { nombre: true },
    });
    const cargo = await this.cargoVigente(id, tx);
    const persona = await this.resolverPersona(entrada, tx);
    const anterior = await tx.titularCargo.findFirst({
      where: { cargoId: id, hasta: null },
      orderBy: { desde: 'desc' },
    });
    if (anterior) {
      await tx.titularCargo.update({
        where: { id: anterior.id },
        data: { hasta: alDia(hastaDelTitularAnterior(entrada.desde, dia(anterior.desde))) },
      });
    }
    await tx.titularCargo.create({
      data: {
        cargoId: id,
        nombreTitular: persona.nombre,
        correoTitular: persona.correo,
        usuarioId: persona.usuarioId,
        desde: alDia(entrada.desde),
        hashTokenTraspaso: hashDeToken(token),
        venceTraspasoEn: new Date(ahora.getTime() + DIAS_DE_VIGENCIA_DEL_TRASPASO * 86_400_000),
      },
    });
    const hallazgos = await this.hallazgosAbiertosDelCargo(id, tx);
    if (hallazgos.length > 0) {
      await tx.eventoHallazgo.createMany({
        data: hallazgos.map((hallazgo) => ({
          hallazgoId: hallazgo.id,
          actorId: actor.usuarioId,
          nombreActor: actor.nombreCompleto,
          tipo: 'titular_cambiado',
          datos: {
            cargo: cargo.area,
            anterior: anterior?.nombreTitular ?? null,
            nuevo: persona.nombre,
          },
        })),
      });
    }
    await this.bandeja.encolar(
      {
        destinatarios: [persona.correo],
        conCopia: await this.copiasDelTraspaso(cargo.correoJefe),
        asunto: `Traspaso de hallazgos del cargo ${cargo.area}`,
        html: armarCorreoHtml({
          organizacion: organizacion.nombre,
          titulo: `Traspaso de hallazgos del cargo ${cargo.area}`,
          parrafos: [
            `Hola ${persona.nombre}: desde el ${entrada.desde} usted es el titular del cargo ${cargo.area}.`,
            hallazgos.length === 0
              ? 'Por ahora el cargo no tiene hallazgos abiertos.'
              : `Se le traspasan ${String(hallazgos.length)} hallazgos abiertos: ${hallazgos.map((h) => h.codigo).join(', ')}.`,
            `Confirme que recibió el traspaso con el enlace de abajo; sirve durante ${String(DIAS_DE_VIGENCIA_DEL_TRASPASO)} días.`,
          ],
          enlace: {
            texto: 'Confirmar la recepción',
            url: `${this.configuracion.urlPublica}/traspaso/${token}`,
          },
        }),
      },
      tx,
    );
    await this.bitacora.registrar(
      {
        accion: 'cargo.titular_cambiado',
        entidad: 'cargos',
        entidadId: id,
        antes: { titular: anterior?.nombreTitular ?? null },
        despues: {
          titular: persona.nombre,
          desde: entrada.desde,
          hallazgosTraspasados: hallazgos.length,
        },
        actor,
      },
      tx,
    );
  }

  /** Traspasa el área a una cuenta ya elegida (nombre y correo salen de la cuenta), desde hoy. */
  async traspasarAUsuario(
    tx: ClienteBaseDatos,
    cargoId: string,
    usuarioId: string,
    actor: Actor,
  ): Promise<void> {
    await this.cambiarTitularEn(tx, cargoId, { usuarioId, desde: this.hoy() }, actor);
  }

  /** Deja el área sin titular: el actual termina hoy. Solo se usa si el área no tiene hallazgos abiertos. */
  async retirarTitularEn(tx: ClienteBaseDatos, cargoId: string, actor: Actor): Promise<void> {
    const cargo = await this.cargoVigente(cargoId, tx);
    const titular = await tx.titularCargo.findFirst({
      where: { cargoId, hasta: null },
      orderBy: { desde: 'desc' },
    });
    if (!titular) return;
    await tx.titularCargo.update({
      where: { id: titular.id },
      data: { hasta: alDia(hastaDelTitularAnterior(this.hoy(), dia(titular.desde))) },
    });
    await this.bitacora.registrar(
      {
        accion: 'cargo.titular_retirado',
        entidad: 'cargos',
        entidadId: cargoId,
        antes: { titular: titular.nombreTitular },
        despues: { area: cargo.area },
        actor,
      },
      tx,
    );
  }

  /** Termina las suplencias vigentes o próximas de una persona; el historial de quién cubrió el cargo se conserva. */
  async terminarSuplenciasDeEn(
    tx: ClienteBaseDatos,
    usuarioId: string,
    actor: Actor,
  ): Promise<number> {
    const suplencias = await tx.suplencia.findMany({
      where: { usuarioId, terminadaEn: null, hasta: { gte: alDia(this.hoy()) } },
    });
    for (const suplencia of suplencias) {
      await tx.suplencia.update({
        where: { id: suplencia.id },
        data: { terminadaEn: this.reloj.ahora() },
      });
      await this.bitacora.registrar(
        {
          accion: 'cargo.suplencia_terminada',
          entidad: 'cargos',
          entidadId: suplencia.cargoId,
          antes: { suplente: suplencia.nombre },
          despues: { motivo: 'Baja de la persona' },
          actor,
        },
        tx,
      );
    }
    return suplencias.length;
  }

  /** Las áreas de las que una persona es titular hoy, con sus hallazgos abiertos, y sus suplencias vigentes o próximas. */
  async responsabilidadesDe(
    usuarioId: string,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<RespuestaResponsabilidades> {
    const titulares = await cliente.titularCargo.findMany({
      where: { usuarioId, hasta: null, cargo: { eliminadoEn: null } },
      select: { cargo: { select: { id: true, area: true } } },
      orderBy: { cargo: { area: 'asc' } },
    });
    const abiertos = await cliente.hallazgo.groupBy({
      by: ['cargoId'],
      where: {
        eliminadoEn: null,
        cargoId: { in: titulares.map((t) => t.cargo.id) },
        ...SIN_CERRAR,
      },
      _count: { id: true },
    });
    const abiertosPorCargo = new Map(abiertos.map((fila) => [fila.cargoId, fila._count.id]));
    const suplencias = await cliente.suplencia.count({
      where: { usuarioId, terminadaEn: null, hasta: { gte: alDia(this.hoy()) } },
    });
    return {
      areas: titulares.map(({ cargo }) => {
        const hallazgosAbiertos = abiertosPorCargo.get(cargo.id) ?? 0;
        return {
          cargoId: cargo.id,
          area: cargo.area,
          hallazgosAbiertos,
          obligatorio: hallazgosAbiertos > 0,
        };
      }),
      suplencias,
    };
  }

  // ───── Suplencias (F-10) ─────

  async agregarSuplencia(id: string, entrada: EntradaSuplencia, actor: Actor): Promise<string> {
    if (!periodoEsValido(entrada)) {
      throw new ErrorDeNegocio(
        'PERIODO_INVALIDO',
        'La fecha final no puede ser anterior a la inicial',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      await this.cargoVigente(id, tx);
      const persona = await this.resolverPersona(entrada, tx);
      const vigentes = await tx.suplencia.findMany({ where: { cargoId: id, terminadaEn: null } });
      if (
        vigentes.some((s) =>
          periodosSeSolapan(entrada, { desde: dia(s.desde), hasta: dia(s.hasta) }),
        )
      ) {
        throw new ErrorDeNegocio(
          'SUPLENCIA_SOLAPADA',
          'El cargo ya tiene un suplente en esas fechas',
        );
      }
      const suplencia = await tx.suplencia.create({
        data: {
          cargoId: id,
          nombre: persona.nombre,
          correo: persona.correo,
          usuarioId: persona.usuarioId,
          desde: alDia(entrada.desde),
          hasta: alDia(entrada.hasta),
        },
      });
      await this.bitacora.registrar(
        {
          accion: 'cargo.suplencia_agregada',
          entidad: 'cargos',
          entidadId: id,
          despues: { suplente: persona.nombre, desde: entrada.desde, hasta: entrada.hasta },
          actor,
        },
        tx,
      );
      return suplencia.id;
    });
  }

  /** Termina una suplencia sin borrarla: queda el historial de quién cubrió el cargo. */
  async terminarSuplencia(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const suplencia = await tx.suplencia.findUnique({ where: { id } });
      if (suplencia?.terminadaEn !== null) throw new ErrorNoEncontrado('La suplencia no existe');
      await tx.suplencia.update({ where: { id }, data: { terminadaEn: this.reloj.ahora() } });
      await this.bitacora.registrar(
        {
          accion: 'cargo.suplencia_terminada',
          entidad: 'cargos',
          entidadId: suplencia.cargoId,
          antes: { suplente: suplencia.nombre },
          actor,
        },
        tx,
      );
    });
  }

  // ───── Enlace de traspaso (público, de un solo uso, con vencimiento) ─────

  private async titularPorToken(token: string) {
    const titular = await this.prisma.titularCargo.findFirst({
      where: { hashTokenTraspaso: hashDeToken(token), venceTraspasoEn: { gt: this.reloj.ahora() } },
      include: { cargo: true },
    });
    // Un enlace inexistente, vencido o de un cargo eliminado responde siempre lo mismo.
    if (titular?.cargo.eliminadoEn !== null) throw new ErrorNoEncontrado('El enlace no es válido');
    return titular;
  }

  async verTraspaso(token: string): Promise<DatosDelTraspaso> {
    const titular = await this.titularPorToken(token);
    const hallazgos = await this.hallazgosAbiertosDelCargo(titular.cargoId);
    return {
      cargo: titular.cargo.area,
      titular: titular.nombreTitular,
      desde: dia(titular.desde),
      vence: titular.venceTraspasoEn?.toISOString() ?? '',
      confirmado: titular.confirmacionTraspasoEn !== null,
      hallazgos: hallazgos.map((h) => ({
        codigo: h.codigo,
        titulo: h.titulo,
        estado: h.estado,
        fechaCompromiso: h.fechaCompromiso ? dia(h.fechaCompromiso) : null,
      })),
    };
  }

  /** Confirma la recepción. Repetirlo no cambia nada. */
  async confirmarTraspaso(token: string): Promise<void> {
    const titular = await this.titularPorToken(token);
    if (titular.confirmacionTraspasoEn !== null) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.titularCargo.update({
        where: { id: titular.id },
        data: { confirmacionTraspasoEn: this.reloj.ahora() },
      });
      await this.bitacora.registrar(
        {
          accion: 'cargo.traspaso_confirmado',
          entidad: 'cargos',
          entidadId: titular.cargoId,
          despues: { titular: titular.nombreTitular },
        },
        tx,
      );
    });
  }
}
