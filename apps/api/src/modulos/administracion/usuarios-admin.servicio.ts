import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ESTADOS_HALLAZGO_CERRADO } from '@sigaud/shared';
import type {
  EntradaActualizarUsuario,
  EntradaBajaUsuario,
  EntradaCrearUsuario,
  RespuestaResponsabilidades,
  RespuestaRolAdministracion,
  RespuestaUsuario,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorNoEncontrado,
  ErrorProhibido,
  conflictoDeVersion,
} from '../../comun/errores.js';
import { fechaDeNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  HORAS_DE_VIGENCIA_DEL_ENLACE_DE_CONTRASENA,
  dejaSinAdministrador,
  normalizarNombrePersona,
} from '../../dominio/usuario.js';
import { ConfiguracionAutenticacionServicio } from '../autenticacion/configuracion-autenticacion.servicio.js';
import { DobleFactorServicio } from '../autenticacion/doble-factor.servicio.js';
import { SesionesServicio } from '../autenticacion/sesiones.servicio.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { CargosServicio } from '../cargos/cargos.servicio.js';
import { BandejaSalidaServicio } from '../notificaciones/bandeja-salida.servicio.js';
import { armarCorreoHtml } from '../notificaciones/plantilla-correo.js';

const hashDeToken = (token: string): string => createHash('sha256').update(token).digest('hex');
const CLAVE_ADMINISTRADOR = 'administrador';

const incluirRol = {
  rolUsuario: { include: { rol: true } },
  areaPertenencia: { select: { id: true, area: true } },
  secretoDobleFactor: true,
  dobleRolJefatura: true,
} as const;
type UsuarioConRol = Prisma.UsuarioGetPayload<{ include: typeof incluirRol }>;

/** Las cuentas del directorio activo siguen al directorio: SIGAUD no las edita ni las elimina a mano. */
function exigirCuentaLocal(usuario: { origenAutenticacion: string }): void {
  if (usuario.origenAutenticacion !== 'local') {
    throw new ErrorDeNegocio(
      'CUENTA_DEL_DIRECTORIO',
      'Esta cuenta viene del directorio activo: sus datos se cambian allí',
    );
  }
}

/**
 * Administración de usuarios (RF-100, SoD-1): alta con invitación por correo, edición, activación, cierre de
 * sesiones, restablecimiento del doble factor y baja de las cuentas sin historial. Cada persona tiene un solo rol.
 */
