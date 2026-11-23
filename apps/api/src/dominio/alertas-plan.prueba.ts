import { describe, expect, it } from 'vitest';
import { alertaDeEnvioDelPlan, alertaDeTrabajo } from './alertas-plan.js';

const base = { anio: 2027, meses: [4, 5], estado: 'planificada', diasPorVencer: 15 };

describe('alertaDeTrabajo', () => {
  it('no avisa con tiempo de sobra', () => {
    expect(alertaDeTrabajo({ ...base, hoy: '2027-03-01' })).toBeNull();
  });

  it('avisa que empieza dentro de los días configurados', () => {
    expect(alertaDeTrabajo({ ...base, hoy: '2027-03-20' })).toEqual({
      alerta: 'por_iniciar',
      dias: 12,
      mes: 4,
    });
    expect(alertaDeTrabajo({ ...base, hoy: '2027-03-17' })?.dias).toBe(15);
    expect(alertaDeTrabajo({ ...base, hoy: '2027-03-16' })).toBeNull();
  });

  it('avisa que debería estar en curso desde que empieza su primer mes', () => {
    expect(alertaDeTrabajo({ ...base, hoy: '2027-04-01' })).toEqual({
      alerta: 'debe_estar_en_curso',
      dias: 0,
      mes: 4,
    });
    expect(alertaDeTrabajo({ ...base, hoy: '2027-05-31' })?.alerta).toBe('debe_estar_en_curso');
  });

  it('avisa el atraso cuando terminó su último mes sin empezar', () => {
    expect(alertaDeTrabajo({ ...base, hoy: '2027-06-01' })).toEqual({
      alerta: 'atrasado',
      dias: 1,
      mes: 5,
    });
  });

  it('un trabajo que ya empezó o terminó, o sin meses, no se alerta', () => {
    for (const estado of ['en_ejecucion', 'ejecutada', 'inicio_por_aprobar', 'cancelada']) {
      expect(alertaDeTrabajo({ ...base, estado, hoy: '2027-08-01' }), estado).toBeNull();
    }
    expect(alertaDeTrabajo({ ...base, meses: [], hoy: '2027-08-01' })).toBeNull();
  });

  it('un trabajo reprogramado también se alerta', () => {
    expect(alertaDeTrabajo({ ...base, estado: 'reprogramada', hoy: '2027-07-01' })?.alerta).toBe(
      'atrasado',
    );
  });
});

describe('alertaDeEnvioDelPlan', () => {
  const plan = { estado: 'aprobado', fechaLimite: '2026-12-15', diasPorVencer: 15 };

  it('avisa que vence pronto y que ya venció', () => {
    expect(alertaDeEnvioDelPlan({ ...plan, hoy: '2026-11-30' })).toEqual({
      alerta: 'por_vencer',
      dias: 15,
    });
    expect(alertaDeEnvioDelPlan({ ...plan, hoy: '2026-12-16' })).toEqual({
      alerta: 'vencido',
      dias: 1,
    });
    expect(alertaDeEnvioDelPlan({ ...plan, hoy: '2026-12-15' })).toEqual({
      alerta: 'por_vencer',
      dias: 0,
    });
  });

  it('no avisa con tiempo, si ya se envió o si no hay fecha límite', () => {
    expect(alertaDeEnvioDelPlan({ ...plan, hoy: '2026-10-01' })).toBeNull();
    expect(alertaDeEnvioDelPlan({ ...plan, estado: 'enviado', hoy: '2027-01-01' })).toBeNull();
    expect(alertaDeEnvioDelPlan({ ...plan, fechaLimite: undefined, hoy: '2027-01-01' })).toBeNull();
  });
});
