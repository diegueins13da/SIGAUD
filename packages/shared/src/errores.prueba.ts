import { describe, expect, it } from 'vitest';
import { esquemaConsultaPaginacion, esquemaFecha } from './comunes.js';
import {
  CODIGOS_ERROR_NEGOCIO,
  ERRORES_TECNICOS,
  esErrorDeNegocio,
  esquemaRespuestaError,
  estadoHttpDe,
} from './errores.js';

describe('códigos de error (05 §2–3)', () => {
  it('los errores de negocio responden 422 y los técnicos su propio estado', () => {
    for (const codigo of CODIGOS_ERROR_NEGOCIO) expect(estadoHttpDe(codigo), codigo).toBe(422);
    expect(estadoHttpDe('NO_ENCONTRADO')).toBe(404);
    expect(estadoHttpDe('VIOLACION_SEGREGACION')).toBe(403);
    expect(estadoHttpDe('CONFLICTO_VERSION')).toBe(409);
    expect(estadoHttpDe('ACTUALIZACION_REQUERIDA')).toBe(503);
  });

  it('ningún código técnico coincide con uno de negocio', () => {
    for (const codigo of Object.keys(ERRORES_TECNICOS))
      expect(esErrorDeNegocio(codigo)).toBe(false);
    expect(esErrorDeNegocio('INFORME_NO_LISTO')).toBe(true);
  });

  it('el cuerpo de error sigue el formato documentado', () => {
    const resultado = esquemaRespuestaError.parse({
      error: {
        codigo: 'PLAZO_EXCEDIDO',
        mensaje: 'La fecha propuesta supera el plazo máximo',
        detalles: { fechaMaxima: '2027-02-06' },
        campos: { fechaPropuesta: 'FUERA_DE_PLAZO' },
      },
    });
    expect(resultado.error.codigo).toBe('PLAZO_EXCEDIDO');
    expect(() => esquemaRespuestaError.parse({ error: { codigo: 'X' } })).toThrow();
  });
});

describe('esquemas comunes', () => {
  it('acepta solo fechas de negocio AAAA-MM-DD válidas', () => {
    expect(esquemaFecha.safeParse('2027-02-06').success).toBe(true);
    expect(esquemaFecha.safeParse('06/02/2027').success).toBe(false);
    expect(esquemaFecha.safeParse('2027-02-30').success).toBe(false);
  });

  it('pagina con valores por defecto y un máximo de 100', () => {
    expect(esquemaConsultaPaginacion.parse({})).toEqual({ pagina: 1, tamanoPagina: 25 });
    expect(esquemaConsultaPaginacion.parse({ pagina: '3', tamanoPagina: '100' })).toEqual({
      pagina: 3,
      tamanoPagina: 100,
    });
    expect(esquemaConsultaPaginacion.safeParse({ tamanoPagina: '101' }).success).toBe(false);
    expect(esquemaConsultaPaginacion.safeParse({ pagina: '0' }).success).toBe(false);
  });
});