@Injectable()
export class UsuariosAdminServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly bandeja: BandejaSalidaServicio,
    private readonly sesiones: SesionesServicio,
    private readonly dobleFactor: DobleFactorServicio,
    private readonly cargos: CargosServicio,
    private readonly autenticacion: ConfiguracionAutenticacionServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  // ───── Consulta ─────

  async listar(): Promise<RespuestaUsuario[]> {
    const usuarios = await this.prisma.usuario.findMany({
      orderBy: { nombreCompleto: 'asc' },
      include: incluirRol,
    });
    // Áreas de las que cada persona es titular hoy (el titular vigente es el que no tiene fecha final).
    const titulares = await this.prisma.titularCargo.findMany({
      where: { hasta: null, usuarioId: { not: null }, cargo: { eliminadoEn: null } },
      select: { usuarioId: true, cargo: { select: { area: true } } },
      orderBy: { cargo: { area: 'asc' } },
    });
    const areasPorUsuario = new Map<string, string[]>();
    for (const titular of titulares) {
      if (titular.usuarioId === null) continue;
      areasPorUsuario.set(titular.usuarioId, [
        ...(areasPorUsuario.get(titular.usuarioId) ?? []),
        titular.cargo.area,
      ]);
    }
    return usuarios.map((usuario) =>
      this.presentar(usuario, areasPorUsuario.get(usuario.id) ?? []),
    );
  }

  async roles(): Promise<RespuestaRolAdministracion[]> {
    const roles = await this.prisma.rol.findMany({ orderBy: { nombre: 'asc' } });
    return roles.map((rol) => ({
      clave: rol.clave,
      nombre: rol.nombre,
      claveBase: rol.claveRolBase,
    }));
  }

  private presentar(usuario: UsuarioConRol, areas: string[]): RespuestaUsuario {
    const rol = usuario.rolUsuario?.rol;
    const ahora = this.reloj.ahora();
    return {
      id: usuario.id,
      nombreUsuario: usuario.nombreUsuario,
      nombreCompleto: usuario.nombreCompleto,
      correo: usuario.correo,
      origenAutenticacion: usuario.origenAutenticacion,
      rol: {
        clave: rol?.clave ?? '',
        nombre: rol?.nombre ?? '',
        claveBase: rol?.claveRolBase ?? rol?.clave ?? null,
      },
      activo: usuario.activo,
      areaPertenencia: usuario.areaPertenencia ?? null,
      atributosDirectorio: atributosDeCuenta(usuario),
      sincronizadoEn: usuario.sincronizadoEn?.toISOString() ?? null,
      editable: usuario.origenAutenticacion === 'local',
      bloqueado: usuario.bloqueadoHasta !== null && usuario.bloqueadoHasta > ahora,
      dobleFactorInscrito: usuario.secretoDobleFactor?.confirmadoEn != null,
      requiereDobleFactor: usuario.requiereDobleFactor,
      auditorAdicional: usuario.dobleRolJefatura !== null,
      sinContrasena: usuario.origenAutenticacion === 'local' && usuario.hashContrasena === null,
      ultimoIngresoEn: usuario.ultimoIngresoEn?.toISOString() ?? null,
      areas,
      version: usuario.version,
    };
  }

  private async cargar(
    id: string,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<UsuarioConRol> {
    const usuario = await cliente.usuario.findUnique({ where: { id }, include: incluirRol });
    if (!usuario) throw new ErrorNoEncontrado('La persona no existe');
    return usuario;
  }

  /** Toda persona pertenece a un área (ADR-099): sin área de pertenencia no se activa. */
  private exigirAreaDePertenencia(usuario: UsuarioConRol): void {
    if (usuario.areaPertenenciaId === null) {
      throw new ErrorDeNegocio(
        'SIN_AREA_DE_PERTENENCIA',
        'La persona debe pertenecer a un área antes de activarse. Asígnele un área.',
      );
    }
  }

  private esAdministrador(usuario: UsuarioConRol): boolean {
    const rol = usuario.rolUsuario?.rol;
    return rol?.clave === CLAVE_ADMINISTRADOR || rol?.claveRolBase === CLAVE_ADMINISTRADOR;
  }

  private async administradoresActivos(cliente: ClienteBaseDatos): Promise<number> {
    return cliente.usuario.count({
      where: {
        activo: true,
        rolUsuario: {
          is: {
            rol: {
              OR: [{ clave: CLAVE_ADMINISTRADOR }, { claveRolBase: CLAVE_ADMINISTRADOR }],
            },
          },
        },
      },
    });
  }

  /** Quien administra no puede quitarse el acceso a sí mismo, y siempre queda un Administrador activo. */
  private async protegerAcceso(
    actor: Actor,
    objetivo: UsuarioConRol,
    cliente: ClienteBaseDatos,
  ): Promise<void> {
    if (objetivo.id === actor.usuarioId) {
      throw new ErrorDeNegocio(
        'ACCION_SOBRE_SI_MISMO',
        'No puede hacerse esto a su propia cuenta: se quedaría sin acceso',
      );
    }
    const afecta = this.esAdministrador(objetivo) && objetivo.activo;
    if (dejaSinAdministrador(await this.administradoresActivos(cliente), afecta)) {
      throw new ErrorDeNegocio(
        'ULTIMO_ADMINISTRADOR',
        'Debe quedar al menos un Administrador activo',
      );
    }
  }

  /**
   * SoD-1: la misma persona no puede tener dos cuentas, porque con dos roles podría aprobar su propio trabajo. Se
   * compara el nombre sin tildes ni mayúsculas, incluidas las cuentas desactivadas.
   */
  private async verificarPersonaUnica(
    nombreCompleto: string,
    rolClave: string,
    excluirId: string | undefined,
    cliente: ClienteBaseDatos,
  ): Promise<void> {
    const buscado = normalizarNombrePersona(nombreCompleto);
    const otros = await cliente.usuario.findMany({
      where: excluirId ? { id: { not: excluirId } } : {},
      include: { rolUsuario: { include: { rol: true } } },
    });
    const repetido = otros.find((o) => normalizarNombrePersona(o.nombreCompleto) === buscado);
    if (!repetido) return;
    if (repetido.rolUsuario?.rol.clave !== rolClave) {
      throw new ErrorDeNegocio(
        'UN_ROL_POR_PERSONA',
        'Esa persona ya tiene una cuenta con otro rol: cada persona tiene un solo rol',
        { usuario: repetido.nombreUsuario },
      );
    }
    throw new ErrorDeConflicto('DUPLICADO', 'Esa persona ya tiene una cuenta', {
      usuario: repetido.nombreUsuario,
    });
  }

  private async verificarCorreoLibre(
    correo: string,
    excluirId: string | undefined,
    cliente: ClienteBaseDatos,
  ): Promise<void> {
    const repetido = await cliente.usuario.findFirst({
      where: {
        correo: { equals: correo, mode: 'insensitive' },
        ...(excluirId ? { id: { not: excluirId } } : {}),
      },
    });
    if (repetido) {
      throw new ErrorDeConflicto('DUPLICADO', 'Ese correo ya lo usa otra cuenta', {
        campo: 'correo',
      });
    }
  }

  private async rolPorClave(clave: string, cliente: ClienteBaseDatos) {
    const rol = await cliente.rol.findUnique({ where: { clave } });
    if (!rol) throw new ErrorDeNegocio('ROL_NO_EXISTE', 'El rol indicado no existe');
    return rol;
  }

  // ───── Alta y edición ─────

  /**
   * Deja a la persona recién creada como titular de un área que todavía no tiene (ADR-069). Si el área ya tiene
   * titular, el cambio pasa por «Cambiar titular» de Cargos, que avisa y traspasa los hallazgos abiertos.
   */
  private async asignarComoTitular(
    cargoId: string,
    usuario: { id: string; nombreCompleto: string; correo: string | null },
    actor: Actor,
    tx: ClienteBaseDatos,
  ): Promise<void> {
    const cargo = await tx.cargo.findFirst({ where: { id: cargoId, eliminadoEn: null } });
    if (!cargo) throw new ErrorNoEncontrado('El área no existe');
    const vigente = await tx.titularCargo.findFirst({ where: { cargoId, hasta: null } });
    if (vigente) {
      throw new ErrorDeNegocio(
        'CARGO_CON_TITULAR',
        'El área ya tiene titular: cámbielo desde Cargos para que se avise y se traspasen los hallazgos',
      );
    }
    const nuevo = await tx.titularCargo.create({
      data: {
        cargoId,
        nombreTitular: usuario.nombreCompleto,
        correoTitular: usuario.correo ?? '',
        usuarioId: usuario.id,
        desde: fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
      },
    });
    await this.bitacora.registrar(
      {
        accion: 'cargo.titular_asignado',
        entidad: 'cargos',
        entidadId: cargoId,
        despues: { area: cargo.area, titular: usuario.nombreCompleto },
        actor,
      },
      tx,
    );
    // Quien pasa a ser responsable de un área queda con el rol Auditado (ADR-099).
    await this.cargos.sincronizarRolEn(tx, usuario.id, actor);
    // H-AD14: los hallazgos abiertos del área (que no tenían responsable) pasan a la nueva titular.
    const abiertos = await tx.hallazgo.findMany({
      where: { cargoId, eliminadoEn: null, estado: { notIn: [...ESTADOS_HALLAZGO_CERRADO] } },
      select: { id: true },
    });
    if (abiertos.length > 0) {
      await tx.hallazgo.updateMany({
        where: { id: { in: abiertos.map((h) => h.id) } },
        data: { titularId: nuevo.id },
      });
      await tx.eventoHallazgo.createMany({
        data: abiertos.map((h) => ({
          hallazgoId: h.id,
          actorId: actor.usuarioId,
          nombreActor: actor.nombreCompleto,
          tipo: 'titular_cambiado',
          datos: { cargo: cargo.area, anterior: null, nuevo: usuario.nombreCompleto },
        })),
      });
    }
  }

  /**
   * La persona se escribe una sola vez, aquí. Las áreas guardan una copia de su nombre y correo (a quién se avisa), así
   * que cuando cambian se actualiza lo vigente: titular, suplencias en curso y jefe de área (ADR-071).
   */
  private async propagarDatosDePersona(
    tx: ClienteBaseDatos,
    usuarioId: string,
    correoAnterior: string | null,
    cambios: { nombreCompleto?: string | undefined; correo?: string | undefined },
  ): Promise<void> {
    const { nombreCompleto, correo } = cambios;
    await tx.titularCargo.updateMany({
      where: { usuarioId, hasta: null },
      data: {
        ...(nombreCompleto !== undefined && { nombreTitular: nombreCompleto }),
        ...(correo !== undefined && { correoTitular: correo }),
      },
    });
    await tx.suplencia.updateMany({
      where: { usuarioId, terminadaEn: null },
      data: {
        ...(nombreCompleto !== undefined && { nombre: nombreCompleto }),
        ...(correo !== undefined && { correo }),
      },
    });
    if (correoAnterior !== null) {
      await tx.cargo.updateMany({
        where: { correoJefe: correoAnterior, eliminadoEn: null },
        data: {
          ...(nombreCompleto !== undefined && { nombreJefe: nombreCompleto }),
          ...(correo !== undefined && { correoJefe: correo }),
        },
      });
    }
  }

  async crear(entrada: EntradaCrearUsuario, actor: Actor): Promise<string> {
    const { cargoId, areaSugeridaId } = entrada;
    const token = randomBytes(32).toString('base64url');
    const organizacion = await this.prisma.organizacion.findUniqueOrThrow({
      where: { id: 1 },
      select: { nombre: true },
    });
    // Las cuentas creadas aquí son locales: las del directorio llegan con la sincronización.
    const politica = await this.autenticacion.obtener();
    if (!politica.cuentasLocales) {
      throw new ErrorDeNegocio('METODO_NO_HABILITADO', 'Ese método de ingreso no está habilitado');
    }
    return this.prisma.$transaction(async (tx) => {
      // El rol Auditado no se elige: lo tiene quien es responsable de un área (ADR-099).
      if (entrada.rol === 'auditado') {
        throw new ErrorDeNegocio(
          'ROL_AUDITADO_DERIVADO',
          'El rol Auditado lo tiene quien es responsable de un área o suplente. Asígnele el área en Áreas.',
        );
      }
      const rol = await this.rolPorClave(entrada.rol, tx);
      const areaDePertenencia = await tx.cargo.findFirst({
        where: { id: entrada.areaPertenenciaId, eliminadoEn: null },
        select: { id: true },
      });
      if (!areaDePertenencia) throw new ErrorNoEncontrado('El área no existe');
      // Segregación: la Jefatura crea personas, pero no cuentas con poder de administración del sistema.
      if (
        actor.rolBase === 'jefatura_auditoria' &&
        (rol.claveRolBase ?? rol.clave) === 'administrador'
      ) {
        throw new ErrorProhibido(
          'VIOLACION_SEGREGACION',
          'La Jefatura de Auditoría no puede crear cuentas de Administrador',
        );
      }
      const existente = await tx.usuario.findFirst({
        where: { nombreUsuario: { equals: entrada.nombreUsuario, mode: 'insensitive' } },
      });
      if (existente) {
        throw new ErrorDeConflicto('DUPLICADO', 'Ese nombre de usuario ya existe', {
          campo: 'nombreUsuario',
        });
      }
      await this.verificarCorreoLibre(entrada.correo, undefined, tx);
      await this.verificarPersonaUnica(entrada.nombreCompleto, rol.clave, undefined, tx);

      const usuario = await tx.usuario.create({
        data: {
          nombreUsuario: entrada.nombreUsuario,
          nombreCompleto: entrada.nombreCompleto,
          correo: entrada.correo,
          requiereDobleFactor: entrada.requiereDobleFactor ?? false,
          origenAutenticacion: 'local',
          areaPertenenciaId: entrada.areaPertenenciaId,
          atributosDirectorio: {
            cargo: entrada.cargo,
            telefono: entrada.telefono,
            oficina: entrada.oficina,
          },
          creadoPor: actor.usuarioId,
          rolUsuario: { create: { rolId: rol.id } },
        },
      });
      await this.emitirEnlaceDeContrasena(tx, usuario, token, organizacion.nombre, 'invitacion');
      await this.bitacora.registrar(
        {
          accion: 'usuario.creado',
          entidad: 'usuarios',
          entidadId: usuario.id,
          despues: { nombreUsuario: usuario.nombreUsuario, rol: rol.clave, origen: 'local' },
          actor,
        },
        tx,
      );
      const area =
        areaSugeridaId !== undefined
          ? await this.cargos.cargoDesdeSugerenciaEn(tx, areaSugeridaId, actor)
          : cargoId;
      if (area !== undefined) await this.asignarComoTitular(area, usuario, actor, tx);
      return usuario.id;
    });
  }

  async actualizar(
    id: string,
    { version, ...cambios }: EntradaActualizarUsuario,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const antes = await this.cargar(id, tx);
      if (antes.version !== version) throw conflictoDeVersion(antes.version);
      exigirCuentaLocal(antes);

      const rolNuevo =
        cambios.rol !== undefined && cambios.rol !== antes.rolUsuario?.rol.clave
          ? await this.rolPorClave(cambios.rol, tx)
          : undefined;
      if (rolNuevo?.clave === 'auditado') {
        throw new ErrorDeNegocio(
          'ROL_AUDITADO_DERIVADO',
          'El rol Auditado lo tiene quien es responsable de un área o suplente. Asígnele el área en Áreas.',
        );
      }
      if (
        rolNuevo !== undefined &&
        antes.rolUsuario?.rol.clave === 'auditado' &&
        (await this.cargos.esResponsableVigente(tx, id))
      ) {
        throw new ErrorDeNegocio(
          'ROL_AUDITADO_DERIVADO',
          'Es responsable de un área: para cambiar su rol, primero cambie el responsable en Áreas.',
        );
      }
      if (rolNuevo) {
        // Cambiar el propio rol o dejar sin Administrador cierra el acceso de quien administra.
        await this.protegerAcceso(actor, antes, tx);
      }
      const rolFinal = rolNuevo?.clave ?? antes.rolUsuario?.rol.clave ?? '';
      if (cambios.nombreCompleto !== undefined || rolNuevo) {
        await this.verificarPersonaUnica(
          cambios.nombreCompleto ?? antes.nombreCompleto,
          rolFinal,
          id,
          tx,
        );
      }
      if (cambios.correo !== undefined) await this.verificarCorreoLibre(cambios.correo, id, tx);
      if (
        (cambios.cargoId !== undefined || cambios.areaSugeridaId !== undefined) &&
        !antes.activo
      ) {
        throw new ErrorDeNegocio(
          'PERSONA_SIN_CUENTA_ACTIVA',
          'Solo una cuenta activa puede responder por un área',
        );
      }
      if (cambios.areaPertenenciaId !== undefined) {
        const area = await tx.cargo.findFirst({
          where: { id: cambios.areaPertenenciaId, eliminadoEn: null },
          select: { id: true },
        });
        if (!area) throw new ErrorNoEncontrado('El área no existe');
      }

      const datosDeCuenta = atributosLocales(antes.atributosDirectorio, cambios);
      const { count } = await tx.usuario.updateMany({
        where: { id, version },
        data: {
          ...(datosDeCuenta !== undefined && { atributosDirectorio: datosDeCuenta }),
          ...(cambios.areaPertenenciaId !== undefined && {
            areaPertenenciaId: cambios.areaPertenenciaId,
          }),
          ...(cambios.nombreCompleto !== undefined && { nombreCompleto: cambios.nombreCompleto }),
          ...(cambios.correo !== undefined && { correo: cambios.correo }),
          ...(cambios.requiereDobleFactor !== undefined && {
            requiereDobleFactor: cambios.requiereDobleFactor,
          }),
          actualizadoPor: actor.usuarioId,
          version: { increment: 1 },
        },
      });
      if (count === 0) throw conflictoDeVersion(antes.version);
      if (rolNuevo) {
        await tx.rolUsuario.update({ where: { usuarioId: id }, data: { rolId: rolNuevo.id } });
        // Los permisos cambian: la sesión abierta debe volver a leerlos.
        await tx.sesion.deleteMany({ where: { usuarioId: id } });
      }
      await this.aplicarAuditorAdicional(tx, id, antes.rolUsuario?.rol, rolNuevo, cambios, actor);
      if (cambios.nombreCompleto !== undefined || cambios.correo !== undefined) {
        await this.propagarDatosDePersona(tx, id, antes.correo, cambios);
      }
      const areaAsignada =
        cambios.areaSugeridaId !== undefined
          ? await this.cargos.cargoDesdeSugerenciaEn(tx, cambios.areaSugeridaId, actor)
          : cambios.cargoId;
      if (areaAsignada !== undefined) {
        await this.asignarComoTitular(
          areaAsignada,
          {
            id,
            nombreCompleto: cambios.nombreCompleto ?? antes.nombreCompleto,
            correo: cambios.correo ?? antes.correo,
          },
          actor,
          tx,
        );
      }
      await this.bitacora.registrar(
        {
          accion: 'usuario.actualizado',
          entidad: 'usuarios',
          entidadId: id,
          antes: {
            nombreCompleto: antes.nombreCompleto,
            correo: antes.correo,
            rol: antes.rolUsuario?.rol.clave,
            requiereDobleFactor: antes.requiereDobleFactor,
          },
          despues: { ...cambios, ...(rolNuevo ? { rol: rolNuevo.clave } : {}) },
          actor,
        },
        tx,
      );
    });
  }

  /**
   * Doble rol Jefatura + Auditor (ADR-085). Solo la Jefatura puede tenerlo y solo una persona a la vez.
   * Si la persona deja la Jefatura, el segundo rol se quita.
   */
  private async aplicarAuditorAdicional(
    tx: ClienteBaseDatos,
    id: string,
    rolAntes: { clave: string; claveRolBase: string | null } | undefined,
    rolNuevo: { clave: string; claveRolBase: string | null } | undefined,
    cambios: { auditorAdicional?: boolean | undefined },
    actor: Actor,
  ): Promise<void> {
    const rolFinal = rolNuevo ?? rolAntes;
    const esJefatura = (rolFinal?.claveRolBase ?? rolFinal?.clave) === 'jefatura_auditoria';
    const actual = await tx.dobleRolJefatura.findUnique({ where: { usuarioId: id } });

    if (cambios.auditorAdicional === true) {
      if (!esJefatura) {
        throw new ErrorDeNegocio(
          'DOBLE_ROL_REQUIERE_JEFATURA',
          'Solo la Jefatura de Auditoría puede tener también el rol de auditora',
        );
      }
      const otra = await tx.dobleRolJefatura.findFirst({ where: { usuarioId: { not: id } } });
      if (otra) {
        throw new ErrorDeNegocio(
          'DOBLE_ROL_YA_ASIGNADO',
          'Otra persona ya tiene los dos roles: solo puede haber una a la vez',
        );
      }
      if (!actual) {
        await tx.dobleRolJefatura.create({ data: { usuarioId: id, creadoPor: actor.usuarioId } });
        // Los permisos cambian: la sesión abierta debe volver a leerlos.
        await tx.sesion.deleteMany({ where: { usuarioId: id } });
        await this.bitacora.registrar(
          {
            accion: 'usuario.doble_rol_asignado',
            entidad: 'usuarios',
            entidadId: id,
            despues: { rolAdicional: 'auditor' },
            actor,
          },
          tx,
        );
      }
      return;
    }

    // Quitar el rol adicional: lo pidió quien administra o la persona dejó la Jefatura.
    if (actual && (cambios.auditorAdicional === false || !esJefatura)) {
      await tx.dobleRolJefatura.delete({ where: { usuarioId: id } });
      await tx.sesion.deleteMany({ where: { usuarioId: id } });
      await this.bitacora.registrar(
        {
          accion: 'usuario.doble_rol_quitado',
          entidad: 'usuarios',
          entidadId: id,
          antes: { rolAdicional: 'auditor' },
          actor,
        },
        tx,
      );
    }
  }

  // ───── Activación y sesiones ─────

  /** Lo que la persona tiene a su cargo hoy: lo que hay que resolver antes de darla de baja. */
  async responsabilidades(id: string): Promise<RespuestaResponsabilidades> {
    await this.cargar(id);
    return this.cargos.responsabilidadesDe(id);
  }

  /**
   * Antes de dar de baja a una persona se resuelve lo que tiene a su cargo (ADR-070): cada área de la que es titular
   * pasa a su reemplazo (con el traspaso y el aviso de siempre) o, si no tiene hallazgos abiertos, queda sin titular;
   * un área con hallazgos abiertos exige reemplazo. Sus suplencias vigentes o próximas se terminan. Todo ocurre en la
   * misma transacción que la baja: si algo falla, no queda nada a medias.
   */
  /**
   * Una persona con áreas o suplencias a su cargo no se da de baja ni se elimina: antes se cambia cada responsable
   * desde Áreas, y se termina cada suplencia (ADR-097). Así ningún hallazgo queda sin dueño por una baja.
   */
  private async exigirSinResponsabilidades(
    tx: ClienteBaseDatos,
    usuario: UsuarioConRol,
  ): Promise<void> {
    const { areas, suplencias } = await this.cargos.responsabilidadesDe(usuario.id, tx);
    if (areas.length > 0 || suplencias > 0) {
      throw new ErrorDeNegocio(
        'TIENE_RESPONSABILIDADES',
        'Tiene áreas o suplencias a su cargo: cambie el responsable en Áreas antes de desactivar la cuenta',
        { areas: areas.map((area) => area.area), suplencias },
      );
    }
  }

  async deshabilitar(id: string, baja: EntradaBajaUsuario, actor: Actor): Promise<void> {
    const { motivo } = baja;
    await this.prisma.$transaction(async (tx) => {
      const usuario = await this.cargar(id, tx);
      if (!usuario.activo) return;
      await this.protegerAcceso(actor, usuario, tx);
      await this.exigirSinResponsabilidades(tx, usuario);
      await tx.usuario.update({
        where: { id },
        data: { activo: false, actualizadoPor: actor.usuarioId, version: { increment: 1 } },
      });
      await tx.sesion.deleteMany({ where: { usuarioId: id } });
      await this.bitacora.registrar(
        {
          accion: 'usuario.deshabilitado',
          entidad: 'usuarios',
          entidadId: id,
          antes: { activo: true },
          despues: { activo: false, motivo },
          actor,
        },
        tx,
      );
    });
  }

  async habilitar(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const usuario = await this.cargar(id, tx);
      if (usuario.activo) return;
      this.exigirAreaDePertenencia(usuario);
      await tx.usuario.update({
        where: { id },
        data: {
          activo: true,
          intentosFallidos: 0,
          bloqueadoHasta: null,
          actualizadoPor: actor.usuarioId,
          version: { increment: 1 },
        },
      });
      await this.bitacora.registrar(
        {
          accion: 'usuario.habilitado',
          entidad: 'usuarios',
          entidadId: id,
          antes: { activo: false },
          despues: { activo: true },
          actor,
        },
        tx,
      );
    });
  }

  async cerrarSesiones(id: string, actor: Actor): Promise<number> {
    await this.cargar(id);
    const cerradas = await this.sesiones.revocarTodasDe(id);
    await this.bitacora.registrar({
      accion: 'usuario.sesiones_cerradas',
      entidad: 'usuarios',
      entidadId: id,
      despues: { sesiones: cerradas },
      actor,
    });
    return cerradas;
  }

  /** Quien perdió su teléfono y sus códigos de recuperación vuelve a registrar el doble factor al ingresar. */
  async restablecerDobleFactor(id: string, actor: Actor): Promise<void> {
    await this.cargar(id);
    await this.dobleFactor.restablecer(id);
    await this.sesiones.revocarTodasDe(id);
    await this.bitacora.registrar({
      accion: 'usuario.doble_factor_restablecido',
      entidad: 'usuarios',
      entidadId: id,
      actor,
    });
  }

  // ───── Contraseña ─────

  /** Envía un enlace para definir la contraseña (cuenta nueva o restablecimiento hecho por el Administrador). */
  async enviarEnlaceDeContrasena(id: string, actor: Actor): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    const organizacion = await this.prisma.organizacion.findUniqueOrThrow({
      where: { id: 1 },
      select: { nombre: true },
    });
    await this.prisma.$transaction(async (tx) => {
      const usuario = await this.cargar(id, tx);
      if (usuario.origenAutenticacion !== 'local') {
        throw new ErrorDeNegocio(
          'CUENTA_NO_LOCAL',
          'La contraseña de esta cuenta no se gestiona aquí',
        );
      }
      await this.emitirEnlaceDeContrasena(
        tx,
        usuario,
        token,
        organizacion.nombre,
        usuario.hashContrasena === null ? 'invitacion' : 'restablecimiento',
      );
      await this.bitacora.registrar(
        { accion: 'usuario.enlace_contrasena_enviado', entidad: 'usuarios', entidadId: id, actor },
        tx,
      );
    });
  }

  private async emitirEnlaceDeContrasena(
    tx: ClienteBaseDatos,
    usuario: { id: string; nombreCompleto: string; nombreUsuario: string; correo: string | null },
    token: string,
    organizacion: string,
    motivo: 'invitacion' | 'restablecimiento',
  ): Promise<void> {
    if (usuario.correo === null) {
      throw new ErrorDeNegocio(
        'CUENTA_NO_LOCAL',
        'La cuenta no tiene un correo al que enviar el enlace',
      );
    }
    const ahora = this.reloj.ahora();
    // Un enlace nuevo anula los anteriores que no se usaron.
    await tx.tokenRecuperacionContrasena.updateMany({
      where: { usuarioId: usuario.id, usadoEn: null },
      data: { usadoEn: ahora },
    });
    await tx.tokenRecuperacionContrasena.create({
      data: {
        usuarioId: usuario.id,
        hashToken: hashDeToken(token),
        expiraEn: new Date(
          ahora.getTime() + HORAS_DE_VIGENCIA_DEL_ENLACE_DE_CONTRASENA * 3_600_000,
        ),
      },
    });
    const titulo =
      motivo === 'invitacion'
        ? `Su cuenta de SIGAUD en ${organizacion}`
        : 'Restablezca su contraseña de SIGAUD';
    await this.bandeja.encolar(
      {
        destinatarios: [usuario.correo],
        asunto: titulo,
        html: armarCorreoHtml({
          organizacion,
          titulo,
          parrafos: [
            `Hola ${usuario.nombreCompleto}:`,
            motivo === 'invitacion'
              ? `Se creó su cuenta de SIGAUD con el usuario «${usuario.nombreUsuario}». Defina su contraseña con el botón de abajo.`
              : 'El Administrador pidió que defina una contraseña nueva para su cuenta de SIGAUD.',
            `El enlace sirve ${String(HORAS_DE_VIGENCIA_DEL_ENLACE_DE_CONTRASENA)} horas y una sola vez.`,
          ],
          enlace: {
            texto: 'Definir mi contraseña',
            url: `${this.configuracion.urlPublica}/restablecer-contrasena?token=${token}`,
          },
        }),
      },
      tx,
    );
  }

  // ───── Baja ─────

  /** Solo se elimina una cuenta que nunca ingresó ni dejó registros: las demás se desactivan (RF-100). */
  async eliminar(id: string, baja: EntradaBajaUsuario, actor: Actor): Promise<void> {
    const { motivo } = baja;
    try {
      await this.prisma.$transaction(async (tx) => {
        const usuario = await this.cargar(id, tx);
        exigirCuentaLocal(usuario);
        await this.protegerAcceso(actor, usuario, tx);
        const huellas = await tx.bitacora.count({ where: { actorId: id } });
        // Un hallazgo o una actividad a su nombre son historia de la auditoría: no se borra a la persona.
        const hallazgos = await tx.hallazgo.count({ where: { levantadoPor: id } });
        const actividades = await tx.integranteEquipoAuditoria.count({
          where: { usuarioId: id },
        });
        if (usuario.ultimoIngresoEn !== null || huellas > 0 || hallazgos + actividades > 0) {
          throw new ErrorDeNegocio(
            'USUARIO_CON_HISTORIAL',
            'La persona ya ingresó o dejó registros: desactívela en lugar de eliminarla',
          );
        }
        await this.exigirSinResponsabilidades(tx, usuario);
        // Los titulares y suplencias pasados se conservan con su nombre, pero ya no apuntan a una cuenta que no existe.
        await tx.titularCargo.updateMany({ where: { usuarioId: id }, data: { usuarioId: null } });
        await tx.suplencia.updateMany({ where: { usuarioId: id }, data: { usuarioId: null } });
        await tx.tokenRecuperacionContrasena.deleteMany({ where: { usuarioId: id } });
        await tx.secretoDobleFactor.deleteMany({ where: { usuarioId: id } });
        await tx.sesion.deleteMany({ where: { usuarioId: id } });
        await tx.rolUsuario.deleteMany({ where: { usuarioId: id } });
        await tx.usuario.delete({ where: { id } });
        await this.bitacora.registrar(
          {
            accion: 'usuario.eliminado',
            entidad: 'usuarios',
            entidadId: id,
            antes: { nombreUsuario: usuario.nombreUsuario, rol: usuario.rolUsuario?.rol.clave },
            despues: { motivo },
            actor,
          },
          tx,
        );
      });
    } catch (error) {
      // Una referencia de otra tabla (integrante del equipo, notificaciones…) también es historial.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ErrorDeNegocio(
          'USUARIO_CON_HISTORIAL',
          'La persona ya ingresó o dejó registros: desactívela en lugar de eliminarla',
        );
      }
      throw error;
    }
  }
}

