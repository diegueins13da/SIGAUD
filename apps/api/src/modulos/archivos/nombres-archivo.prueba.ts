import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extensionPermitida,
  nombreConNumero,
  nombreDeCarpeta,
  nombreSeguro,
  rutaDentroDeRaiz,
  tipoMimeDe,
} from './nombres-archivo.js';

describe('extensionPermitida y tipoMimeDe', () => {
  it('acepta los documentos de oficina, PDF e imágenes, sin importar mayúsculas', () => {
    for (const nombre of ['a.pdf', 'B.DOCX', 'c.xlsx', 'd.PNG', 'e.msg']) {
      expect(extensionPermitida(nombre), nombre).toBe(true);
    }
  });

  it('rechaza ejecutables, scripts y archivos sin extensión', () => {
    for (const nombre of ['a.exe', 'b.bat', 'c.js', 'd.ps1', 'e.html', 'sin_extension', '.pdf']) {
      expect(extensionPermitida(nombre), nombre).toBe(false);
    }
  });

  it('la lista permitida puede venir de la configuración', () => {
    expect(extensionPermitida('a.pdf', ['docx'])).toBe(false);
    expect(extensionPermitida('a.docx', ['docx'])).toBe(true);
  });

  it('el tipo MIME sale de la extensión, no de lo que diga el cliente', () => {
    expect(tipoMimeDe('Informe.PDF')).toBe('application/pdf');
    expect(tipoMimeDe('x.desconocida')).toBe('application/octet-stream');
  });
});

describe('nombreSeguro', () => {
  it('quita las carpetas del nombre', () => {
    expect(nombreSeguro('..\\..\\Windows\\sistema.pdf')).toBe('sistema.pdf');
    expect(nombreSeguro('/etc/passwd.txt')).toBe('passwd.txt');
  });

  it('reemplaza los caracteres prohibidos y los de control', () => {
    expect(nombreSeguro('a<b>c:d"e|f?g*h.pdf')).toBe('a_b_c_d_e_f_g_h.pdf');
    expect(nombreSeguro('a\u0000b\u001f.pdf')).toBe('a_b_.pdf');
  });

  it('quita los puntos y espacios del final y evita los nombres reservados de Windows', () => {
    expect(nombreSeguro('informe.pdf. . ')).toBe('informe.pdf');
    expect(nombreSeguro('CON.txt')).toBe('_CON.txt');
    expect(nombreSeguro('...')).toBe('archivo');
  });

  it('conserva las tildes y la ñ', () => {
    expect(nombreSeguro('Acta de reunión año 2026.docx')).toBe('Acta de reunión año 2026.docx');
  });

  it('acota la longitud y conserva la extensión', () => {
    const resultado = nombreSeguro(`${'a'.repeat(400)}.xlsx`);
    expect(resultado.length).toBeLessThanOrEqual(150);
    expect(resultado.endsWith('.xlsx')).toBe(true);
  });
});

describe('nombreDeCarpeta', () => {
  it('un código normal queda igual', () => {
    expect(nombreDeCarpeta('INF2026-3')).toBe('INF2026-3');
  });

  it('un código con separadores de ruta no sale de su carpeta', () => {
    expect(nombreDeCarpeta('../INF/2026\\3')).toBe('_INF_2026_3');
    expect(nombreDeCarpeta('..')).toBe('_');
  });
});

describe('nombreConNumero', () => {
  it('numera a partir del segundo', () => {
    expect(nombreConNumero('informe.pdf', 1)).toBe('informe.pdf');
    expect(nombreConNumero('informe.pdf', 2)).toBe('informe (2).pdf');
    expect(nombreConNumero('sin-extension', 3)).toBe('sin-extension (3)');
  });
});

describe('rutaDentroDeRaiz', () => {
  const raiz = path.resolve('almacen');

  it('une la raíz con una ruta relativa', () => {
    expect(rutaDentroDeRaiz(raiz, '2026/INF2026-1/a.pdf')).toBe(
      path.resolve(raiz, '2026', 'INF2026-1', 'a.pdf'),
    );
  });

  it('rechaza las rutas que salen de la raíz', () => {
    expect(() => rutaDentroDeRaiz(raiz, '../otra/a.pdf')).toThrow();
    expect(() => rutaDentroDeRaiz(raiz, '2026/../../a.pdf')).toThrow();
    expect(() => rutaDentroDeRaiz(raiz, path.resolve('fuera', 'a.pdf'))).toThrow();
  });

  it('una carpeta vecina con el mismo prefijo tampoco cuenta como dentro', () => {
    expect(() => rutaDentroDeRaiz(raiz, '../almacen-otro/a.pdf')).toThrow();
  });
});
