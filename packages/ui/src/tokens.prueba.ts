/* eslint-disable security/detect-non-literal-fs-filename, security/detect-non-literal-regexp -- prueba: lee los CSS del propio repositorio y arma expresiones con nombres de tokens escritos aquí, nunca con datos externos */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Vigila el sistema de diseño (06 §3): los contrastes de los tokens cumplen WCAG AA y el vidrio solo se usa
 * donde corresponde. Si esta prueba falla, un cambio de estilo rompió una regla del diseño, no un detalle.
 */
const carpeta = path.resolve(import.meta.dirname);
const leer = (ruta: string): string => readFileSync(path.resolve(carpeta, ruta), 'utf-8');
const tokens = leer('tokens.css');

/** Valor de un token de color hexadecimal declarado en `tokens.css`. */
function color(nombre: string): string {
  const coincidencia = new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(tokens);
  if (!coincidencia?.[1]) throw new Error(`El token --${nombre} no es un color hexadecimal`);
  return coincidencia[1];
}

function luminancia(hex: string): number {
  const canales = [1, 3, 5].map((inicio) => {
    const valor = Number.parseInt(hex.slice(inicio, inicio + 2), 16) / 255;
    return valor <= 0.03928 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = canales;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste de WCAG entre dos colores. */
function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((claro ?? 0) + 0.05) / ((oscuro ?? 0) + 0.05);
}

const TEXTO_NORMAL = 4.5;
const COMPONENTE = 3;

describe('contraste de los tokens (WCAG 2.2 AA)', () => {
  const superficies = ['surface', 'bg', 'brand-50'];

  it.each(superficies)('el texto principal y el secundario se leen sobre %s', (superficie) => {
    expect(contraste(color('ink'), color(superficie))).toBeGreaterThanOrEqual(TEXTO_NORMAL);
    expect(contraste(color('ink-2'), color(superficie))).toBeGreaterThanOrEqual(TEXTO_NORMAL);
    expect(contraste(color('muted'), color(superficie))).toBeGreaterThanOrEqual(TEXTO_NORMAL);
  });

  it('los enlaces y los botones de marca se leen sobre blanco', () => {
    expect(contraste(color('brand-700'), color('surface'))).toBeGreaterThanOrEqual(TEXTO_NORMAL);
    expect(contraste(color('surface'), color('brand-600'))).toBeGreaterThanOrEqual(TEXTO_NORMAL);
    expect(contraste(color('brand-700'), color('brand-50'))).toBeGreaterThanOrEqual(TEXTO_NORMAL);
  });

  it('los botones de éxito y de peligro sólido llevan texto blanco legible', () => {
    expect(contraste(color('surface'), color('estado-completado-punto'))).toBeGreaterThanOrEqual(
      TEXTO_NORMAL,
    );
    expect(contraste(color('surface'), color('estado-vencido-punto'))).toBeGreaterThanOrEqual(
      TEXTO_NORMAL,
    );
  });

  it.each(['vencido', 'por-vencer', 'en-plazo', 'completado', 'asumido', 'neutro'])(
    'el estado %s se lee: su texto sobre su fondo',
    (estado) => {
      expect(
        contraste(color(`estado-${estado}-texto`), color(`estado-${estado}-fondo`)),
      ).toBeGreaterThanOrEqual(TEXTO_NORMAL);
    },
  );

  it.each(['verde', 'amarillo', 'naranja', 'rojo', 'morado', 'azul'])(
    'el tono de riesgo %s se lee: su texto sobre su fondo',
    (tono) => {
      expect(
        contraste(color(`riesgo-${tono}-texto`), color(`riesgo-${tono}-fondo`)),
      ).toBeGreaterThanOrEqual(TEXTO_NORMAL);
    },
  );

  it.each([
    'estado-vencido-punto',
    'estado-por-vencer-punto',
    'estado-en-plazo-punto',
    'estado-completado-punto',
    'estado-asumido-punto',
    'estado-neutro-punto',
    'riesgo-verde-relleno',
    'riesgo-amarillo-relleno',
    'riesgo-naranja-relleno',
    'riesgo-rojo-relleno',
    'riesgo-morado-relleno',
    'riesgo-azul-relleno',
    'borde-campo',
  ])('el elemento gráfico %s se distingue del blanco (3:1, WCAG 1.4.11)', (token) => {
    expect(contraste(color(token), color('surface'))).toBeGreaterThanOrEqual(COMPONENTE);
  });
});

describe('uso del vidrio', () => {
  const archivos = ['estilos.css', '../../../apps/web/src/estilos.css'];
  /** Elementos que flotan o navegan: los únicos que pueden llevar desenfoque (06 §3). */
  const PERMITIDOS = [
    '.sg-vidrio',
    '.sg-sugerencia',
    '.sg-aviso',
    '.sg-modal',
    '.sg-panel-lateral',
    '.sg-capa',
    '.barra-lateral',
    '.barra-superior',
    '.campana__panel',
    '.dashboard__indicador',
    '.dashboard__nav',
    '.ingreso__panel',
  ];

  /** Selectores de cada regla que declara `backdrop-filter`. */
  function selectoresConDesenfoque(css: string): string[] {
    const sinComentarios = css.replaceAll(/\/\*[\s\S]*?\*\//g, '');
    const resultado: string[] = [];
    for (const regla of sinComentarios.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [, selector = '', cuerpo = ''] = regla;
      if (/backdrop-filter\s*:/.test(cuerpo)) {
        resultado.push(
          ...selector
            .split(',')
            .map((parte) => parte.trim())
            .filter(Boolean),
        );
      }
    }
    return resultado;
  }

  it.each(archivos)('en %s solo desenfocan los elementos flotantes o de navegación', (archivo) => {
    const css = leer(archivo);
    for (const selector of selectoresConDesenfoque(css)) {
      const base = selector.replace(/[:[].*$/, '').replace(/\s.*$/, '');
      expect(PERMITIDOS, `«${selector}» no debería llevar backdrop-filter`).toContain(base);
    }
  });

  it('ninguna zona de trabajo (tabla, campo, tarjeta de contenido) usa desenfoque', () => {
    const todos = archivos.flatMap((archivo) => selectoresConDesenfoque(leer(archivo)));
    for (const prohibido of [
      '.sg-tabla',
      '.sg-entrada',
      '.sg-tarjeta',
      '.sg-campo',
      'tbody',
      'td',
      'th',
    ]) {
      expect(
        todos.some((selector) => selector.includes(prohibido)),
        prohibido,
      ).toBe(false);
    }
  });

  it('cuando se pide menos transparencia o más contraste, el vidrio pasa a ser opaco', () => {
    expect(tokens).toContain(
      '@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)',
    );
    expect(tokens).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\)/);
  });

  /** Opacidad blanca de cada nivel de vidrio. */
  function opacidad(nivel: string): number {
    const coincidencia = new RegExp(
      String.raw`--vidrio-${nivel}-fondo:\s*rgb\(255 255 255 / ([0-9.]+)\)`,
    ).exec(tokens);
    return Number(coincidencia?.[1]);
  }

  /** Color que se ve al poner un blanco de opacidad `alfa` sobre `fondo`. */
  function mezclarConBlanco(alfa: number, fondo: string): string {
    const canales = [1, 3, 5].map((inicio) => {
      const valor = Number.parseInt(fondo.slice(inicio, inicio + 2), 16);
      return Math.round(alfa * 255 + (1 - alfa) * valor)
        .toString(16)
        .padStart(2, '0');
    });
    return `#${canales.join('')}`;
  }

  it.each([
    ['base', 0.5],
    ['elevado', 0.55],
    ['overlay', 0.8],
  ])('el nivel %s no baja de %s de opacidad', (nivel, minimo) => {
    expect(opacidad(nivel)).toBeGreaterThanOrEqual(minimo);
  });

  it.each(['base', 'elevado', 'overlay'])(
    'sobre lo más oscuro del fondo ambiental, el vidrio %s deja leer el texto (AA)',
    (nivel) => {
      const visto = mezclarConBlanco(opacidad(nivel), color('ambiente-peor-caso'));
      for (const texto of ['ink', 'ink-2', 'muted', 'brand-900']) {
        expect(
          contraste(color(texto), visto),
          `${texto} sobre vidrio ${nivel}`,
        ).toBeGreaterThanOrEqual(TEXTO_NORMAL);
      }
    },
  );
});

describe('valores sueltos fuera de los tokens', () => {
  it.each(['estilos.css', '../../../apps/web/src/estilos.css'])(
    '%s no escribe colores literales: salen de tokens.css',
    (archivo) => {
      const css = leer(archivo).replaceAll(/\/\*[\s\S]*?\*\//g, '');
      const hexadecimales = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
      const funciones = css.match(/\brgba?\(/g) ?? [];
      expect([...hexadecimales, ...funciones]).toEqual([]);
    },
  );
});
