// Automatiza el navegador instalado (Edge o Chrome) por el protocolo de depuración, sin instalar nada, para sacar
// las capturas reales del manual de usuario (T-708). Solo usa módulos de Node.js 22 (`WebSocket` y `fetch` globales).
/* global fetch */
import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

const CANDIDATOS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

const pausa = (ms) => esperar(ms);

export async function abrirNavegador({
  ancho = 1366,
  alto = 860,
  // Un puerto distinto en cada ejecución: así nunca se conecta a un navegador que quedó de una corrida anterior.
  puerto = 9300 + Math.floor(Math.random() * 600),
} = {}) {
  const ejecutable = CANDIDATOS.find((ruta) => existsSync(ruta));
  if (!ejecutable) throw new Error('No se encontró Edge ni Chrome');
  const perfil = mkdtempSync(path.join(tmpdir(), 'sigaud-capturas-'));
  const proceso = spawn(
    ejecutable,
    [
      '--headless=new',
      `--remote-debugging-port=${String(puerto)}`,
      `--user-data-dir=${perfil}`,
      `--window-size=${String(ancho)},${String(alto)}`,
      '--hide-scrollbars',
      '--no-first-run',
      '--disable-extensions',
      '--lang=es-EC',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let pestanas;
  for (let intento = 0; intento < 50; intento++) {
    try {
      pestanas = await (await fetch(`http://127.0.0.1:${String(puerto)}/json/list`)).json();
      if (pestanas.length > 0) break;
    } catch {
      /* el navegador todavía arranca */
    }
    await pausa(200);
  }
  const pagina = pestanas?.find((p) => p.type === 'page');
  if (!pagina) throw new Error('El navegador no abrió una página');
  const socket = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((resolver, rechazar) => {
    socket.addEventListener('open', resolver, { once: true });
    socket.addEventListener('error', rechazar, { once: true });
  });
  let numero = 0;
  const esperando = new Map();
  socket.addEventListener('message', (evento) => {
    const mensaje = JSON.parse(String(evento.data));
    const pendiente = mensaje.id === undefined ? undefined : esperando.get(mensaje.id);
    if (!pendiente) return;
    esperando.delete(mensaje.id);
    if (mensaje.error) pendiente.rechazar(new Error(mensaje.error.message));
    else pendiente.resolver(mensaje.result);
  });
  const enviar = (metodo, parametros = {}) =>
    new Promise((resolver, rechazar) => {
      numero += 1;
      esperando.set(numero, { resolver, rechazar });
      socket.send(JSON.stringify({ id: numero, method: metodo, params: parametros }));
    });

  await enviar('Page.enable');
  await enviar('Runtime.enable');
  await enviar('Emulation.setDeviceMetricsOverride', {
    width: ancho,
    height: alto,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await enviar('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'light' }],
  });

  /** Ejecuta código en la página y devuelve su resultado. */
  async function evaluar(expresion) {
    const resultado = await enviar('Runtime.evaluate', {
      expression: expresion,
      awaitPromise: true,
      returnByValue: true,
    });
    if (resultado.exceptionDetails) {
      throw new Error(resultado.exceptionDetails.exception?.description ?? 'Error en la página');
    }
    return resultado.result.value;
  }

  const pagina_ = {
    evaluar,
    async ir(url) {
      await enviar('Page.navigate', { url });
      await pausa(900);
      await this.esperarCarga();
    },
    async esperarCarga() {
      for (let i = 0; i < 60; i++) {
        if ((await evaluar('document.readyState')) === 'complete') return;
        await pausa(150);
      }
    },
    async esperarTexto(texto, tiempoMs = 12_000) {
      const limite = Date.now() + tiempoMs;
      while (Date.now() < limite) {
        const hay = await evaluar(
          `document.body.innerText.toLowerCase().includes(${JSON.stringify(texto.toLowerCase())})`,
        );
        if (hay) return;
        await pausa(200);
      }
      throw new Error(`No apareció el texto «${texto}» en ${await evaluar('location.pathname')}`);
    },
    /** Pulsa el primer botón, enlace o pestaña cuyo texto (o etiqueta accesible) coincide. */
    async pulsar(texto, { exacto = false, dentroDe = 'body' } = {}) {
      const intentar = () =>
        evaluar(`(() => {
        const t = ${JSON.stringify(texto.toLowerCase())};
        const raiz = document.querySelector(${JSON.stringify(dentroDe)}) ?? document.body;
        const elementos = [...raiz.querySelectorAll('button, a, [role=tab], [role=button], summary, label')];
        const nombre = (e) => ((e.getAttribute('aria-label') ?? '') + ' ' + e.textContent).replace(/\\s+/g, ' ').trim().toLowerCase();
        const visible = (e) => e.getClientRects().length > 0;
        const objetivo = elementos.find((e) => visible(e) && (${exacto ? 'nombre(e).trim() === t || (e.textContent ?? "").trim().toLowerCase() === t' : 'nombre(e).includes(t)'}));
        if (!objetivo) return false;
        objetivo.scrollIntoView({ block: 'center' });
        const caja = objetivo.getBoundingClientRect();
        return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
      })()`);
      let hecho = await intentar();
      for (let i = 0; i < 24 && !hecho; i++) {
        await pausa(250);
        hecho = await intentar();
      }
      if (!hecho) throw new Error(`No hay nada que pulsar con «${texto}»`);
      // Un clic de verdad (ratón): algunas pestañas se activan al bajar el botón, no al soltarlo.
      await pausa(150);
      await enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hecho.x, y: hecho.y });
      await enviar('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: hecho.x,
        y: hecho.y,
        button: 'left',
        clickCount: 1,
      });
      await enviar('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: hecho.x,
        y: hecho.y,
        button: 'left',
        clickCount: 1,
      });
      await pausa(500);
    },
    /** Pulsa el botón o enlace `boton` de la primera fila (o tarjeta) cuyo texto contiene `fila`. */
    async pulsarEnFila(fila, boton) {
      const intentar = () =>
        evaluar(`(() => {
        const f = ${JSON.stringify(fila.toLowerCase())};
        const b = ${JSON.stringify(boton.toLowerCase())};
        const filas = [...document.querySelectorAll('tr, li, [role=row], [role=listitem]')].filter((e) => e.getClientRects().length > 0 && e.textContent.toLowerCase().includes(f));
        for (const fila of filas.reverse()) {
          const objetivo = [...fila.querySelectorAll('button, a')].find((e) => e.getClientRects().length > 0 && ((e.getAttribute('aria-label') ?? '') + ' ' + e.textContent).toLowerCase().includes(b));
          if (objetivo) {
            objetivo.scrollIntoView({ block: 'center' });
            const caja = objetivo.getBoundingClientRect();
            return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
          }
        }
        return false;
      })()`);
      let hecho = await intentar();
      for (let i = 0; i < 24 && !hecho; i++) {
        await pausa(250);
        hecho = await intentar();
      }
      if (!hecho) throw new Error(`No hay «${boton}» en una fila con «${fila}»`);
      await pausa(150);
      await enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hecho.x, y: hecho.y });
      await enviar('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: hecho.x,
        y: hecho.y,
        button: 'left',
        clickCount: 1,
      });
      await enviar('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: hecho.x,
        y: hecho.y,
        button: 'left',
        clickCount: 1,
      });
      await pausa(600);
    },
    /** Escribe en el campo cuya etiqueta contiene el texto. */
    async escribir(etiqueta, valor) {
      const intentar = () =>
        evaluar(`(() => {
        const t = ${JSON.stringify(etiqueta.toLowerCase())};
        // Si hay una ventana abierta, el campo se busca dentro de ella (la página de atrás tiene sus propios campos).
        const raiz = document.querySelector('[role=dialog]') ?? document;
        const campos = [...raiz.querySelectorAll('input, textarea, select')].filter((c) => c.getClientRects().length > 0);
        const nombre = (c) => {
          const etiquetas = c.labels ? [...c.labels].map((l) => l.textContent) : [];
          return (etiquetas.join(' ') + ' ' + (c.getAttribute('aria-label') ?? '') + ' ' + (c.placeholder ?? '')).toLowerCase();
        };
        const campo = campos.find((c) => nombre(c).includes(t));
        if (!campo) return false;
        const proto = campo.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : campo.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
        // En una lista desplegable se puede dar el texto de la opción además de su valor.
        const opcion = campo.tagName === 'SELECT'
          ? [...campo.options].find((o) => o.value === ${JSON.stringify(valor)} || o.textContent.includes(${JSON.stringify(valor)}))
          : undefined;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(campo, opcion ? opcion.value : ${JSON.stringify(valor)});
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        campo.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      let hecho = await intentar();
      for (let i = 0; i < 24 && !hecho; i++) {
        await pausa(250);
        hecho = await intentar();
      }
      if (!hecho) throw new Error(`No hay un campo «${etiqueta}»`);
      await pausa(150);
    },
    async tecla(tecla) {
      await enviar('Input.dispatchKeyEvent', { type: 'keyDown', key: tecla, code: tecla });
      await enviar('Input.dispatchKeyEvent', { type: 'keyUp', key: tecla, code: tecla });
      await pausa(300);
    },
    /** Sube el contenido hasta que se vea el texto indicado (las pantallas largas se desplazan por dentro). */
    async mostrar(texto) {
      await evaluar(`(() => {
        const t = ${JSON.stringify(texto.toLowerCase())};
        const todos = [...document.querySelectorAll('h1, h2, h3, legend, th, strong, p, span, dt')];
        const e = todos.find((x) => x.getClientRects().length > 0 && (x.textContent ?? '').toLowerCase().includes(t));
        e?.scrollIntoView({ block: 'start' });
      })()`);
      await pausa(300);
    },
    async desplazarArriba() {
      await evaluar(
        `(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((e) => { if (e.scrollTop > 0) e.scrollTop = 0; }); })()`,
      );
      await pausa(150);
    },
    async capturar(archivo, { clip } = {}) {
      mkdirSync(path.dirname(archivo), { recursive: true });
      await pausa(450);
      // WebP al 82 %: las capturas pesan unas cinco veces menos que en PNG y se ven igual de nítidas.
      const { data } = await enviar('Page.captureScreenshot', {
        format: 'webp',
        quality: 82,
        ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
      });
      writeFileSync(archivo, Buffer.from(data, 'base64'));
    },
    async limpiarSesion() {
      await enviar('Network.enable');
      await enviar('Network.clearBrowserCookies');
    },
    pausa,
  };

  return {
    pagina: pagina_,
    async cerrar() {
      socket.close();
      // En Windows el navegador abre procesos hijos: se cierra todo el árbol para no dejar nada atrás.
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', String(proceso.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        proceso.kill();
      }
      await pausa(500);
      try {
        rmSync(perfil, { recursive: true, force: true });
      } catch {
        /* el perfil temporal lo limpia el sistema */
      }
    },
  };
}
