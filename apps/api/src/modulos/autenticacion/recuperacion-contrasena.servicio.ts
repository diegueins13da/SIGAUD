import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { EntradaRestablecerContrasena } from '@sigaud/shared';
import { ErrorAplicacion, ErrorDeNegocio } from '../../comun/errores.js';
import { LimitadorPeticiones } from '../../comun/limitador-peticiones.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { SIN_INTENTOS_FALLIDOS } from '../../dominio/bloqueo-cuenta.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { BandejaSalidaServicio } from '../notificaciones/bandeja-salida.servicio.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';
import { ContrasenasServicio } from './contrasenas.servicio.js';

/** El enlace de recuperación vale 30 minutos y se usa una sola vez (08 §1). */
export const VIGENCIA_TOKEN_RECUPERACION_MINUTOS = 30;
const SOLICITUDES_POR_DIRECCION = 5;
const VENTANA_SOLICITUDES_SEGUNDOS = 600;

const hashDeToken = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Recuperación de contraseña por correo, solo para cuentas locales (RF-04). */
@Injectable()
export class RecuperacionContrasenaServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly contrasenas: ContrasenasServicio,
    private readonly bandeja: BandejaSalidaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly configuracionAutenticacion: ConfiguracionAutenticacionServicio,
    private readonly limitador: LimitadorPeticiones,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  /**
   * Envía el enlace de recuperación si existe una cuenta local activa con ese usuario o correo. No
   * dice si la cuenta existe: la respuesta es la misma en ambos casos (08 §1).
   */
  async solicitar(identificador: string, ip: string | undefined): Promise<void> {
    const limite = this.limitador.consumir(
      `recuperacion:${ip ?? 'desconocida'}`,
      SOLICITUDES_POR_DIRECCION,
      VENTANA_SOLICITUDES_SEGUNDOS,
    );
    if (!limite.permitido) {
      throw new ErrorAplicacion('LIMITE_EXCEDIDO', 'Demasiadas solicitudes de recuperación', {
        reintentarEnSegundos: limite.reintentarEnSegundos,
      });
    }

    const politica = await this.configuracionAutenticacion.obtener();
    const usuario = await this.prisma.usuario.findFirst({
      where: {
        activo: true,
        origenAutenticacion: 'local',
        correo: { not: null },
        OR: [
          { nombreUsuario: { equals: identificador, mode: 'insensitive' } },
          { correo: { equals: identificador, mode: 'insensitive' } },
        ],
      },
    });
    const correo = usuario?.correo;
    if (!usuario || !correo || !politica.cuentasLocales) return;

    const token = randomBytes(32).toString('base64url');
    const ahora = this.reloj.ahora();
    await this.prisma.$transaction(async (transaccion) => {
      // Un enlace nuevo anula los anteriores que no se usaron.
      await transaccion.tokenRecuperacionContrasena.updateMany({
        where: { usuarioId: usuario.id, usadoEn: null },
        data: { usadoEn: ahora },
      });
      await transaccion.tokenRecuperacionContrasena.create({
        data: {
          usuarioId: usuario.id,
          hashToken: hashDeToken(token),
          expiraEn: new Date(ahora.getTime() + VIGENCIA_TOKEN_RECUPERACION_MINUTOS * 60_000),
        },
      });
      await this.bandeja.encolar(
        {
          destinatarios: [correo],
          asunto: 'Recuperación de contraseña de SIGAUD',
          html: this.construirCorreo(usuario.nombreCompleto, token),
        },
        transaccion,
      );
      await this.bitacora.registrar(
        {
          accion: 'autenticacion.recuperacion_solicitada',
          entidad: 'usuarios',
          entidadId: usuario.id,
          despues: { ip: ip ?? null },
        },
        transaccion,
      );
    });
  }

  /**
   * Cambia la contraseña con el enlace recibido. Cierra todas las sesiones de la cuenta y la
   * desbloquea. Un enlace vencido, usado o inexistente responde siempre lo mismo.
   */
  async restablecer(entrada: EntradaRestablecerContrasena): Promise<void> {
    const ahora = this.reloj.ahora();
    const registro = await this.prisma.tokenRecuperacionContrasena.findUnique({
      where: { hashToken: hashDeToken(entrada.token) },
      include: { usuario: true },
    });
    const enlaceInvalido = (): ErrorDeNegocio =>
      new ErrorDeNegocio(
        'TOKEN_RECUPERACION_INVALIDO',
        'El enlace de recuperación no es válido o venció',
      );
    if (!registro) throw enlaceInvalido();
    if (registro.usadoEn !== null || registro.expiraEn <= ahora || !registro.usuario.activo) {
      throw enlaceInvalido();
    }

    this.contrasenas.validarPolitica(entrada.contrasenaNueva, {
      nombreUsuario: registro.usuario.nombreUsuario,
      nombreCompleto: registro.usuario.nombreCompleto,
    });
    const hashNuevo = await this.contrasenas.cifrar(entrada.contrasenaNueva);

    await this.prisma.$transaction(async (transaccion) => {
      // La condición `usadoEn: null` impide que dos peticiones usen el mismo enlace a la vez.
      const { count } = await transaccion.tokenRecuperacionContrasena.updateMany({
        where: { id: registro.id, usadoEn: null },
        data: { usadoEn: ahora },
      });
      if (count !== 1) throw enlaceInvalido();
      await transaccion.usuario.update({
        where: { id: registro.usuarioId },
        data: { hashContrasena: hashNuevo, ...SIN_INTENTOS_FALLIDOS },
      });
      await transaccion.sesion.deleteMany({ where: { usuarioId: registro.usuarioId } });
      await this.bitacora.registrar(
        {
          accion: 'autenticacion.contrasena_restablecida',
          entidad: 'usuarios',
          entidadId: registro.usuarioId,
        },
        transaccion,
      );
    });
  }

  private construirCorreo(nombreCompleto: string, token: string): string {
    const enlace = `${this.configuracion.urlPublica}/restablecer-contrasena?token=${token}`;
    const nombre = escaparHtml(nombreCompleto);
    return (
      `<p>Hola ${nombre},</p>` +
      '<p>Recibimos una solicitud para restablecer su contraseña de SIGAUD. ' +
      `El enlace es válido por ${VIGENCIA_TOKEN_RECUPERACION_MINUTOS} minutos y solo se puede usar una vez.</p>` +
      `<p><a href="${enlace}">Restablecer mi contraseña</a></p>` +
      '<p>Si usted no lo solicitó, ignore este mensaje: su contraseña no cambiará.</p>'
    );
  }
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
