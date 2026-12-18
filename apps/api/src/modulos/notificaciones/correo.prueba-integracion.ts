import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Reloj } from '../../comun/reloj.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../../soporte-pruebas/base-datos.js';
import {
  BandejaSalidaServicio,
  DURACION_ALQUILER_SEGUNDOS,
  ESPERA_BASE_SEGUNDOS,
  MAXIMO_INTENTOS,
  MARCA_AREA,
  calcularEsperaReintentoSegundos,
  type MensajeParaEncolar,
} from './bandeja-salida.servicio.js';
import { DespachoCorreoServicio } from './despacho-correo.servicio.js';
import {
  ErrorSmtpNoConfigurado,
  type MensajeParaEnviar,
  type TransporteCorreo,
} from './transporte-correo.js';

/** Reloj controlado por la prueba para avanzar el tiempo sin esperar. */
class RelojPrueba extends Reloj {
  constructor(private actual: Date) {
    super();
  }
  ahora(): Date {
    return this.actual;
  }
  avanzarSegundos(segundos: number): void {
    this.actual = new Date(this.actual.getTime() + segundos * 1000);
  }
}

/** Transporte falso: registra lo enviado y puede fallar a pedido. */
class TransportePrueba implements TransporteCorreo {
  enviados: MensajeParaEnviar[] = [];
  fallar: Error | undefined;

  enviar(mensaje: MensajeParaEnviar): Promise<void> {
    if (this.fallar) return Promise.reject(this.fallar);
    this.enviados.push(mensaje);
    return Promise.resolve();
  }
}

const mensajeEjemplo = (
  asunto: string,
  extra: Partial<MensajeParaEncolar> = {},
): MensajeParaEncolar => ({
  destinatarios: ['carolina.rios@coac.test'],
  conCopia: ['amolina@coac.test'],
  asunto,
  html: `<p>${asunto}</p>`,
  ...extra,
});

let baseDatos: BaseDatosPrueba;
let bandeja: BandejaSalidaServicio;
let reloj: RelojPrueba;
let transporte: TransportePrueba;
let despacho: DespachoCorreoServicio;

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  bandeja = new BandejaSalidaServicio(baseDatos.prisma);
}, 60_000);

afterAll(async () => {
  await baseDatos.eliminar();
});

beforeEach(async () => {
  await baseDatos.prisma.mensajeSalida.deleteMany();
  reloj = new RelojPrueba(new Date('2026-11-10T12:00:00Z'));
  transporte = new TransportePrueba();
  const trabajosFalsos = { registrar: () => undefined, encolar: () => Promise.resolve(null) };
  despacho = new DespachoCorreoServicio(
    bandeja,
    transporte,
    reloj,
    trabajosFalsos as unknown as ConstructorParameters<typeof DespachoCorreoServicio>[3],
  );
});

describe('espera entre reintentos', () => {
  it('se duplica en cada intento fallido', () => {
    expect([1, 2, 3, 4].map(calcularEsperaReintentoSegundos)).toEqual([30, 60, 120, 240]);
  });
});

describe('BandejaSalidaServicio.encolar', () => {
  it('guarda el mensaje pendiente con destinatarios y copia', async () => {
    expect(await bandeja.encolar(mensajeEjemplo('Informe emitido'))).toBe(true);
    const mensaje = await baseDatos.prisma.mensajeSalida.findFirstOrThrow();
    expect(mensaje).toMatchObject({
      estado: 'pendiente',
      intentos: 0,
      destinatarios: ['carolina.rios@coac.test'],
      conCopia: ['amolina@coac.test'],
    });
  });

  it('no repite un mensaje con la misma clave de deduplicación', async () => {
    const mensaje = mensajeEjemplo('Hallazgo por vencer', {
      claveDeduplicacion: 'por_vencer:H-1:2026-11-10',
    });
    expect(await bandeja.encolar(mensaje)).toBe(true);
    expect(await bandeja.encolar(mensaje)).toBe(false);
    expect(await baseDatos.prisma.mensajeSalida.count()).toBe(1);
  });

  it('un duplicado no aborta la transacción en curso', async () => {
    const mensaje = mensajeEjemplo('Alerta', { claveDeduplicacion: 'clave-repetida' });
    await bandeja.encolar(mensaje);
    await baseDatos.prisma.$transaction(async (transaccion) => {
      expect(await bandeja.encolar(mensaje, transaccion)).toBe(false);
      expect(await bandeja.encolar(mensajeEjemplo('Otro mensaje'), transaccion)).toBe(true);
    });
    expect(await baseDatos.prisma.mensajeSalida.count()).toBe(2);
  });

  it('se deshace junto con la transacción (ADR-007)', async () => {
    await expect(
      baseDatos.prisma.$transaction(async (transaccion) => {
        await bandeja.encolar(mensajeEjemplo('No debe salir'), transaccion);
        throw new Error('el caso de uso falló');
      }),
    ).rejects.toThrow();
    expect(await baseDatos.prisma.mensajeSalida.count()).toBe(0);
  });
});

