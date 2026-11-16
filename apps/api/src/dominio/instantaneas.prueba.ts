import { describe, expect, it } from 'vitest';
import { fotosParaComparar, periodoQueCierra, variacionDe } from './instantaneas.js';

describe('periodoQueCierra', () => {
  it('es el mes anterior al de la fecha', () => {
    expect(periodoQueCierra('2027-03-01')).toBe('2027-02');
    expect(periodoQueCierra('2027-03-31')).toBe('2027-02');
  });

  it('en enero cierra diciembre del año anterior', () => {
    expect(periodoQueCierra('2027-01-01')).toBe('2026-12');
  });
});

describe('fotosParaComparar', () => {
  const foto = (clave: string, corteEl: string, valor: number | null = 1) => ({
    clave,
    corteEl,
    valor,
  });

  it('toma la más reciente de cada indicador y descarta la del mismo día y las futuras', () => {
    const elegidas = fotosParaComparar(
      [
        foto('vencidos', '2027-01-01', 5),
        foto('vencidos', '2027-02-01', 3),
        foto('vencidos', '2027-03-10', 99),
        foto('vencidos', '2027-04-01', 99),
        foto('abiertos', '2027-02-01', 8),
      ],
      '2027-03-10',
    );
    expect(elegidas.get('vencidos')?.valor).toBe(3);
    expect(elegidas.get('abiertos')?.valor).toBe(8);
    expect(elegidas.size).toBe(2);
  });

  it('sin fotos anteriores no hay con qué comparar', () => {
    expect(fotosParaComparar([foto('vencidos', '2027-03-10')], '2027-03-10').size).toBe(0);
  });
});

describe('variacionDe', () => {
  it('resta y redondea a un decimal', () => {
    expect(variacionDe(60, 80)).toBe(-20);
    expect(variacionDe(0.3, 0.1)).toBe(0.2);
  });

  it('sin valor o sin foto no hay variación', () => {
    expect(variacionDe(null, 5)).toBeNull();
    expect(variacionDe(5, null)).toBeNull();
  });
});
