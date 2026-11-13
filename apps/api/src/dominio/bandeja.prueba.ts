import type { ItemBandeja } from '@sigaud/shared';
import { describe, expect, it } from 'vitest';
import { ordenarBandeja, tonoDeFecha } from './bandeja.js';

describe('tonoDeFecha', () => {
  it('sin fecha no hay urgencia', () => {
    expect(tonoDeFecha(null, '2027-03-10', 15)).toBe('neutro');
  });

  it('una fecha pasada está vencida; hoy y los próximos 15 días, por vencer; después, en plazo', () => {
    expect(tonoDeFecha('2027-03-09', '2027-03-10', 15)).toBe('vencido');
    expect(tonoDeFecha('2027-03-10', '2027-03-10', 15)).toBe('por_vencer');
    expect(tonoDeFecha('2027-03-25', '2027-03-10', 15)).toBe('por_vencer');
    expect(tonoDeFecha('2027-03-26', '2027-03-10', 15)).toBe('en_plazo');
  });
});

const item = (id: string, tono: ItemBandeja['tono'], fecha: string | null): ItemBandeja => ({
  id,
  tipo: 'plan_por_aprobar',
  referencia: id,
  descripcion: id,
  fecha,
  tono,
  enlace: `/hallazgos/${id}`,
});

describe('ordenarBandeja', () => {
  it('primero lo vencido, luego por vencer, en plazo y sin plazo; dentro de cada grupo, la fecha más cercana', () => {
    const orden = ordenarBandeja([
      item('d', 'neutro', null),
      item('c', 'en_plazo', '2027-06-01'),
      item('b2', 'por_vencer', '2027-03-20'),
      item('b1', 'por_vencer', '2027-03-12'),
      item('a', 'vencido', '2027-03-01'),
    ]);
    expect(orden.map((fila) => fila.id)).toEqual(['a', 'b1', 'b2', 'c', 'd']);
  });

  it('a igual tono y fecha, ordena por código y no altera la lista original', () => {
    const original = [item('z', 'neutro', null), item('a', 'neutro', null)];
    expect(ordenarBandeja(original).map((fila) => fila.id)).toEqual(['a', 'z']);
    expect(original.map((fila) => fila.id)).toEqual(['z', 'a']);
  });

  it('dentro de un mismo tono, un pendiente con fecha va antes que uno sin ella', () => {
    const orden = ordenarBandeja([
      item('b', 'en_plazo', null),
      item('a', 'en_plazo', '2027-05-01'),
    ]);
    expect(orden.map((fila) => fila.id)).toEqual(['a', 'b']);
  });
});