/** Los datos que trae el directorio, en su forma de presentación: cargo, departamento, teléfono y oficina (ADR-098). */
function atributosDeCuenta(usuario: UsuarioConRol): Record<string, string | null> | null {
  const valor = usuario.atributosDirectorio;
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) return null;
  return valor as Record<string, string | null>;
}

/**
 * Los datos de una cuenta local (cargo, teléfono, oficina) con los cambios aplicados. `undefined` si no hay nada que
 * cambiar. Las cuentas del directorio no llegan aquí: se sincronizan.
 */
function atributosLocales(
  actuales: Prisma.JsonValue,
  cambios: Pick<EntradaActualizarUsuario, 'cargo' | 'telefono' | 'oficina'>,
): Prisma.InputJsonObject | undefined {
  if (
    cambios.cargo === undefined &&
    cambios.telefono === undefined &&
    cambios.oficina === undefined
  ) {
    return undefined;
  }
  const base: Prisma.InputJsonObject =
    actuales !== null && typeof actuales === 'object' && !Array.isArray(actuales) ? actuales : {};
  return {
    ...base,
    ...(cambios.cargo !== undefined && { cargo: cambios.cargo }),
    ...(cambios.telefono !== undefined && { telefono: cambios.telefono }),
    ...(cambios.oficina !== undefined && { oficina: cambios.oficina }),
  };
}
