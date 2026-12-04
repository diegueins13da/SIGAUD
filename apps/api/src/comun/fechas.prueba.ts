import { describe, expect, it } from 'vitest';
import { fechaDeNegocio, formatearFechaNegocio, horaDeNegocio } from './fechas.js';

describe('fechaDeNegocio (07 §3.8)', () => {
  const ZONA = 'America/Guayaquil'; // UTC-5, sin horario de verano

  it('usa el día de la cooperativa, no el del servidor', () => {
    // 03:00 UTC del día 10 son las 22:00 del día 9 en Guayaquil.
    expect(formatearFechaNegocio(fechaDeNegocio(new Date('2026-11-10T03:00:00Z'), ZONA))).toBe(
      '2026-11-09',
    );
    // 05:00 UTC del día 10 ya es medianoche del día 10 en Guayaquil.
    expect(formatearFechaNegocio(fechaDeNegocio(new Date('2026-11-10T05:00:00Z'), ZONA))).toBe(
      '2026-11-10',
    );
  });

  it('devuelve medianoche UTC, que es como se comparan las columnas de fecha', () => {
    const fecha = fechaDeNegocio(new Date('2026-11-10T15:30:45Z'), ZONA);
    expect(fecha.toISOString()).toBe('2026-11-10T00:00:00.000Z');
  });

  it('respeta otra zona horaria', () => {
    expect(formatearFechaNegocio(fechaDeNegocio(new Date('2026-11-10T03:00:00Z'), 'UTC'))).toBe(
      '2026-11-10',
    );
    expect(
      formatearFechaNegocio(fechaDeNegocio(new Date('2026-11-10T20:00:00Z'), 'Asia/Tokyo')),
    ).toBe('2026-11-11');
  });
});

describe('horaDeNegocio', () => {
  it('da la hora local de la cooperativa en 24 horas', () => {
    expect(horaDeNegocio(new Date('2026-11-10T06:05:00Z'), 'America/Guayaquil')).toBe('01:05');
    expect(horaDeNegocio(new Date('2026-11-10T05:00:00Z'), 'America/Guayaquil')).toBe('00:00');
    expect(horaDeNegocio(new Date('2026-11-10T20:30:00Z'), 'Asia/Tokyo')).toBe('05:30');
  });
});

describe('fechaDeNegocio con memoria por tramos (T-707)', () => {
  /** El cálculo directo, sin memoria por tramos, con el que se compara (el formateador sí se reutiliza: crearlo es lo lento). */
  const formateadores = new Map<string, Intl.DateTimeFormat>();
  function directo(momento: Date, zona: string): string {
    let formateador = formateadores.get(zona);
    if (!formateador) {
      formateador = new Intl.DateTimeFormat('en-CA', {
        timeZone: zona,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      formateadores.set(zona, formateador);
    }
    return formateador.format(momento);
  }

  // Zonas con horario de verano, con media hora y con cuarenta y cinco minutos de desfase, y la de la cooperativa.
  const ZONAS = [
    'America/Guayaquil',
    'America/New_York',
    'Europe/Madrid',
    'Asia/Kolkata',
    'Asia/Kathmandu',
    'Australia/Lord_Howe',
    'Pacific/Auckland',
    'UTC',
  ];

  it('da el mismo día que el cálculo directo en cada momento de un año, en cada zona', () => {
    const inicio = Date.UTC(2027, 0, 1);
    for (const zona of ZONAS) {
      // Cada 11 minutos: cae en todos los tramos, incluidos los de los cambios de hora y la medianoche local.
      for (let ms = inicio; ms < inicio + 366 * 86_400_000; ms += 11 * 60_000) {
        const momento = new Date(ms);
        const esperado = directo(momento, zona);
        const obtenido = formatearFechaNegocio(fechaDeNegocio(momento, zona));
        if (obtenido !== esperado) {
          throw new Error(
            `${zona} ${momento.toISOString()}: se esperaba ${esperado} y dio ${obtenido}`,
          );
        }
      }
    }
  });

  it('el borde exacto de la medianoche local cae en el día nuevo', () => {
    // 05:00 UTC es la medianoche de Guayaquil; un milisegundo antes todavía es el día anterior.
    expect(
      formatearFechaNegocio(
        fechaDeNegocio(new Date('2027-03-10T04:59:59.999Z'), 'America/Guayaquil'),
      ),
    ).toBe('2027-03-09');
    expect(
      formatearFechaNegocio(
        fechaDeNegocio(new Date('2027-03-10T05:00:00.000Z'), 'America/Guayaquil'),
      ),
    ).toBe('2027-03-10');
  });

  it('una fecha inválida sigue fallando, como antes', () => {
    expect(() => fechaDeNegocio(new Date('no es una fecha'), 'America/Guayaquil')).toThrow();
  });

  it('convertir decenas de miles de fechas es rápido (antes tardaba segundos)', () => {
    const base = Date.UTC(2027, 2, 10, 12);
    const t0 = performance.now();
    for (let i = 0; i < 60_000; i++) {
      fechaDeNegocio(new Date(base + (i % 5_000) * 60_000), 'America/Guayaquil');
    }
    // Margen muy amplio para no depender de la máquina: sin memoria esto tardaba varios segundos.
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