describe('BandejaSalidaServicio.reclamarLote', () => {
  it('dos despachadores simultáneos nunca toman el mismo mensaje', async () => {
    for (let numero = 1; numero <= 10; numero += 1)
      await bandeja.encolar(mensajeEjemplo(`Mensaje ${numero}`));
    const [primero, segundo] = await Promise.all([
      bandeja.reclamarLote(10, reloj.ahora()),
      bandeja.reclamarLote(10, reloj.ahora()),
    ]);
    const identificadores = [...primero, ...segundo].map((mensaje) => mensaje.id);
    expect(identificadores).toHaveLength(10);
    expect(new Set(identificadores).size).toBe(10);
  });

  it('no entrega un mensaje alquilado hasta que vence el alquiler', async () => {
    await bandeja.encolar(mensajeEjemplo('Único'));
    expect(await bandeja.reclamarLote(5, reloj.ahora())).toHaveLength(1);
    expect(await bandeja.reclamarLote(5, reloj.ahora())).toHaveLength(0);
    reloj.avanzarSegundos(DURACION_ALQUILER_SEGUNDOS + 1);
    expect(await bandeja.reclamarLote(5, reloj.ahora())).toHaveLength(1);
  });
});

describe('DespachoCorreoServicio', () => {
  it('envía los mensajes pendientes y los marca como enviados', async () => {
    await bandeja.encolar(mensajeEjemplo('Uno'));
    await bandeja.encolar(mensajeEjemplo('Dos'));
    const resumen = await despacho.despachar();
    expect(resumen).toMatchObject({ enviados: 2, reintentos: 0, fallidos: 0, sinSmtp: false });
    expect(transporte.enviados.map((mensaje) => mensaje.asunto).sort()).toEqual(['Dos', 'Uno']);
    const filas = await baseDatos.prisma.mensajeSalida.findMany();
    expect(filas.every((fila) => fila.estado === 'enviado' && fila.enviadoEn !== null)).toBe(true);
  });

  it('un mensaje enviado no se vuelve a enviar', async () => {
    await bandeja.encolar(mensajeEjemplo('Uno'));
    await despacho.despachar();
    await despacho.despachar();
    expect(transporte.enviados).toHaveLength(1);
  });

  it('dos despachos simultáneos no duplican los envíos', async () => {
    for (let numero = 1; numero <= 8; numero += 1)
      await bandeja.encolar(mensajeEjemplo(`Mensaje ${numero}`));
    await Promise.all([despacho.despachar(), despacho.despachar()]);
    expect(transporte.enviados).toHaveLength(8);
    expect(new Set(transporte.enviados.map((mensaje) => mensaje.id)).size).toBe(8);
  });

  it('si el envío falla, programa un reintento con espera y lo envía cuando llega el momento', async () => {
    await bandeja.encolar(mensajeEjemplo('Reintento'));
    transporte.fallar = new Error('conexión rechazada');
    expect(await despacho.despachar()).toMatchObject({ enviados: 0, reintentos: 1 });

    const tras1 = await baseDatos.prisma.mensajeSalida.findFirstOrThrow();
    expect(tras1).toMatchObject({
      estado: 'pendiente',
      intentos: 1,
      ultimoError: 'conexión rechazada',
    });
    expect(tras1.proximoIntentoEn?.getTime()).toBe(
      reloj.ahora().getTime() + ESPERA_BASE_SEGUNDOS * 1000,
    );

    // Todavía no es el momento: no se intenta de nuevo.
    transporte.fallar = undefined;
    await despacho.despachar();
    expect(transporte.enviados).toHaveLength(0);

    reloj.avanzarSegundos(ESPERA_BASE_SEGUNDOS + 1);
    expect(await despacho.despachar()).toMatchObject({ enviados: 1 });
    const final = await baseDatos.prisma.mensajeSalida.findFirstOrThrow();
    expect(final).toMatchObject({ estado: 'enviado', ultimoError: null });
  });

  it(`tras ${MAXIMO_INTENTOS} intentos fallidos el mensaje queda como fallido`, async () => {
    await bandeja.encolar(mensajeEjemplo('Imposible'));
    transporte.fallar = new Error('buzón inexistente');
    let ultimo = await despacho.despachar();
    for (let intento = 2; intento <= MAXIMO_INTENTOS; intento += 1) {
      reloj.avanzarSegundos(calcularEsperaReintentoSegundos(intento - 1) + 1);
      ultimo = await despacho.despachar();
    }
    expect(ultimo.fallidos).toBe(1);
    const fila = await baseDatos.prisma.mensajeSalida.findFirstOrThrow();
    expect(fila).toMatchObject({
      estado: 'fallido',
      intentos: MAXIMO_INTENTOS,
      ultimoError: 'buzón inexistente',
      proximoIntentoEn: null,
    });
    // Un mensaje fallido no se reintenta.
    transporte.fallar = undefined;
    reloj.avanzarSegundos(86_400);
    await despacho.despachar();
    expect(transporte.enviados).toHaveLength(0);
  });

  it('sin SMTP configurado conserva los mensajes sin gastar intentos', async () => {
    await bandeja.encolar(mensajeEjemplo('Uno'));
    await bandeja.encolar(mensajeEjemplo('Dos'));
    transporte.fallar = new ErrorSmtpNoConfigurado();
    const resumen = await despacho.despachar();
    expect(resumen).toMatchObject({ enviados: 0, sinSmtp: true });
    const filas = await baseDatos.prisma.mensajeSalida.findMany();
    expect(filas.every((fila) => fila.estado === 'pendiente' && fila.intentos === 0)).toBe(true);

    // Al configurar el SMTP, los mensajes salen.
    transporte.fallar = undefined;
    reloj.avanzarSegundos(61);
    expect(await despacho.despachar()).toMatchObject({ enviados: 2 });
  });

  it('informa cuántos mensajes hay en cada estado', async () => {
    await bandeja.encolar(mensajeEjemplo('Uno'));
    await despacho.despachar();
    await bandeja.encolar(mensajeEjemplo('Dos'));
    expect(await bandeja.contarPorEstado()).toEqual({ pendiente: 1, enviado: 1, fallido: 0 });
  });
});

