import { statfs } from 'node:fs/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  esquemaConfiguracionAutenticacion,
  type EntradaGuardarAutenticacion,
  type EntradaProbarEntra,
  type EntradaProbarLdap,
  type RespuestaAutenticacion,
  type EntradaAlmacenamientoAdministracion,
  type EntradaProbarSmtp,
  type EntradaSmtpAdministracion,
  type RespuestaAlmacenamiento,
  type RespuestaSistema,
  type RespuestaSmtp,
  type ResultadoPruebaAdministracion,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { CifradoServicio } from '../../comun/cifrado.js';
import { ErrorDeNegocio, ErrorDeValidacion } from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import { VERSION_APLICACION } from '../../version.js';
import { AlmacenamientoServicio } from '../archivos/almacenamiento.servicio.js';
import { ConfiguracionAutenticacionServicio } from '../autenticacion/configuracion-autenticacion.servicio.js';
import { EntraServicio } from '../autenticacion/entra.servicio.js';
import { LdapServicio } from '../autenticacion/ldap.servicio.js';
import { SecretosAutenticacionServicio } from '../autenticacion/secretos-autenticacion.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import {
  CONTEXTO_CIFRADO_SMTP,
  probarAlmacenamiento,
  probarSmtp,
} from '../instalador/opcional-instalacion.js';
import { ConfiguracionCorreoServicio } from '../notificaciones/configuracion-correo.servicio.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';

/** Una ruta de red o de disco completa: `\\NAS\carpeta`, `C:\datos` o `/mnt/auditoria`. */
const RUTA_ABSOLUTA = /^(\\\\[^\\]+\\|[a-z]:[\\/]|\/)/i;

/**
 * Configuración técnica que guarda el Administrador (RF-102 a RF-104): correo saliente, almacenamiento de archivos y
 * política de autenticación. Cada cambio queda en la bitácora sin secretos, y cada «probar» se hace antes de guardar.
 */
