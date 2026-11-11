import { describe, expect, it } from 'vitest';
import {
  calcularCapacidad,
  calcularCarga,
  redondearADecena,
  type HorasAdicionalesIntegrante,
  type HorasDeActividad,
  type IntegranteParaCarga,
} from './capacidad-plan.js';

/** Supuestos del Excel de ejemplo (hoja «Recursos»). */
const SUPUESTOS_2027 = {
  personas: 4,
  diasLaborables: 234,
  horasPorDia: 8,
  horasCapacitacion: 80,
  porcentajeAdministracion: 10,
  porcentajeReserva: 10,
};

describe('redondearADecena (igual a REDONDEAR(x;-1) del Excel)', () => {
  it('redondea a la decena más cercana', () => {
    expect(redondearADecena(748.8)).toBe(750);
    expect(redondearADecena(744)).toBe(740);
    expect(redondearADecena(0)).toBe(0);
  });

  it('los empates van hacia el número mayor', () => {
    expect(redondearADecena(745)).toBe(750);
    expect(redondearADecena(5)).toBe(10);
    expect(redondearADecena(-5)).toBe(-10);
    expect(redondearADecena(-748.8)).toBe(-750);
  });
});

describe('calcularCapacidad', () => {
  it('reproduce el Excel de ejemplo: 7 488 − 320 − 750 − 750 = 5 668 horas', () => {
    expect(calcularCapacidad(SUPUESTOS_2027)).toEqual({
      bruta: 7488,
      capacitacion: 320,
      administracion: 750,
      reserva: 750,
      disponibles: 5668,
      porPersona: 1417,
    });
  });

  it('la capacitación es por persona', () => {
    expect(calcularCapacidad({ ...SUPUESTOS_2027, personas: 2 }).capacitacion).toBe(160);
  });

  it('sin personas no divide entre cero', () => {
    const capacidad = calcularCapacidad({ ...SUPUESTOS_2027, personas: 0 });
    expect(capacidad.bruta).toBe(0);
    expect(capacidad.porPersona).toBe(0);
  });

  it('los porcentajes se aplican sobre la capacidad bruta, no sobre lo que queda', () => {
    const capacidad = calcularCapacidad({
      ...SUPUESTOS_2027,
      porcentajeAdministracion: 20,
      porcentajeReserva: 0,
    });
    expect(capacidad.administracion).toBe(1500);
    expect(capacidad.reserva).toBe(0);
    expect(capacidad.disponibles).toBe(7488 - 320 - 1500);
  });
});

describe('calcularCarga (hoja «Carga por persona» del Excel)', () => {
  const equipo: IntegranteParaCarga[] = [
    { id: 'ja', codigo: 'JA', nombre: 'Jefe de auditoría' },
    { id: 'a1', codigo: 'A1', nombre: 'Auditor 1' },
    { id: 'a2', codigo: 'A2', nombre: 'Auditor 2' },
    { id: 'ai', codigo: 'AI', nombre: 'Auditor informático' },
  ];
  const riesgo = (integranteId: string, horas: number): HorasDeActividad => ({
    integranteId,
    tipoActividad: 'basada_en_riesgo',
    horas,
  });
  const normativa = (integranteId: string, horas: number): HorasDeActividad => ({
    integranteId,
    tipoActividad: 'normativa',
    horas,
  });
  const horasActividades = [
    riesgo('ja', 620),
    riesgo('a1', 1040),
    riesgo('a2', 1140),
    riesgo('ai', 600),
    normativa('ja', 250),
    normativa('a1', 300),
    normativa('a2', 200),
    normativa('ai', 500),
  ];
  const adicionales: HorasAdicionalesIntegrante[] = [
    { integranteId: 'ja', seguimiento: 100, informes: 448 },
    { integranteId: 'a1', seguimiento: 77, informes: 0 },
    { integranteId: 'a2', seguimiento: 77, informes: 0 },
    { integranteId: 'ai', seguimiento: 316, informes: 0 },
  ];
  const carga = calcularCarga(
    calcularCapacidad(SUPUESTOS_2027),
    equipo,
    horasActividades,
    adicionales,
  );

  it('cada persona suma auditorías, normativo, seguimiento e informes y se compara con 1 417 h', () => {
    expect(carga.integrantes.map((p) => [p.codigo, p.total, p.diferencia])).toEqual([
      ['JA', 1418, 1],
      ['A1', 1417, 0],
      ['A2', 1417, 0],
      ['AI', 1416, -1],
    ]);
    expect(carga.integrantes[0]?.porDestino).toMatchObject({
      basada_en_riesgo: 620,
      normativa: 250,
      seguimiento: 100,
      informes: 448,
    });
  });

  it('el uso por destino coincide con el Excel y cierra en 0 contra lo disponible', () => {
    expect(carga.uso.map((u) => [u.destino, u.horas])).toEqual([
      ['basada_en_riesgo', 3400],
      ['normativa', 1250],
      ['continua', 0],
      ['solicitud_direccion', 0],
      ['seguimiento', 570],
      ['informes', 448],
    ]);
    expect(carga.uso[0]?.fraccionDisponible).toBeCloseTo(0.59986, 5);
    expect(carga.totalAsignado).toBe(5668);
    expect(carga.diferenciaConDisponibles).toBe(0);
  });

  it('las solicitudes de la dirección y las actividades continuas tienen su propio destino', () => {
    const resultado = calcularCarga(
      calcularCapacidad(SUPUESTOS_2027),
      equipo,
      [
        { integranteId: 'a1', tipoActividad: 'solicitud_direccion', horas: 40 },
        { integranteId: 'a1', tipoActividad: 'continua', horas: 10 },
      ],
      [],
    );
    expect(resultado.uso.find((u) => u.destino === 'solicitud_direccion')?.horas).toBe(40);
    expect(resultado.uso.find((u) => u.destino === 'continua')?.horas).toBe(10);
    expect(resultado.diferenciaConDisponibles).toBe(5668 - 50);
  });

  it('ignora las horas de quien no está en la lista y un tipo desconocido', () => {
    const resultado = calcularCarga(
      calcularCapacidad(SUPUESTOS_2027),
      equipo,
      [
        { integranteId: 'otro', tipoActividad: 'normativa', horas: 99 },
        { integranteId: 'a1', tipoActividad: 'inventado', horas: 99 },
      ],
      [{ integranteId: 'otro', seguimiento: 5, informes: 5 }],
    );
    expect(resultado.totalAsignado).toBe(0);
  });

  it('con 0 horas disponibles las fracciones son 0, no infinito', () => {
    const resultado = calcularCarga(
      calcularCapacidad({ ...SUPUESTOS_2027, personas: 0 }),
      [],
      [],
      [],
    );
    expect(resultado.uso.every((u) => u.fraccionDisponible === 0)).toBe(true);
  });
});
