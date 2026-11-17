import type { Transporter } from 'nodemailer';
import { describe, expect, it, vi } from 'vitest';
import {
  ErrorSmtpNoConfigurado,
  TransporteConfigurado,
  TransporteNoConfigurado,
  TransporteNodemailer,
} from './transporte-correo.js';

describe('TransporteNodemailer', () => {
  it('arma el correo con remitente, destinatarios, copia, asunto y contenido', async () => {
    const enviarCorreo = vi.fn().mockResolvedValue({});
    const transporte = new TransporteNodemailer(
      { sendMail: enviarCorreo } as unknown as Transporter,
      'SIGAUD <sigaud@coac.test>',
    );

    await transporte.enviar({
      id: '1',
      destinatarios: ['carolina.rios@coac.test'],
      conCopia: ['amolina@coac.test'],
      asunto: 'Informe emitido',
      html: '<p>Hola</p>',
    });

    expect(enviarCorreo).toHaveBeenCalledWith({
      from: 'SIGAUD <sigaud@coac.test>',
      to: ['carolina.rios@coac.test'],
      cc: ['amolina@coac.test'],
      subject: 'Informe emitido',
      html: '<p>Hola</p>',
    });
  });

  it('no envía el campo de copia cuando no hay copiados', async () => {
    const enviarCorreo = vi.fn().mockResolvedValue({});
    const transporte = new TransporteNodemailer(
      { sendMail: enviarCorreo } as unknown as Transporter,
      'SIGAUD <sigaud@coac.test>',
    );
    await transporte.enviar({
      id: '2',
      destinatarios: ['a@coac.test'],
      conCopia: [],
      asunto: 'x',
      html: 'y',
    });
    expect(enviarCorreo.mock.calls[0]?.[0]).not.toHaveProperty('cc');
  });
});

describe('TransporteNoConfigurado', () => {
  it('rechaza con ErrorSmtpNoConfigurado para que el mensaje espere sin gastar intentos', async () => {
    await expect(new TransporteNoConfigurado().enviar()).rejects.toBeInstanceOf(
      ErrorSmtpNoConfigurado,
    );
  });
});

describe('TransporteConfigurado', () => {
  const mensaje = {
    id: '1',
    destinatarios: ['a@coac.test'],
    conCopia: [],
    asunto: 'Hola',
    html: '<p>Hola</p>',
  };

  it('sin SMTP guardado el mensaje espera en la bandeja', async () => {
    const transporte = new TransporteConfigurado(() => Promise.resolve(undefined));
    await expect(transporte.enviar(mensaje)).rejects.toBeInstanceOf(ErrorSmtpNoConfigurado);
  });

  it('lee la configuración vigente en cada envío', async () => {
    const leer = vi.fn().mockResolvedValue(undefined);
    const transporte = new TransporteConfigurado(leer);
    await expect(transporte.enviar(mensaje)).rejects.toBeInstanceOf(ErrorSmtpNoConfigurado);
    await expect(transporte.enviar(mensaje)).rejects.toBeInstanceOf(ErrorSmtpNoConfigurado);
    expect(leer).toHaveBeenCalledTimes(2);
  });
});
