import { Injectable } from '@nestjs/common';
import {
  PERMISOS_POR_ROL,
  type ClaveRolBase,
  type EntradaIngreso,
  type RespuestaSesion,
} from '@sigaud/shared';
import type { ConfiguracionAutenticacion } from '@sigaud/shared';
import type { Actor, SesionSolicitud } from '../../comun/actor.js';
import { ErrorAplicacion } from '../../comun/errores.js';
import { LimitadorPeticiones } from '../../comun/limitador-peticiones.js';
import { Reloj } from '../../comun/reloj.js';
import {
  SIN_INTENTOS_FALLIDOS,
  estaBloqueada,
  registrarIntentoFallido,
  type EstadoIntentos,
} from '../../dominio/bloqueo-cuenta.js';
import { exigeDobleFactor } from '../../dominio/doble-factor.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';
import { ContrasenasServicio } from './contrasenas.servicio.js';
import { DobleFactorServicio, type InscripcionDobleFactor } from './doble-factor.servicio.js';
import type { IdentidadEntra } from './entra.servicio.js';
import { LdapServicio } from './ldap.servicio.js';
import { SesionesServicio, type SesionCreada } from './sesiones.servicio.js';

/** Datos de la conexión que se registran en la bitácora y en la sesión. */
export interface ContextoConexion {
  readonly ip?: string;
  readonly agenteUsuario?: string;
}

export interface ResultadoIngreso {
  readonly sesion: SesionCreada;
  /** Falta confirmar el código del doble factor para completar el ingreso. */
  readonly requiereDobleFactor: boolean;
  /** Además, la persona todavía no activó su aplicación autenticadora y debe hacerlo ahora. */
  readonly requiereInscripcion: boolean;
}

export interface ResultadoDobleFactor {
  /** Sesión nueva, porque completar el doble factor cambia los privilegios (08 §2). */
  readonly sesion: SesionCreada;
  readonly codigosRestantes?: number;
}

