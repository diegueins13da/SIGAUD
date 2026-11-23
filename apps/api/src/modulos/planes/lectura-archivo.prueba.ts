import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import {
  ArchivoNoLegible,
  leerArchivoDeImportacion,
  leerCsv,
  plantillaActividadesCsv,
} from './lectura-archivo.js';

describe('leerCsv', () => {
  it('detecta el separador, entiende las comillas y los saltos de línea dentro de ellas', () => {
    const texto =
      '﻿Código;Trabajo;Periodo\r\nU1;"Crédito; con ""comillas""";Mar–may\r\nU2;"Dos\nlíneas";Jun\r\n';
    expect(leerCsv(texto)).toEqual([
      ['Código', 'Trabajo', 'Periodo'],
      ['U1', 'Crédito; con "comillas"', 'Mar–may'],
      ['U2', 'Dos\nlíneas', 'Jun'],
    ]);
  });

  it('también lee la coma y la tabulación', () => {
    expect(leerCsv('a,b,c\n1,2,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
    expect(leerCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('leerArchivoDeImportacion', () => {
  it('un CSV se lee como una hoja y sus números como números', async () => {
    const hojas = await leerArchivoDeImportacion(
      Buffer.from('Código;Trabajo;Periodo;JA (h)\nU1;Crédito;Mar;120,5\n'),
      'trabajos.csv',
    );
    expect(hojas).toHaveLength(1);
    expect(hojas[0]?.filas[1]).toEqual(['U1', 'Crédito', 'Mar', 120.5]);
  });

  it('un Excel se lee por su contenido: fórmulas con su resultado y texto enriquecido', async () => {
    const libro = new ExcelJS.Workbook();
    const hoja = libro.addWorksheet('Datos');
    hoja.addRow(['Código', 'Trabajo']);
    hoja.addRow(['U1', { richText: [{ text: 'Cré' }, { text: 'dito' }] }]);
    hoja.addRow([{ formula: '1+1', result: 2 }, 'Suma']);
    const contenido = Buffer.from(await libro.xlsx.writeBuffer());
    const hojas = await leerArchivoDeImportacion(contenido, 'cualquier-nombre.dat');
    expect(hojas[0]?.nombre).toBe('Datos');
    expect(hojas[0]?.filas).toEqual([
      ['Código', 'Trabajo'],
      ['U1', 'Crédito'],
      [2, 'Suma'],
    ]);
  });

  it('rechaza lo que no es Excel ni CSV', async () => {
    await expect(
      leerArchivoDeImportacion(Buffer.from('no soy excel'), 'x.xlsx'),
    ).rejects.toBeInstanceOf(ArchivoNoLegible);
    await expect(leerArchivoDeImportacion(Buffer.from('hola'), 'foto.png')).rejects.toBeInstanceOf(
      ArchivoNoLegible,
    );
    await expect(
      leerArchivoDeImportacion(Buffer.from([0x61, 0x00, 0x62]), 'x.csv'),
    ).rejects.toBeInstanceOf(ArchivoNoLegible);
  });
});

describe('plantillaActividadesCsv', () => {
  it('trae una columna de horas por integrante, lista para volver a importarse', async () => {
    const plantilla = plantillaActividadesCsv(['JA', 'A1']);
    expect(plantilla).toBe('﻿Código;Trabajo;Objetivo;Periodo;JA (h);A1 (h)\r\n');
    const hojas = await leerArchivoDeImportacion(Buffer.from(plantilla), 'plantilla.csv');
    expect(hojas[0]?.filas[0]).toEqual([
      'Código',
      'Trabajo',
      'Objetivo',
      'Periodo',
      'JA (h)',
      'A1 (h)',
    ]);
  });
});
