import type { ResultadoCobertura } from '@sigaud/shared';
import { describe, expect, it } from 'vitest';
import {
  envioFueraDePlazo,
  fechaLimiteDeEnvio,
  puedeAnularse,
  puedeAprobarse,
  puedeEditarse,
  puedeEliminarse,
  puedeRegistrarseEnvio,
} from './plan.js';

const coberturaCompleta: ResultadoCobertura = {
  obligatorias: [],
  sinActividad: [],
  sinJustificar: [],
};
const unidadSinJustificar = {
  codigo: 'U1',
  nombre: 'Crédito',
  puntaje: 25,
  nivel: 'Crítico',
  justificacionSinTrabajo: '',
};
const coberturaIncompleta: ResultadoCobertura = {
  obligatorias: [unidadSinJustificar],
  sinActividad: [unidadSinJustificar],
  sinJustificar: [unidadSinJustificar],
};

const fecha = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('edición y eliminación', () => {
  it('solo el borrador se edita y se elimina', () => {
    expect(puedeEditarse('borrador')).toEqual({ permitido: true });
    expect(puedeEliminarse('borrador')).toEqual({ permitido: true });
    for (const estado of ['aprobado', 'enviado'] as const) {
      expect(puedeEditarse(estado)).toEqual({
        permitido: false,
        rechazo: { codigo: 'PLAN_BLOQUEADO' },
      });
      expect(puedeEliminarse(estado)).toEqual({
        permitido: false,
        rechazo: { codigo: 'PLAN_BLOQUEADO' },
      });
    }
  });
});

describe('aprobación (RF-17, RF-25)', () => {
  const base = {
    estado: 'borrador',
    acta: 'CV-052-2026',
    cantidadActividades: 15,
    cobertura: coberturaCompleta,
  } as const;

  it('aprueba un borrador con acta, actividades y cobertura completa', () => {
    expect(puedeAprobarse(base)).toEqual({ permitido: true });
  });

  it('sin actividades responde PLAN_VACIO (CA-01.2)', () => {
    expect(puedeAprobarse({ ...base, cantidadActividades: 0 })).toEqual({
      permitido: false,
      rechazo: { codigo: 'PLAN_VACIO' },
    });
  });

  it('exige el número de acta y no acepta un acta en blanco', () => {
    for (const acta of ['', '   ']) {
      expect(puedeAprobarse({ ...base, acta })).toEqual({
        permitido: false,
        rechazo: { codigo: 'ACTA_REQUERIDA' },
      });
    }
  });

  it('una unidad obligatoria sin actividad ni justificación bloquea y se informa cuál (CA-01.6)', () => {
    expect(puedeAprobarse({ ...base, cobertura: coberturaIncompleta })).toEqual({
      permitido: false,
      rechazo: { codigo: 'COBERTURA_RIESGO_INCOMPLETA', unidades: [unidadSinJustificar] },
    });
  });

  it('con la justificación escrita la cobertura ya no bloquea', () => {
    const justificada: ResultadoCobertura = { ...coberturaIncompleta, sinJustificar: [] };
    expect(puedeAprobarse({ ...base, cobertura: justificada })).toEqual({ permitido: true });
  });

  it('un plan que ya no es borrador no se vuelve a aprobar', () => {
    for (const estado of ['aprobado', 'enviado'] as const) {
      expect(puedeAprobarse({ ...base, estado })).toEqual({
        permitido: false,
        rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: estado },
      });
    }
  });

  it('señala primero lo que primero falta: el estado, el acta, las actividades y la cobertura', () => {
    expect(
      puedeAprobarse({ ...base, acta: '', cantidadActividades: 0, cobertura: coberturaIncompleta }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'ACTA_REQUERIDA' },
    });
    expect(
      puedeAprobarse({ ...base, cantidadActividades: 0, cobertura: coberturaIncompleta }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'PLAN_VACIO' },
    });
  });
});

describe('anulación de la aprobación', () => {
  it('solo un plan aprobado, y con motivo', () => {
    expect(puedeAnularse('aprobado', 'Falta una unidad')).toEqual({ permitido: true });
    expect(puedeAnularse('aprobado', '  ')).toEqual({
      permitido: false,
      rechazo: { codigo: 'MOTIVO_REQUERIDO' },
    });
  });

  it('un borrador no tiene aprobación que anular, y uno enviado ya no se anula', () => {
    expect(puedeAnularse('borrador', 'x')).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'borrador' },
    });
    expect(puedeAnularse('enviado', 'x')).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'enviado' },
    });
  });
});

describe('registro del envío al ente de control', () => {
  const hoy = fecha('2026-12-10');

  it('se registra sobre un plan aprobado, hoy o antes', () => {
    expect(puedeRegistrarseEnvio('aprobado', fecha('2026-12-10'), hoy)).toEqual({
      permitido: true,
    });
    expect(puedeRegistrarseEnvio('aprobado', fecha('2026-12-01'), hoy)).toEqual({
      permitido: true,
    });
  });

  it('no admite una fecha futura', () => {
    expect(puedeRegistrarseEnvio('aprobado', fecha('2026-12-11'), hoy)).toEqual({
      permitido: false,
      rechazo: { codigo: 'FECHA_FUTURA' },
    });
  });

  it('no se registra sobre un borrador ni se repite sobre uno ya enviado', () => {
    for (const estado of ['borrador', 'enviado'] as const) {
      expect(puedeRegistrarseEnvio(estado, fecha('2026-12-01'), hoy)).toEqual({
        permitido: false,
        rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: estado },
      });
    }
  });
});

describe('fecha límite de envío (RF-95)', () => {
  it('es el dd/mm configurado del año anterior al del plan', () => {
    expect(fechaLimiteDeEnvio(2027, '15/12')).toEqual(fecha('2026-12-15'));
    expect(fechaLimiteDeEnvio(2029, '29/02')).toEqual(fecha('2028-02-29'));
  });

  it('sin fecha límite configurada no hay límite', () => {
    expect(fechaLimiteDeEnvio(2027, null)).toBeUndefined();
    expect(envioFueraDePlazo(fecha('2030-01-01'), undefined)).toBe(false);
  });

  it('el día del límite todavía está en plazo; un día después, no', () => {
    const limite = fechaLimiteDeEnvio(2027, '15/12');
    expect(envioFueraDePlazo(fecha('2026-12-15'), limite)).toBe(false);
    expect(envioFueraDePlazo(fecha('2026-12-16'), limite)).toBe(true);
  });
});
