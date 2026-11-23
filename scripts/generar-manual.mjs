// Arma el manual de usuario como un solo archivo HTML autocontenido (con las capturas incrustadas) a partir de los
// capítulos en Markdown de md/manual/. No usa ninguna librería: el Markdown del manual usa un subconjunto pequeño
// (títulos, párrafos, listas, tablas, citas, código, enlaces e imágenes) y este convertidor lo cubre.
//
//   npm run manual            → md/manual/Manual_de_usuario_SIGAUD.html
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = path.join(raiz, 'md', 'manual');
const salida = path.join(carpeta, 'Manual_de_usuario_SIGAUD.html');

const escapar = (texto) =>
  texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const imagenes = new Map();
function imagenEnLinea(ruta) {
  if (!imagenes.has(ruta)) {
    const datos = readFileSync(path.join(carpeta, ruta));
    imagenes.set(ruta, `data:image/webp;base64,${datos.toString('base64')}`);
  }
  return imagenes.get(ruta);
}

/** Identificador de ancla de un título, igual para el índice y para los enlaces entre capítulos. */
const ancla = (texto) =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');

const CAPITULO_DE_ARCHIVO = new Map();

function enLinea(texto) {
  const codigos = [];
  let t = texto.replaceAll(/`([^`]+)`/g, (_, c) => {
    codigos.push(c);
    return `${String(codigos.length - 1)}`;
  });
  t = escapar(t);
  t = t.replaceAll(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    (_, alt, ruta) =>
      `<figure><img alt="${alt}" src="${imagenEnLinea(ruta)}"><figcaption>${alt}</figcaption></figure>`,
  );
  t = t.replaceAll(/\[([^\]]+)\]\(([^)]+)\)/g, (_, etiqueta, destino) => {
    const archivo = destino.split('#')[0];
    const capitulo = CAPITULO_DE_ARCHIVO.get(archivo);
    return `<a href="${capitulo ? `#${capitulo}` : destino}">${etiqueta}</a>`;
  });
  t = t.replaceAll(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replaceAll(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>');
  return t.replaceAll(/(\d+)/g, (_, i) => `<code>${escapar(codigos[Number(i)])}</code>`);
}

function celdas(linea) {
  return linea
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replaceAll('\\|', '|'));
}

function convertir(markdown, idCapitulo) {
  const lineas = markdown.replaceAll('\r\n', '\n').split('\n');
  const html = [];
  let i = 0;
  const parrafo = [];
  const cerrarParrafo = () => {
    if (parrafo.length > 0) html.push(`<p>${enLinea(parrafo.join(' '))}</p>`);
    parrafo.length = 0;
  };
  while (i < lineas.length) {
    const linea = lineas[i];
    if (linea.startsWith('```')) {
      cerrarParrafo();
      const bloque = [];
      i += 1;
      while (i < lineas.length && !lineas[i].startsWith('```')) bloque.push(lineas[i++]);
      i += 1;
      html.push(`<pre>${escapar(bloque.join('\n'))}</pre>`);
      continue;
    }
    if (linea.trim() === '') {
      cerrarParrafo();
      i += 1;
      continue;
    }
    if (/^---+$/.test(linea.trim())) {
      cerrarParrafo();
      html.push('<hr>');
      i += 1;
      continue;
    }
    const titulo = /^(#{1,4})\s+(.*)$/.exec(linea);
    if (titulo) {
      cerrarParrafo();
      const nivel = titulo[1].length;
      const idTitulo = nivel === 1 ? idCapitulo : `${idCapitulo}-${ancla(titulo[2])}`;
      html.push(`<h${String(nivel)} id="${idTitulo}">${enLinea(titulo[2])}</h${String(nivel)}>`);
      i += 1;
      continue;
    }
    if (linea.startsWith('>')) {
      cerrarParrafo();
      const cita = [];
      while (i < lineas.length && lineas[i].startsWith('>'))
        cita.push(lineas[i++].replace(/^>\s?/, ''));
      html.push(`<blockquote>${convertir(cita.join('\n'), idCapitulo)}</blockquote>`);
      continue;
    }
    if (
      linea.startsWith('|') &&
      lineas[i + 1]?.startsWith('|') &&
      /^\|[\s:|-]+\|$/.test(lineas[i + 1])
    ) {
      cerrarParrafo();
      const cabecera = celdas(linea);
      i += 2;
      const filas = [];
      while (i < lineas.length && lineas[i].startsWith('|')) filas.push(celdas(lineas[i++]));
      html.push(
        `<table><thead><tr>${cabecera.map((c) => `<th>${enLinea(c)}</th>`).join('')}</tr></thead><tbody>${filas
          .map((f) => `<tr>${f.map((c) => `<td>${enLinea(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
      );
      continue;
    }
    if (/^(\s*)([-*]|\d+\.)\s+/.test(linea)) {
      cerrarParrafo();
      const elementos = [];
      const ordenada = /^\s*\d+\./.test(linea);
      // Una lista numerada interrumpida por una imagen sigue su cuenta: se conserva el número con que empieza.
      const inicio = ordenada ? Number(/^\s*(\d+)\./.exec(linea)?.[1] ?? 1) : 1;
      while (
        i < lineas.length &&
        (/^(\s*)([-*]|\d+\.)\s+/.test(lineas[i]) || /^\s{2,}\S/.test(lineas[i]))
      ) {
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lineas[i]);
        if (m && m[1].length === 0) {
          elementos.push({ texto: m[3], hijos: [] });
        } else if (m && elementos.length > 0) {
          elementos.at(-1).hijos.push(m[3]);
        } else if (elementos.length > 0) {
          elementos.at(-1).texto += ` ${lineas[i].trim()}`;
        }
        i += 1;
      }
      const etiqueta = ordenada ? 'ol' : 'ul';
      html.push(
        `<${etiqueta}${ordenada && inicio !== 1 ? ` start="${String(inicio)}"` : ''}>${elementos
          .map(
            (e) =>
              `<li>${enLinea(e.texto)}${e.hijos.length > 0 ? `<ul>${e.hijos.map((h) => `<li>${enLinea(h)}</li>`).join('')}</ul>` : ''}</li>`,
          )
          .join('')}</${etiqueta}>`,
      );
      continue;
    }
    parrafo.push(linea.trim());
    i += 1;
  }
  cerrarParrafo();
  return html.join('\n');
}

const archivos = readdirSync(carpeta)
  .filter((f) => /^\d\d_.*\.md$/.test(f))
  .sort();
for (const archivo of archivos) CAPITULO_DE_ARCHIVO.set(archivo, `cap-${archivo.slice(0, 2)}`);

const portada = `<section class="portada"><h1>Manual de usuario</h1><p class="subtitulo">SIGAUD · Sistema de Seguimiento de Auditoría</p><p>Cooperativas de ahorro y crédito</p><p class="nota">Las pantallas son de la cooperativa ficticia «COAC Horizonte Andino Ltda.»; las personas que aparecen son inventadas.</p></section>`;

const indice = `<nav class="indice"><h2>Contenido</h2><ol>${archivos
  .map((a) => {
    const titulo = /^#\s+(.*)$/m.exec(readFileSync(path.join(carpeta, a), 'utf-8'))?.[1] ?? a;
    return `<li><a href="#cap-${a.slice(0, 2)}">${escapar(titulo.replace(/^Capítulo \d+ · /, ''))}</a></li>`;
  })
  .join('')}</ol></nav>`;

const capitulos = archivos
  .map(
    (a) =>
      `<article class="capitulo">${convertir(readFileSync(path.join(carpeta, a), 'utf-8'), `cap-${a.slice(0, 2)}`)}</article>`,
  )
  .join('\n');

const estilos = `
:root { color-scheme: light; --tinta:#1c2b2b; --marca:#0f766e; --suave:#f2f6f6; --borde:#d4dede; }
* { box-sizing: border-box; }
body { margin:0; font: 15px/1.55 "Segoe UI", system-ui, sans-serif; color:var(--tinta); background:#fff; }
main { max-width: 900px; margin: 0 auto; padding: 24px 28px 80px; }
h1,h2,h3,h4 { line-height:1.25; color:#0b3d3a; }
h1 { font-size: 28px; border-bottom: 3px solid var(--marca); padding-bottom: 8px; margin-top: 0; }
h2 { font-size: 21px; margin-top: 34px; border-bottom: 1px solid var(--borde); padding-bottom: 4px; }
h3 { font-size: 17px; margin-top: 24px; } h4 { font-size: 15px; }
a { color: var(--marca); }
code { background: var(--suave); border:1px solid var(--borde); border-radius:4px; padding:0 4px; font: 13px Consolas, monospace; }
pre { background: var(--suave); border:1px solid var(--borde); border-radius:8px; padding:12px 14px; overflow:auto; font: 12.5px/1.45 Consolas, monospace; white-space: pre; }
blockquote { margin: 14px 0; padding: 8px 16px; border-left: 4px solid var(--marca); background: #eef7f6; border-radius: 0 8px 8px 0; }
blockquote p { margin: 6px 0; }
table { width:100%; border-collapse: collapse; margin: 12px 0; font-size: 13.5px; }
th, td { border:1px solid var(--borde); padding:6px 9px; text-align:left; vertical-align: top; }
th { background: var(--suave); }
figure { margin: 16px 0; text-align:center; }
img { max-width:100%; border:1px solid var(--borde); border-radius:10px; box-shadow: 0 2px 10px rgb(0 0 0 / 10%); }
figcaption { font-size: 12.5px; color:#5b6b6b; margin-top:6px; }
hr { border:0; border-top:1px solid var(--borde); margin: 26px 0; }
.portada { text-align:center; padding: 120px 0 80px; page-break-after: always; }
.portada h1 { font-size: 44px; border:0; }
.portada .subtitulo { font-size: 20px; color: var(--marca); }
.portada .nota { margin-top: 60px; font-size: 13px; color:#5b6b6b; }
.indice { page-break-after: always; } .indice ol { font-size: 16px; line-height: 2; }
.capitulo { page-break-before: always; }
@media print { main { max-width:none; padding:0; } a { color:inherit; text-decoration:none; } img { box-shadow:none; max-height: 640px; } tr, figure, blockquote { break-inside: avoid; } h1,h2,h3 { break-after: avoid; } }
`;

writeFileSync(
  salida,
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Manual de usuario · SIGAUD</title><style>${estilos}</style></head><body><main>${portada}${indice}${capitulos}</main></body></html>`,
);
console.log(
  `Manual generado: ${path.relative(raiz, salida)} (${String(archivos.length)} capítulos, ${String(imagenes.size)} imágenes)`,
);