/** Ingreso, doble factor y cierre de sesión de las cuentas locales (RF-01, RF-04). */
@Injectable()
export class AutenticacionServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly sesiones: SesionesServicio,
    private readonly contrasenas: ContrasenasServicio,
    private readonly dobleFactor: DobleFactorServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly configuracion: ConfiguracionAutenticacionServicio,
    private readonly limitador: LimitadorPeticiones,
    private readonly reloj: Reloj,
    private readonly ldap: LdapServicio,
  ) {}

  /**
   * Ingreso con usuario y contraseña, contra SIGAUD (cuentas locales) o contra el directorio activo (cuentas LDAP).
   * Responde lo mismo ante un usuario inexistente y una contraseña errónea, y cinco fallos seguidos bloquean la
   * cuenta 15 minutos (08 §1).
   */
  async ingresar(entrada: EntradaIngreso, conexion: ContextoConexion): Promise<ResultadoIngreso> {
    this.limitarIngresos(entrada.nombreUsuario, conexion.ip);
    const politica = await this.configuracion.obtener();
    const ahora = this.reloj.ahora();

    const usuario = await this.prisma.usuario.findFirst({
      where: { nombreUsuario: { equals: entrada.nombreUsuario, mode: 'insensitive' } },
      include: { rolUsuario: { include: { rol: true } } },
    });
    const origen =
      usuario?.activo === true
        ? usuario.origenAutenticacion === 'local' && politica.cuentasLocales
          ? 'local'
          : usuario.origenAutenticacion === 'ldap' && politica.ldap.habilitado
            ? 'ldap'
            : undefined
        : undefined;

    if (!usuario || origen === undefined) {
      await this.contrasenas.verificar(null, entrada.contrasena);
      await this.registrarFallo(
        entrada.nombreUsuario,
        usuario?.id,
        'usuario_o_cuenta_no_valida',
        conexion,
      );
      throw new ErrorAplicacion('CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos');
    }

    const estado = estadoDeIntentos(usuario);
    if (estaBloqueada(estado, ahora)) {
      throw this.errorCuentaBloqueada(estado.bloqueadoHasta);
    }

    if (origen === 'ldap') {
      // Se busca a la persona con el nombre guardado, no con lo que escribió, para no depender de mayúsculas.
      const identidad = await this.ldap.autenticar(usuario.nombreUsuario, entrada.contrasena);
      if (!identidad) {
        await this.sumarIntentoFallido(
          usuario.id,
          estado,
          'credenciales_ldap_incorrectas',
          entrada.nombreUsuario,
          conexion,
        );
        throw new ErrorAplicacion('CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos');
      }
      if (usuario.idExterno === null) {
        await this.prisma.usuario.update({
          where: { id: usuario.id },
          data: { idExterno: identidad.dn },
        });
      }
    } else {
      const correcta = await this.contrasenas.verificar(usuario.hashContrasena, entrada.contrasena);
      if (!correcta) {
        await this.sumarIntentoFallido(
          usuario.id,
          estado,
          'contrasena_incorrecta',
          entrada.nombreUsuario,
          conexion,
        );
        throw new ErrorAplicacion('CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos');
      }
    }
    return this.completarIngreso(usuario, origen, conexion, politica);
  }

  /**
   * Ingreso con Microsoft Entra ID (RF-03). La cuenta debe existir en SIGAUD, creada por el Administrador con su rol:
   * Entra solo dice quién es la persona (su identificador `oid` y su correo), nunca qué puede hacer.
   */
  async ingresarConEntra(
    identidad: IdentidadEntra,
    conexion: ContextoConexion,
  ): Promise<ResultadoIngreso> {
    const politica = await this.configuracion.obtener();
    const correos = [identidad.correo, identidad.usuarioPrincipal].filter(
      (correo): correo is string => correo !== null && correo !== '',
    );
    const usuario = politica.entra.habilitado
      ? await this.prisma.usuario.findFirst({
          where: {
            activo: true,
            origenAutenticacion: 'entra',
            OR: [
              { idExterno: identidad.oid },
              {
                idExterno: null,
                OR: correos.map((correo) => ({
                  correo: { equals: correo, mode: 'insensitive' as const },
                })),
              },
            ],
          },
          include: { rolUsuario: { include: { rol: true } } },
        })
      : null;
    if (!usuario) {
      await this.registrarFallo(
        identidad.usuarioPrincipal ?? identidad.oid,
        undefined,
        'cuenta_entra_no_registrada',
        conexion,
      );
      throw new ErrorAplicacion('CREDENCIALES_INVALIDAS', 'La cuenta no está registrada en SIGAUD');
    }
    const estado = estadoDeIntentos(usuario);
    if (estaBloqueada(estado, this.reloj.ahora()))
      throw this.errorCuentaBloqueada(estado.bloqueadoHasta);
    if (usuario.idExterno === null) {
      await this.prisma.usuario.update({
        where: { id: usuario.id },
        data: { idExterno: identidad.oid },
      });
    }
    return this.completarIngreso(usuario, 'entra', conexion, politica);
  }

  /** Lo que sigue a una identidad ya comprobada, venga de donde venga: rol, doble factor, sesión y bitácora. */
  private async completarIngreso(
    usuario: {
      id: string;
      nombreCompleto: string;
      requiereDobleFactor: boolean;
      rolUsuario: { rol: { clave: string; claveRolBase: string | null } } | null;
    },
    via: 'local' | 'ldap' | 'entra',
    conexion: ContextoConexion,
    politica: ConfiguracionAutenticacion,
  ): Promise<ResultadoIngreso> {
    const ahora = this.reloj.ahora();
    const rol = usuario.rolUsuario?.rol;
    if (!rol) {
      throw new ErrorAplicacion('CREDENCIALES_INVALIDAS', 'La cuenta no tiene un rol asignado');
    }
    const rolBase = (rol.claveRolBase ?? rol.clave) as ClaveRolBase;
    const inscrito = await this.dobleFactor.estaInscrito(usuario.id);
    const requiereDobleFactor = exigeDobleFactor({
      politica: politica.politicaDobleFactor,
      rolBase,
      cuentaMarcada: usuario.requiereDobleFactor,
      inscrito,
    });

    // Una contraseña correcta limpia el conteo, pero con doble factor pendiente se limpia al terminar.
    if (!requiereDobleFactor) await this.limpiarIntentos(usuario.id, ahora);
    const sesion = await this.sesiones.crear({
      usuarioId: usuario.id,
      requiereDobleFactor,
      ...(conexion.ip !== undefined ? { ip: conexion.ip } : {}),
      ...(conexion.agenteUsuario !== undefined ? { agenteUsuario: conexion.agenteUsuario } : {}),
    });
    await this.bitacora.registrar({
      accion: requiereDobleFactor
        ? 'autenticacion.contrasena_correcta'
        : 'autenticacion.ingreso_correcto',
      entidad: 'usuarios',
      entidadId: usuario.id,
      ...(via === 'local' ? {} : { despues: { via } }),
      actor: actorDe(usuario.id, usuario.nombreCompleto, rol.clave, rolBase, conexion.ip),
    });
    return { sesion, requiereDobleFactor, requiereInscripcion: requiereDobleFactor && !inscrito };
  }

  /** Comprueba el código del doble factor de una sesión parcial (o activa) y completa el ingreso. */
  async verificarDobleFactor(
    sesion: SesionSolicitud,
    codigo: string,
    conexion: ContextoConexion,
  ): Promise<ResultadoDobleFactor> {
    this.limitarIngresos(sesion.usuario.nombreUsuario, conexion.ip);
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: sesion.usuario.id },
    });
    const estado = estadoDeIntentos(usuario);
    if (estaBloqueada(estado, this.reloj.ahora()))
      throw this.errorCuentaBloqueada(estado.bloqueadoHasta);

    const resultado = await this.dobleFactor.verificar(sesion.usuario.id, codigo);
    if (!resultado.valido) {
      await this.sumarIntentoFallido(
        usuario.id,
        estado,
        'codigo_doble_factor_incorrecto',
        usuario.nombreUsuario,
        conexion,
      );
      throw new ErrorAplicacion('CODIGO_DOBLE_FACTOR_INVALIDO', 'El código no es válido');
    }

    await this.limpiarIntentos(usuario.id, this.reloj.ahora());
    const nueva = await this.sesiones.rotar(sesion.id, true);
    await this.bitacora.registrar({
      accion: 'autenticacion.ingreso_correcto',
      entidad: 'usuarios',
      entidadId: usuario.id,
      despues: { doble_factor: resultado.tipo },
      actor: actorDeSesion(sesion, conexion.ip),
    });
    return {
      sesion: nueva,
      ...(resultado.codigosRestantes !== undefined
        ? { codigosRestantes: resultado.codigosRestantes }
        : {}),
    };
  }

  /** Empieza la activación del doble factor: devuelve el secreto y la URI para el código QR. */
  async inscribirDobleFactor(sesion: SesionSolicitud): Promise<InscripcionDobleFactor> {
    return this.dobleFactor.inscribir(sesion.usuario.id, sesion.usuario.nombreUsuario);
  }

  /**
   * Termina la activación con el primer código. Devuelve los códigos de recuperación (una sola
   * vez) y la sesión nueva, ya completa.
   */
  async confirmarDobleFactor(
    sesion: SesionSolicitud,
    codigo: string,
    conexion: ContextoConexion,
  ): Promise<{ codigosRecuperacion: string[]; sesion: SesionCreada }> {
    const codigos = await this.dobleFactor.confirmar(sesion.usuario.id, codigo);
    if (!codigos)
      throw new ErrorAplicacion('CODIGO_DOBLE_FACTOR_INVALIDO', 'El código no es válido');

    const nueva = await this.sesiones.rotar(sesion.id, true);
    await this.bitacora.registrar({
      accion: 'autenticacion.doble_factor_activado',
      entidad: 'usuarios',
      entidadId: sesion.usuario.id,
      actor: actorDeSesion(sesion, conexion.ip),
    });
    return { codigosRecuperacion: codigos, sesion: nueva };
  }

  async salir(sesion: SesionSolicitud, conexion: ContextoConexion): Promise<void> {
    await this.sesiones.revocar(sesion.id);
    await this.bitacora.registrar({
      accion: 'autenticacion.salida',
      entidad: 'usuarios',
      entidadId: sesion.usuario.id,
      actor: actorDeSesion(sesion, conexion.ip),
    });
  }

  /**
   * Confirma de nuevo la identidad para una acción sensible (08 §3), con la contraseña o con un
   * código del doble factor. Los fallos cuentan para el bloqueo igual que en el ingreso.
   */
  async reautenticar(
    sesion: SesionSolicitud,
    entrada: { contrasena: string } | { codigo: string },
    conexion: ContextoConexion,
  ): Promise<void> {
    this.limitarIngresos(sesion.usuario.nombreUsuario, conexion.ip);
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: sesion.usuario.id },
    });
    const estado = estadoDeIntentos(usuario);
    if (estaBloqueada(estado, this.reloj.ahora()))
      throw this.errorCuentaBloqueada(estado.bloqueadoHasta);

    const correcta =
      'contrasena' in entrada
        ? usuario.origenAutenticacion === 'ldap'
          ? (await this.ldap.autenticar(usuario.nombreUsuario, entrada.contrasena)) !== null
          : await this.contrasenas.verificar(usuario.hashContrasena, entrada.contrasena)
        : (await this.dobleFactor.verificar(usuario.id, entrada.codigo)).valido;
    if (!correcta) {
      await this.sumarIntentoFallido(
        usuario.id,
        estado,
        'reautenticacion_fallida',
        usuario.nombreUsuario,
        conexion,
      );
      throw new ErrorAplicacion('CREDENCIALES_INVALIDAS', 'La confirmación no es válida');
    }
    await this.sesiones.marcarReautenticada(sesion.id);
  }

  /** Lo que necesita la interfaz tras iniciar sesión (05 §4.2, `GET /autenticacion/sesion`). */
  async obtenerSesion(sesion: SesionSolicitud): Promise<RespuestaSesion> {
    const [organizacion, politica, inscrito] = await Promise.all([
      this.prisma.organizacion.findUnique({ where: { id: 1 } }),
      this.configuracion.obtener(),
      this.dobleFactor.estaInscrito(sesion.usuario.id),
    ]);
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: sesion.usuario.id },
    });
    return {
      usuario: { ...sesion.usuario },
      rol: sesion.claveRol,
      nombreRol: sesion.nombreRol,
      permisos: [...PERMISOS_POR_ROL[sesion.rolBase]].sort(),
      tokenCsrf: sesion.tokenCsrf,
      organizacion: {
        nombre: organizacion?.nombre ?? 'SIGAUD',
        nombreCorto: organizacion?.nombreCorto ?? null,
        siglaEnteControl: organizacion?.siglaEnteControl ?? '',
      },
      dobleFactor: {
        activo: inscrito,
        requerido: exigeDobleFactor({
          politica: politica.politicaDobleFactor,
          rolBase: sesion.rolBase,
          cuentaMarcada: usuario.requiereDobleFactor,
          inscrito,
        }),
      },
    };
  }

  /** Lo que ve la pantalla de ingreso: qué métodos de autenticación hay habilitados. */
  async proveedores(): Promise<{ local: boolean; ldap: boolean; entra: boolean }> {
    const politica = await this.configuracion.obtener();
    return {
      local: politica.cuentasLocales,
      ldap: politica.ldap.habilitado,
      entra: politica.entra.habilitado,
    };
  }

  // ───────────── detalles internos ─────────────

  private limitarIngresos(nombreUsuario: string, ip: string | undefined): void {
    const claves = [
      `ingreso:ip:${ip ?? 'desconocida'}`,
      `ingreso:usuario:${nombreUsuario.toLowerCase()}`,
    ];
    for (const clave of claves) {
      const resultado = this.limitador.consumir(clave, 10, 60);
      if (!resultado.permitido) {
        throw new ErrorAplicacion('LIMITE_EXCEDIDO', 'Demasiados intentos de ingreso', {
          reintentarEnSegundos: resultado.reintentarEnSegundos,
        });
      }
    }
  }

  private errorCuentaBloqueada(bloqueadoHasta: Date | null): ErrorAplicacion {
    return new ErrorAplicacion('CUENTA_BLOQUEADA', 'La cuenta está bloqueada temporalmente', {
      bloqueadoHasta: bloqueadoHasta?.toISOString() ?? null,
    });
  }

  /** Suma un fallo a la cuenta y, si es el quinto, la bloquea y lo registra. Lanza el error que corresponda. */
  private async sumarIntentoFallido(
    usuarioId: string,
    estado: EstadoIntentos,
    motivo: string,
    nombreUsuario: string,
    conexion: ContextoConexion,
  ): Promise<void> {
    const resultado = registrarIntentoFallido(estado, this.reloj.ahora());
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        intentosFallidos: resultado.estado.intentosFallidos,
        ultimoIntentoFallidoEn: resultado.estado.ultimoIntentoFallidoEn,
        bloqueadoHasta: resultado.estado.bloqueadoHasta,
      },
    });
    await this.registrarFallo(nombreUsuario, usuarioId, motivo, conexion);
    if (resultado.reciénBloqueada) {
      await this.bitacora.registrar({
        accion: 'autenticacion.cuenta_bloqueada',
        entidad: 'usuarios',
        entidadId: usuarioId,
        despues: { bloqueadoHasta: resultado.estado.bloqueadoHasta?.toISOString() ?? null },
      });
      throw this.errorCuentaBloqueada(resultado.estado.bloqueadoHasta);
    }
  }

  private async limpiarIntentos(usuarioId: string, ahora: Date): Promise<void> {
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: { ...SIN_INTENTOS_FALLIDOS, ultimoIngresoEn: ahora },
    });
  }

  private async registrarFallo(
    nombreUsuario: string,
    usuarioId: string | undefined,
    motivo: string,
    conexion: ContextoConexion,
  ): Promise<void> {
    await this.bitacora.registrar({
      accion: 'autenticacion.ingreso_fallido',
      entidad: 'usuarios',
      ...(usuarioId !== undefined ? { entidadId: usuarioId } : {}),
      despues: { nombreUsuario, motivo, ip: conexion.ip ?? null },
    });
  }
}

function estadoDeIntentos(usuario: {
  intentosFallidos: number;
  ultimoIntentoFallidoEn: Date | null;
  bloqueadoHasta: Date | null;
}): EstadoIntentos {
  return {
    intentosFallidos: usuario.intentosFallidos,
    ultimoIntentoFallidoEn: usuario.ultimoIntentoFallidoEn,
    bloqueadoHasta: usuario.bloqueadoHasta,
  };
}

function actorDe(
  usuarioId: string,
  nombreCompleto: string,
  claveRol: string,
  rolBase: ClaveRolBase,
  ip: string | undefined,
): Actor {
  return { usuarioId, nombreCompleto, claveRol, rolBase, ...(ip !== undefined ? { ip } : {}) };
}

function actorDeSesion(sesion: SesionSolicitud, ip: string | undefined): Actor {
  return actorDe(
    sesion.usuario.id,
    sesion.usuario.nombreCompleto,
    sesion.claveRol,
    sesion.rolBase,
    ip,
  );
}