describe('el nombre del área en los mensajes', () => {
  it('un mensaje pendiente usa el nombre vigente al enviarse, y uno ya enviado conserva el que tuvo', async () => {
    const cargo = await baseDatos.prisma.cargo.create({ data: { area: 'Contabilidad general' } });
    const plantilla = (asunto: string): MensajeParaEncolar =>
      mensajeEjemplo(`Traspaso de ${MARCA_AREA}: ${asunto}`, {
        cargoId: cargo.id,
        html: `<p>Titular de ${MARCA_AREA} & su equipo</p>`,
      });
    await bandeja.encolar(plantilla('enviado'));
    await bandeja.encolar(plantilla('pendiente'));

    // Se alquila y se envía el primero antes del cambio de nombre.
    const primero = await bandeja.reclamarLote(1, reloj.ahora());
    const idEnviado = primero[0]?.id ?? '';
    await bandeja.marcarEnviado(idEnviado, reloj.ahora());
    await baseDatos.prisma.cargo.update({
      where: { id: cargo.id },
      data: { area: 'Contabilidad y finanzas' },
    });

    const segundo = await bandeja.reclamarLote(1, reloj.ahora());
    expect(segundo[0]?.asunto).toBe('Traspaso de Contabilidad y finanzas: pendiente');
    expect(segundo[0]?.html).toContain('Titular de Contabilidad y finanzas & su equipo');

    const enviado = await baseDatos.prisma.mensajeSalida.findUnique({ where: { id: idEnviado } });
    expect(enviado?.asunto).toBe('Traspaso de Contabilidad general: enviado');
  });
});
