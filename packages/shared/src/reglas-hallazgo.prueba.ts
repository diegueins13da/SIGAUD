import { describe, expect, it } from 'vitest';
import { alertaDeHallazgo, diasEntre } from './reglas-hallazgo.js';

describe('diasEntre', () => {
  it('cuenta los días entre dos fechas', () => {
    expect(diasEntre('2027-03-10', '2027-03-25')).toBe(15);
    expect(diasEntre('2027-03-10', '2027-03-09')).toBe(-1);
    expect(diasEntre('2027-02-27', '2027-03-01')).toBe(2);
  });
});

describe('alertaDeHallazgo', () => {
  const hoy = '2027-03-10';

  it('sin plan: esperando respuesta o con el plan devuelto', () => {
    expect(alertaDeHallazgo('esperando_respuesta', null, hoy, 15)).toBe('sin_plan');
    expect(alertaDeHallazgo('plan_devuelto', null, hoy, 15)).toBe('sin_plan');
  });

  it('los tres cierres son «cerrado»', () => {
    for (const estado of ['completado', 'riesgo_asumido', 'desestimado'] as const) {
      expect(alertaDeHallazgo(estado, '2020-01-01', hoy, 15), estado).toBe('cerrado');
    }
  });

  it('con plazo corriendo: vencido, por vencer (hasta el límite, inclusive) o en plazo', () => {
    expect(alertaDeHallazgo('en_curso', '2027-03-09', hoy, 15)).toBe('vencido');
    expect(alertaDeHallazgo('en_curso', '2027-03-10', hoy, 15)).toBe('por_vencer');
    expect(alertaDeHallazgo('en_curso', '2027-03-25', hoy, 15)).toBe('por_vencer');
    expect(alertaDeHallazgo('en_curso', '2027-03-26', hoy, 15)).toBe('en_plazo');
  });

  it('el plazo sigue corriendo mientras las evidencias esperan revisión', () => {
    expect(alertaDeHallazgo('evidencia_por_validar_auditor', '2027-03-01', hoy, 15)).toBe(
      'vencido',
    );
    expect(alertaDeHallazgo('evidencia_por_aprobar_jefatura', '2027-06-01', hoy, 15)).toBe(
      'en_plazo',
    );
  });

  it('los estados que esperan una decisión no tienen alerta', () => {
    for (const estado of [
      'plan_por_aprobar_auditor',
      'plan_por_aprobar_jefatura',
      'discrepancia',
      'riesgo_por_aprobar_gerencia',
    ] as const) {
      expect(alertaDeHallazgo(estado, '2027-01-01', hoy, 15), estado).toBeNull();
    }
  });

  it('sin fecha compromiso no hay alerta de plazo', () => {
    expect(alertaDeHallazgo('en_curso', null, hoy, 15)).toBeNull();
  });
});
