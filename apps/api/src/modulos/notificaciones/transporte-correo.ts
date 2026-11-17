import nodemailer, { type Transporter } from 'nodemailer';

/** Un mensaje de la bandeja de salida listo para enviarse. */
export interface MensajeParaEnviar {
  readonly id: string;
  readonly destinatarios: readonly string[];
  readonly conCopia: readonly string[];
  readonly asunto: string;
  readonly html: string;
}

/** Salida de correo hacia el servidor de la cooperativa (03 §2). Se reemplaza en las pruebas. */
export interface TransporteCorreo {
  enviar(mensaje: MensajeParaEnviar): Promise<void>;
}

export const TOKEN_TRANSPORTE_CORREO = Symbol('TOKEN_TRANSPORTE_CORREO');

/**
 * El Administrador todavía no configuró el SMTP (RF-102). No es un fallo del mensaje: se conserva
 * en la bandeja sin gastar intentos hasta que haya un servidor configurado.
 */
export class ErrorSmtpNoConfigurado extends Error {
  constructor() {
    super('El servidor de correo saliente (SMTP) no está configurado');
    this.name = 'ErrorSmtpNoConfigurado';
  }
}

/** Transporte por defecto mientras no exista una configuración SMTP. */
export class TransporteNoConfigurado implements TransporteCorreo {
  enviar(): Promise<void> {
    return Promise.reject(new ErrorSmtpNoConfigurado());
  }
}

export interface OpcionesSmtp {
  readonly servidor: string;
  readonly puerto: number;
  /** `true` usa TLS desde el inicio de la conexión (normalmente el puerto 465). */
  readonly tls: boolean;
  readonly usuario?: string;
  readonly contrasena?: string;
  readonly remitente: string;
}

/** Envío real con Nodemailer. */
export class TransporteNodemailer implements TransporteCorreo {
  constructor(
    private readonly transporte: Transporter,
    private readonly remitente: string,
  ) {}

  async enviar(mensaje: MensajeParaEnviar): Promise<void> {
    await this.transporte.sendMail({
      from: this.remitente,
      to: [...mensaje.destinatarios],
      ...(mensaje.conCopia.length > 0 ? { cc: [...mensaje.conCopia] } : {}),
      subject: mensaje.asunto,
      html: mensaje.html,
    });
  }
}

/** Crea el transporte SMTP a partir de la configuración guardada por el Administrador. */
export function crearTransporteSmtp(opciones: OpcionesSmtp): TransporteNodemailer {
  const transporte = nodemailer.createTransport({
    host: opciones.servidor,
    port: opciones.puerto,
    secure: opciones.tls,
    ...(opciones.usuario !== undefined && opciones.contrasena !== undefined
      ? { auth: { user: opciones.usuario, pass: opciones.contrasena } }
      : {}),
  });
  return new TransporteNodemailer(transporte, opciones.remitente);
}

/**
 * Transporte que lee el SMTP guardado por el Administrador (RF-102). Cada mensaje usa la configuración vigente:
 * si el Administrador la cambia, rige de inmediato; si no hay ninguna, el mensaje espera en la bandeja
 * (`ErrorSmtpNoConfigurado`) sin gastar intentos.
 */
export class TransporteConfigurado implements TransporteCorreo {
  private actual: { huella: string; transporte: TransporteNodemailer } | undefined;

  constructor(
    private readonly leer: () => Promise<{ opciones: OpcionesSmtp; huella: string } | undefined>,
  ) {}

  async enviar(mensaje: MensajeParaEnviar): Promise<void> {
    const configuracion = await this.leer();
    if (!configuracion) throw new ErrorSmtpNoConfigurado();
    if (this.actual?.huella !== configuracion.huella) {
      this.actual = {
        huella: configuracion.huella,
        transporte: crearTransporteSmtp(configuracion.opciones),
      };
    }
    await this.actual.transporte.enviar(mensaje);
  }
}