@Injectable()
export class ConfiguracionSistemaAdminServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly cifrado: CifradoServicio,
    private readonly correo: ConfiguracionCorreoServicio,
    private readonly almacenamiento: AlmacenamientoServicio,
    private readonly autenticacion: ConfiguracionAutenticacionServicio,
    private readonly secretos: SecretosAutenticacionServicio,
    private readonly ldap: LdapServicio,
    private readonly entra: EntraServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  // ───── Correo saliente ─────

  obtenerSmtp(): Promise<RespuestaSmtp> {
    return this.correo.resumen();
  }

  async guardarSmtp(entrada: EntradaSmtpAdministracion, actor: Actor): Promise<void> {
    const antes = await this.correo.resumen();
    const usuario =
      entrada.usuario === null ? undefined : (entrada.usuario ?? antes.usuario ?? undefined);
    const contrasena =
      entrada.usuario === null
        ? undefined
        : (entrada.contrasena ?? (await this.correo.contrasenaGuardada()));
    const valor: Prisma.InputJsonObject = {
      servidor: entrada.servidor,
      puerto: entrada.puerto,
      tls: entrada.tls,
      remitente: entrada.remitente,
      ...(usuario !== undefined && usuario !== '' ? { usuario } : {}),
      ...(contrasena !== undefined && usuario !== undefined && usuario !== ''
        ? {
            contrasenaCifrada: this.cifrado
              .cifrar(Buffer.from(contrasena, 'utf-8'), CONTEXTO_CIFRADO_SMTP)
              .toString('base64'),
          }
        : {}),
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.configuracionSistema.upsert({
        where: { clave: 'smtp' },
        create: { clave: 'smtp', valor, cifrado: true, actualizadoPor: actor.usuarioId },
        update: { valor, cifrado: true, actualizadoPor: actor.usuarioId },
      });
      await this.bitacora.registrar(
        {
          accion: 'configuracion.smtp_actualizada',
          entidad: 'configuracion_sistema',
          entidadId: 'smtp',
          antes: {
            servidor: antes.servidor,
            puerto: antes.puerto,
            tls: antes.tls,
            usuario: antes.usuario,
            remitente: antes.remitente,
          },
          despues: {
            servidor: entrada.servidor,
            puerto: entrada.puerto,
            tls: entrada.tls,
            usuario: usuario ?? null,
            remitente: entrada.remitente,
            contrasenaCambiada: entrada.contrasena !== undefined,
          },
          actor,
        },
        tx,
      );
    });
    this.correo.invalidar();
  }

  /** Verifica la conexión y, si se indica una dirección, envía un correo de prueba. No guarda nada. */
  async probarSmtp(entrada: EntradaProbarSmtp): Promise<ResultadoPruebaAdministracion> {
    const usuario = entrada.usuario === null ? undefined : (entrada.usuario ?? undefined);
    const guardada = await this.correo.resumen();
    const contrasena =
      entrada.contrasena ??
      (usuario !== undefined && usuario === guardada.usuario
        ? await this.correo.contrasenaGuardada()
        : undefined);
    return probarSmtp({
      servidor: entrada.servidor,
      puerto: entrada.puerto,
      tls: entrada.tls,
      remitente: entrada.remitente,
      ...(usuario !== undefined && usuario !== '' ? { usuario } : {}),
      ...(contrasena !== undefined ? { contrasena } : {}),
      ...(entrada.correoPrueba !== undefined ? { correoPrueba: entrada.correoPrueba } : {}),
    });
  }

  // ───── Almacenamiento ─────

  async obtenerAlmacenamiento(): Promise<RespuestaAlmacenamiento> {
    const configuracion = await this.almacenamiento.configuracionOpcional();
    if (!configuracion) {
      return {
        configurado: false,
        raiz: '',
        tamanoMaximoMb: 50,
        extensiones: [],
        dominiosSharePoint: ['sharepoint.com'],
      };
    }
    return {
      configurado: true,
      raiz: configuracion.raiz,
      tamanoMaximoMb: Math.round(configuracion.tamanoMaximoBytes / 1024 / 1024),
      extensiones: [...configuracion.extensiones],
      dominiosSharePoint: [...configuracion.dominiosSharePoint],
    };
  }

  async guardarAlmacenamiento(
    entrada: EntradaAlmacenamientoAdministracion,
    actor: Actor,
  ): Promise<void> {
    this.validarRaiz(entrada.raiz);
    const antes = await this.obtenerAlmacenamiento();
    const valor: Prisma.InputJsonObject = {
      raiz: entrada.raiz,
      ...(entrada.tamanoMaximoMb !== undefined ? { tamanoMaximoMb: entrada.tamanoMaximoMb } : {}),
      ...(entrada.extensiones !== undefined ? { extensiones: entrada.extensiones } : {}),
      ...(entrada.dominiosSharePoint !== undefined
        ? { dominiosSharePoint: entrada.dominiosSharePoint }
        : {}),
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.configuracionSistema.upsert({
        where: { clave: 'almacenamiento' },
        create: { clave: 'almacenamiento', valor, actualizadoPor: actor.usuarioId },
        update: { valor, actualizadoPor: actor.usuarioId },
      });
      await this.bitacora.registrar(
        {
          accion: 'configuracion.almacenamiento_actualizado',
          entidad: 'configuracion_sistema',
          entidadId: 'almacenamiento',
          antes: antes.configurado ? antes : null,
          despues: entrada,
          actor,
        },
        tx,
      );
    });
  }

  probarAlmacenamiento(raiz: string): ResultadoPruebaAdministracion {
    if (!RUTA_ABSOLUTA.test(raiz)) {
      return {
        ok: false,
        mensaje: 'Indique una ruta completa, por ejemplo \\\\NAS01\\Auditoria o /mnt/auditoria',
      };
    }
    return probarAlmacenamiento(raiz);
  }

  private validarRaiz(raiz: string): void {
    if (!RUTA_ABSOLUTA.test(raiz)) {
      throw new ErrorDeNegocio(
        'ALMACENAMIENTO_NO_DISPONIBLE',
        'Indique una ruta completa de la carpeta de archivos',
      );
    }
  }

  // ───── Autenticación ─────

  async obtenerAutenticacion(): Promise<RespuestaAutenticacion> {
    return { ...(await this.autenticacion.obtener()), ...(await this.secretos.resumen()) };
  }

  /**
   * Guarda la política de ingreso. Habilitar el directorio o Entra exige tenerlos configurados por completo, y los
   * secretos (contraseña de la cuenta de servicio, secreto del cliente) se guardan cifrados y aparte, sin volver a
   * mostrarse nunca. Un secreto que no llega se conserva; uno vacío se borra.
   */
  async guardarAutenticacion(entrada: EntradaGuardarAutenticacion, actor: Actor): Promise<void> {
    const { ldapContrasenaServicio, entraSecretoCliente, ...config } = entrada;
    const nueva = esquemaConfiguracionAutenticacion.parse(config);
    if (!nueva.cuentasLocales && !nueva.ldap.habilitado && !nueva.entra.habilitado) {
      throw new ErrorDeNegocio(
        'AUTENTICACION_SIN_METODO',
        'Debe quedar habilitado al menos un método de ingreso',
      );
    }
    const antes = await this.obtenerAutenticacion();
    const { ldap, entra } = nueva;
    if (ldap.habilitado) {
      const incompleto: Record<string, string> = {};
      if (ldap.url === '') incompleto.url = 'REQUERIDO';
      if (ldap.baseBusqueda === '') incompleto.baseBusqueda = 'REQUERIDO';
      if (!ldap.filtroUsuario.includes('{usuario}')) incompleto.filtroUsuario = 'INVALIDO';
      if (ldap.cuentaServicioDn === '') incompleto.cuentaServicioDn = 'REQUERIDO';
      if (
        !(antes.ldapTieneContrasena || (ldapContrasenaServicio ?? '') !== '') ||
        ldapContrasenaServicio === ''
      ) {
        incompleto.ldapContrasenaServicio = 'REQUERIDO';
      }
      if (Object.keys(incompleto).length > 0) throw new ErrorDeValidacion(incompleto);
    }
    if (entra.habilitado) {
      const incompleto: Record<string, string> = {};
      if (entra.tenantId === '') incompleto.tenantId = 'REQUERIDO';
      if (entra.clientId === '') incompleto.clientId = 'REQUERIDO';
      if (
        !(antes.entraTieneSecreto || (entraSecretoCliente ?? '') !== '') ||
        entraSecretoCliente === ''
      ) {
        incompleto.entraSecretoCliente = 'REQUERIDO';
      }
      if (Object.keys(incompleto).length > 0) throw new ErrorDeValidacion(incompleto);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.configuracionSistema.upsert({
        where: { clave: 'autenticacion' },
        create: { clave: 'autenticacion', valor: nueva, actualizadoPor: actor.usuarioId },
        update: { valor: nueva, actualizadoPor: actor.usuarioId },
      });
      await this.secretos.guardar(
        tx,
        { ldapContrasena: ldapContrasenaServicio, entraSecreto: entraSecretoCliente },
        actor.usuarioId,
      );
      // `parse` descarta las marcas «tiene secreto»: en la bitácora solo va la configuración.
      const configuracionAntes = esquemaConfiguracionAutenticacion.parse(antes);
      await this.bitacora.registrar(
        {
          accion: 'configuracion.autenticacion_actualizada',
          entidad: 'configuracion_sistema',
          entidadId: 'autenticacion',
          antes: configuracionAntes,
          despues: {
            ...nueva,
            ldapContrasenaCambiada: ldapContrasenaServicio !== undefined,
            entraSecretoCambiado: entraSecretoCliente !== undefined,
          },
          actor,
        },
        tx,
      );
    });
    this.autenticacion.invalidar();
  }

  /** Comprueba la cuenta de servicio del directorio (y busca a una persona, si se indica), sin guardar nada. */
  probarLdap(entrada: EntradaProbarLdap): Promise<ResultadoPruebaAdministracion> {
    return this.ldap.probar(entrada.ldap, entrada.contrasenaServicio, entrada.usuarioPrueba);
  }

  /** Comprueba que el inquilino de Microsoft existe y dice qué dirección de retorno registrar en Entra. */
  probarEntra(entrada: EntradaProbarEntra): Promise<ResultadoPruebaAdministracion> {
    return this.entra.probar(entrada.tenantId, entrada.clientId);
  }

  // ───── Estado del sistema ─────

  async estado(): Promise<RespuestaSistema> {
    const ahora = this.reloj.ahora();
    const hace24h = new Date(ahora.getTime() - 24 * 3_600_000);
    const [
      pendientes,
      fallidos,
      enviados24h,
      ultimoFallo,
      sesionesActivas,
      smtp,
      almacen,
      politica,
    ] = await Promise.all([
      this.prisma.mensajeSalida.count({ where: { estado: 'pendiente' } }),
      this.prisma.mensajeSalida.count({ where: { estado: 'fallido' } }),
      this.prisma.mensajeSalida.count({
        where: { estado: 'enviado', enviadoEn: { gte: hace24h } },
      }),
      this.prisma.mensajeSalida.findFirst({
        where: { ultimoError: { not: null } },
        orderBy: { creadoEn: 'desc' },
        select: { ultimoError: true },
      }),
      this.prisma.sesion.count({ where: { expiraEn: { gt: ahora } } }),
      this.correo.resumen(),
      this.almacenamiento.configuracionOpcional(),
      this.autenticacion.obtener(),
    ]);
    let escribible: boolean | null = null;
    let libreMb: number | null = null;
    let totalMb: number | null = null;
    if (almacen) {
      escribible = probarAlmacenamiento(almacen.raiz).ok;
      try {
        const disco = await statfs(almacen.raiz);
        libreMb = Math.floor((disco.bavail * disco.bsize) / 1_048_576);
        totalMb = Math.floor((disco.blocks * disco.bsize) / 1_048_576);
      } catch {
        // Sin acceso a la carpeta no hay cifras de disco; ya se refleja en `escribible`.
      }
    }
    let migracionesAplicadas = 0;
    try {
      const filas = await this.prisma.$queryRaw<{ total: bigint }[]>`
        SELECT count(*) AS total FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
      migracionesAplicadas = Number(filas[0]?.total ?? 0);
    } catch {
      // La cuenta de la aplicación no lee esa tabla (10 §3): se omite la cifra.
    }
    return {
      version: VERSION_APLICACION,
      zonaHoraria: this.configuracion.zonaHoraria,
      urlPublica: this.configuracion.urlPublica,
      baseDatos: { migracionesAplicadas },
      correo: {
        configurado: smtp.configurado,
        pendientes,
        fallidos,
        enviados24h,
        ultimoError: ultimoFallo?.ultimoError ?? null,
      },
      almacenamiento: { configurado: almacen !== undefined, escribible, libreMb, totalMb },
      sesionesActivas,
      politicaDobleFactor: politica.politicaDobleFactor,
    };
  }

  /** Devuelve a la cola los correos que agotaron sus intentos, por ejemplo tras corregir el SMTP. */
  async reintentarCorreosFallidos(actor: Actor): Promise<number> {
    const { count } = await this.prisma.mensajeSalida.updateMany({
      where: { estado: 'fallido' },
      data: { estado: 'pendiente', intentos: 0, proximoIntentoEn: this.reloj.ahora() },
    });
    await this.bitacora.registrar({
      accion: 'correo.reintento_solicitado',
      entidad: 'mensajes_salida',
      despues: { mensajes: count },
      actor,
    });
    return count;
  }
}
