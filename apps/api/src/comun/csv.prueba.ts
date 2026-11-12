import { describe, expect, it } from 'vitest';
import { celdaCsv, tablaACsv } from './csv.js';

describe('celdaCsv', () => {
  it('entrecomilla y duplica las comillas', () => {
    expect(celdaCsv('dijo "hola", y siguió')).toBe('"dijo ""hola"", y siguió"');
    expect(celdaCsv(null)).toBe('""');
  });

  it('neutraliza las fórmulas de Excel', () => {
    for (const peligrosa of ['=SUMA(A1)', '+1', '-2', '@cmd', '\tx']) {
      expect(celdaCsv(peligrosa), peligrosa).toBe(`"'${peligrosa}"`);
    }
  });
});

describe('tablaACsv', () => {
  it('antepone la marca UTF-8 y separa las líneas con CRLF', () => {
    const csv = tablaACsv(['A', 'B'], [['1', 'ñandú']]);
    expect(csv.startsWith(String.fromCodePoint(0xfeff))).toBe(true);
    expect(csv.slice(1)).toBe('"A","B"\r\n"1","ñandú"\r\n');
  });
});
