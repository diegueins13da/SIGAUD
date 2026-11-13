import { describe, expect, it } from 'vitest';
import { armarCorreoHtml, escaparHtml, rellenarPlantilla } from './plantilla-correo.js';

describe('escaparHtml', () => {
  it('neutraliza el marcado y las comillas', () => {
    expect(escaparHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
    );
  });
});

describe('rellenarPlantilla', () => {
  it('reemplaza cada marcador, también si se repite', () => {
    expect(
      rellenarPlantilla('Informe {codigo}: faltan {dias} días ({codigo})', {
        codigo: 'INF2027-1',
        dias: 15,
      }),
    ).toBe('Informe INF2027-1: faltan 15 días (INF2027-1)');
  });

  it('deja a la vista un marcador sin valor', () => {
    expect(rellenarPlantilla('Hola {nombre}, tiene {otro}', { nombre: 'Ana' })).toBe(
      'Hola Ana, tiene {otro}',
    );
  });

  it('un valor con apariencia de marcador no se vuelve a interpretar', () => {
    expect(rellenarPlantilla('Dice: {texto}', { texto: '{codigo}', codigo: 'X' })).toBe(
      'Dice: {codigo}',
    );
  });
});

describe('armarCorreoHtml', () => {
  const base = {
    organizacion: 'COAC Horizonte Andino Ltda.',
    titulo: 'Informe INF2027-1: presente su plan de acción',
    parrafos: ['Se emitió el informe.', 'Tiene hallazgos a su cargo.'],
  };

  it('declara el idioma, un título de primer nivel y el nombre de la cooperativa', () => {
    const html = armarCorreoHtml(base);
    expect(html).toContain('<html lang="es">');
    expect(html.match(/<h1 /g)).toHaveLength(1);
    expect(html).toContain('<title>Informe INF2027-1: presente su plan de acción</title>');
    expect(html).toContain('COAC Horizonte Andino Ltda.');
    expect(html).toContain('Se emitió el informe.');
    expect(html).toContain('No responda a este correo');
  });

  it('el botón lleva texto descriptivo y la dirección también va escrita', () => {
    const html = armarCorreoHtml({
      ...base,
      enlace: {
        texto: 'Responder los hallazgos',
        url: 'https://auditoria.coac.test/mis-hallazgos',
      },
    });
    expect(html).toContain('>Responder los hallazgos</a>');
    expect(
      html.match(/https:\/\/auditoria\.coac\.test\/mis-hallazgos/g)?.length,
    ).toBeGreaterThanOrEqual(2);
    expect(html).toContain('Si el botón no funciona');
  });

  it('no inyecta marcado desde el título, los párrafos ni la cooperativa', () => {
    const html = armarCorreoHtml({
      organizacion: '<b>Coop</b>',
      titulo: '<img src=x onerror=alert(1)>',
      parrafos: ['<script>alert(1)</script>'],
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>Coop</b>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('solo enlaza direcciones http o https', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'no es una dirección']) {
      const html = armarCorreoHtml({ ...base, enlace: { texto: 'Abrir', url } });
      expect(html, url).not.toContain('<a href');
      expect(html, url).not.toContain('Si el botón no funciona');
    }
  });
});
