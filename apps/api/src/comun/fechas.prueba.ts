import { describe, expect, it } from 'vitest';
import { fechaDeNegocio, formatearFechaNegocio } from './fechas.js';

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
