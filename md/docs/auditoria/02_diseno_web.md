# 02 · Auditoría de diseño web y propuesta de sistema de diseño

Alcance: solo lectura. Se revisaron `packages/ui/src/tokens.css` (63 líneas), `packages/ui/src/estilos.css` (809), `apps/web/src/estilos.css` (1004), los componentes de `packages/ui` y las pantallas de la app en `localhost:3000` (computed styles y screenshots en 1440, 1024 y 768 px; el emulador de 375 px devolvió un viewport inconsistente, por lo que ese ancho se revisó leyendo las media queries). Contrastes calculados con la fórmula WCAG 2.x.

## 1. Resumen ejecutivo

La base es sana: tokens de color con tripleta fondo/texto/punto, un solo archivo de componentes, nombres en español, foco visible global y la fuente autohospedada. El problema es que **el sistema de tokens cubre solo el color**. Tipografía, espaciado, radios, sombras, capas y movimiento están escritos "a mano" (206 declaraciones de espaciado y 43 de tamaño de letra sin un solo token), y hay huecos visibles: los enlaces salen en azul por defecto del navegador, los bordes de los campos no llegan a 3:1, no hay modo oscuro, ni estados `:active`, ni `prefers-reduced-motion`, y la tabla principal (Hallazgos) parte códigos y botones en dos líneas.

Dirección propuesta: **"institucional sereno"**. Se conserva el verde petróleo (identidad ya aceptada) y el ámbar como único acento. Superficies planas con bordes finos (estilo Linear/Stripe), un solo color de acción por pantalla (estilo Vercel), lozenges de estado con punto y texto (Atlassian), migas de pan y acciones que aparecen al pasar el cursor sobre la fila (Notion). Cambios de bajo riesgo primero (tokens y contrastes), después componentes, shell, modo oscuro y tablero.

Sin dependencias nuevas obligatorias. Opcional: `@radix-ui/react-dropdown-menu` (MIT, mismo mantenedor que los Radix ya usados) para el menú de usuario; requiere ADR.

## 2. Hallazgos

Severidad: Alta (rompe accesibilidad o identidad en pantallas de uso diario), Media (inconsistencia o deuda que se acumula), Baja (pulido).

**DW-01 · Alta · Enlaces sin estilo.** No existe regla `a`; en `/hallazgos` los códigos son `rgb(0,0,238)` subrayados, peso 400 (`PaginaHallazgos.tsx:62,75`; también `PaginaHallazgo.tsx:317,359,680,692`, `PaginaInforme.tsx:248`). Tampoco hay reset de `button`, `input`, `ul`, `table` (`estilos.css` de ui solo tiene `h1-h3`, línea 30).

**DW-02 · Alta · Bordes de campo ilegibles.** `--line #dde4e4` sobre blanco = **1.29:1** (WCAG 1.4.11 exige 3:1 para identificar controles). Afecta `.sg-entrada` (`ui/estilos.css:587-595`), `.sg-boton--secundario` (84-88), `.sg-boton-icono` (127), `.campana__boton` (`web:415`). La línea decorativa (tarjetas, filas) puede seguir clara; el borde de control no.

**DW-03 · Alta · Pares que no llegan a AA.** Botón éxito blanco sobre `#1e8a4c` = **4.38:1** (`ui:92-95`, texto 14/600). Botón primario deshabilitado (`opacity .55`, `ui:75`) ≈ 2.4:1. Hover de fila `#f9fbfb` sobre blanco = **1.04:1**, invisible (`ui:286`). Rellenos de gráfico/punto sobre blanco: amarillo `#e3b600` 1.92, por vencer `#d98a00` 2.77, neutro `#8d9a9c` 2.90, todos bajo 3:1 (`tokens.css:23,29,44`; usados como barras en `PaginaDashboard.tsx:15-32`). Los textos de estado, tinta y `muted` (5.59) sí pasan; ver §3.2.

**DW-04 · Media · Sin modo oscuro.** `index.html:5` fija `<meta name="color-scheme" content="light">`; cero `prefers-color-scheme`/`data-theme` en todo el código. Además hay 15 colores literales (`#fff` ×13, `#f9fbfb`, `#d6e6e6`) y 6 `rgb()` que bloquearían el tema.

**DW-05 · Media · Tipografía sin escala.** 11 tamaños distintos en el DOM (9, 11, 12, 13, 14, 15, 16, 18, 22, 24, 28 px), todos literales. 9 px en ejes de gráfico (`web:313`; efectivo ≈11 px por el `viewBox`), 11 px en cabeceras de tabla y mapa de calor (`ui:274,644`). Pesos 400/600/700/800 cargados (≈58 KB); el 800 se usa en 3 sitios. Sin fuente mono para códigos (`INT2026-1-05`).

**DW-06 · Media · Tokens declarados y no usados.** `--espacio` (`tokens.css:57`) tiene 0 usos frente a 206 `padding/margin/gap` literales; 28 salen de la rejilla de 4 px (10 px ×11, 6 px ×10, 14 px ×5, 5, 26). Radios: 3 tokens y 14 literales (2, 4, 6, 7, 9, 11, 50 %).

**DW-07 · Media · Sombras y capas.** `.campana__panel` usa una sombra literal (`web:449`, `rgb(23 36 38/16%)`) distinta de `--sombra-flotante` (`rgb(11 59 60/.18)`). La cortina oscura está duplicada (`ui:327`, `web:568`). z-index sin escala (50, 51, 55, 60, 100, 200, 300) y el panel de la campana (`web:442`) comparte el 50 con la capa de modales. Modal con `100vh` (`ui:342`): se corta bajo la barra del navegador móvil.

**DW-08 · Media · Estados interactivos incompletos.** Cero `:active`. `--exito`, `--peligro`, `--peligro-solido` sin hover (`ui:92-104`). Pestañas sin hover (`ui:478-492`), `.bandeja__item` sin hover, campos sin estado de foco propio (solo el outline global). La celda pendiente del cronograma usa `outline: dashed` (`ui:807`) que choca con el anillo de foco. Transición solo en `background-color` del botón (`ui:67`).

**DW-09 · Media · Componentes duplicados.** `.bandeja__abrir` (`web:377`) es un botón primario reescrito (32 px vs 40). `.campana__boton` (`web:407`) es un `BotonIcono` reescrito (36 px vs 32). Siete alertas con el mismo trío de tokens: `ingreso__error`, `ingreso__aviso`, `asistente__ok`, `configuracion__problemas`, `paar__alerta` (2 variantes), `sg-capa__error` (`web:199,492,620,628,737,829,874`) sin componente `Alerta`. "Exportar a Excel" es un `<a>` con la clase `asistente__enlace` del asistente de instalación (`PaginaHallazgos.tsx:134`). Clases sin CSS: `campo-error` (`PaginaEncuesta.tsx:137`, `Ejecucion.tsx:252`), `bandeja__texto`, `sg-cronograma__mes-titulo`.

**DW-10 · Media · Tabla de Hallazgos.** A 1440 px el código se parte en dos líneas y "Ver detalle" también (usa `Boton` de 40 px, no `tamano="tabla"`; `PaginaHallazgos.tsx:110`), filas de **77 px** frente a los 52 de la guía. Sin cabecera fija, ni ordenación, ni primera columna fija. Desborda en 1024 (1015 px de tabla en 902) y 768 (1015 en 646): el usuario pierde "Alerta" y "Avance" sin pista visual. Cuatro `select` apilados ocupan media pantalla en 768.

**DW-11 · Media · Shell.** Migas = texto plano sin enlaces (`BarraSuperior.tsx:36-44`); el buscador que promete la guía no existe; usuario + botón "Salir" ocupan la barra. La barra lateral se fuerza a 72 px entre 768 y 1199 px sin poder expandirla (`web:518-540`): un portátil de 1024-1199 pierde las etiquetas. El contenido no tiene `max-width`: a 1440 las tarjetas se estiran sin necesidad.

**DW-12 · Media · Tablero.** Nueve KPI en `auto-fill` dejan la novena tarjeta huérfana (screenshot a 1440). Trece estados de hallazgo se pintan con cinco colores (`PaginaDashboard.tsx:15-26`): "Plan por aprobar" y "Plan · aprueba la Jefatura" son idénticos. KPI sin variación ni jerarquía (la guía §5 la pide). La tarjeta "Vencidos" tiñe todo el fondo: grita más que el dato.

**DW-13 · Media · Movimiento.** Solo hay dos animaciones (giro del botón `ui:111`, barra móvil `web:554`); modal, panel, tooltip y toast aparecen sin transición. Cero `prefers-reduced-motion`. `Sugerencia.tsx:19` crea un `Tooltip.Provider` por ícono, así que no hay "salto de retraso" entre íconos vecinos.

**DW-14 · Baja · Carga, vacío, error.** La carga es texto plano ("Cargando…", `web:3`); sin skeleton. `EstadoVacio` existe, pero no hay variante de error con "Reintentar".

**DW-15 · Baja · Táctil.** `@media (pointer: coarse)` solo sube `BotonIcono` a 44 px; campos y botones quedan en 40, la campana en 36, enlaces en 14-21 px. En 375 px cada fila-tarjeta mide ≈341 px. Las media queries usan sintaxis de rango (`width < 768px`; `ui:291`, `web:391`): exige Chrome 104 / Safari 16.4; conviene confirmar el parque de navegadores de las cooperativas.

**DW-16 · Baja · Íconos.** lucide a 16, 18, 28 y 32 px sin regla ni `strokeWidth` (trazo 2 por defecto: pesado a 28-32 px).

## 3. Evidencia de contraste (relación calculada)

### 3.1 Resumen del estado actual
| Par | Relación | Resultado |
|---|---|---|
| `ink` / blanco | 15.95 | AAA |
| `ink-2` / blanco | 9.01 | AAA |
| `muted` / blanco; / `bg`; / `line-soft` | 5.59; 5.19; 4.91 | AA |
| Enlace `brand-600` / blanco; / `bg` | 5.01; 4.66 | AA |
| Blanco / `brand-600` (botón) | 5.01 | AA |
| Blanco / `exito-punto` | **4.38** | falla AA |
| Navegación `#d6e6e6` / `brand-900` | 9.57 | AAA |
| Textos de estado sobre su fondo (6 pares) | 6.8 a 9.2 | AA/AAA |
| Borde `line` / blanco | **1.29** | falla 1.4.11 en controles |
| Puntos y rellenos amarillo, por vencer, neutro / blanco | **1.92; 2.77; 2.90** | fallan 3:1 como gráfico |
| `brand-600` sobre `accent` | 2.74 | no usar |

### 3.2 Valores propuestos (verificados)
`--borde-campo #758587` 3.85 sobre blanco; botón éxito `#1a7a42` 5.38; por vencer relleno `#b87400` 3.79; amarillo relleno `#b58a00` 3.18; neutro relleno `#6f7f81` 4.18. En oscuro: `ink` 14.9, `ink-2` 9.9, `muted` 6.4, enlace 9.3, borde de campo 3.28, textos de estado 5.6 a 7.4.

## 4. Dirección visual

**Principios.** (1) El dato manda, el marco se retira: bordes de 1 px, sombra solo en lo flotante. (2) Un color de acción (teal) y un acento (ámbar) con significado fijo: contadores y marcador activo. (3) El color de estado siempre lleva texto o ícono. (4) Densidad media: 14 px de cuerpo, filas de 48 px, 24 px de aire entre bloques. (5) Todo valor visual sale de un token.

**Tipografía.** Public Sans (OFL 1.1, ya empaquetada, ≈14.6 KB por peso, subconjunto latino que cubre español). Cargar 400, 600 y 700; retirar 800. Códigos e identificadores en pila mono de sistema (`ui-monospace, "Cascadia Mono", Consolas, monospace`), sin descarga. Cifras con `tabular-nums` en tablas, KPI y fechas. Verificar que el subconjunto incluya `tnum`.

| Rol | Tamaño/interlínea | Peso |
|---|---|---|
| Título de página | 24/32 | 700, tracking -0.01em |
| Título de panel/modal | 18/26 | 700 |
| Título de tarjeta | 16/24 | 700 |
| Cuerpo | 14/22 | 400 (énfasis 600) |
| Auxiliar | 13/20 | 400 |
| Micro (ayuda, píldora) | 12/16 | 600 |
| Eyebrow/cabecera de tabla | 12/16, mayúsculas, 0.04em | 600 |
| Cifra KPI | 30/36 | 700 |

Mínimo absoluto 12 px; en SVG el texto se define en px reales (usar `font-size: 12px` con `vector-effect` o el `viewBox` 1:1).

**Espaciado** en rejilla de 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Tarjetas 16/20; separación entre bloques 24; gutter de página 24 (16 en móvil). Prohibidos 5, 6, 10, 14, 26 px.

**Radios.** 4 (códigos, chips pequeños), 6 (tooltip, celdas de mapa), 8 (botón, campo, menú), 12 (tarjeta, modal), 999 (píldora, contador).

**Elevación.** 0 = borde (tarjetas, tablas); 1 = sutil (cabecera fija al desplazar, fila arrastrada); 2 = menús, popovers, campana; 3 = modal y panel lateral. Sombras tintadas con la tinta, no negro puro.

**Bordes.** `--line` (decorativo, tarjetas, divisores), `--line-soft` (filas), `--borde-campo` (3:1, solo controles), `--borde-fuerte` al hover del control.

**Iconografía.** lucide, `strokeWidth 1.75`, `aria-hidden`. Tamaños únicos: 16 (inline en botón/tabla), 20 (navegación, campana), 24 (estado vacío, alerta), 40 (hero de estado vacío). Color `currentColor`. Un ícono sin texto siempre con `Sugerencia`.

**Movimiento.** 100 ms hover/foco, 160 ms cambios de estado y despliegues, 240 ms modal/panel (entrada), 120 ms salida. Curvas: `--ease-salida cubic-bezier(.16,1,.3,1)` al entrar, `--ease-entrada cubic-bezier(.4,0,1,1)` al salir. Modal: opacidad + `translateY(8px)` → 0; panel: `translateX(24px)` → 0; toast sube 8 px. Solo `opacity` y `transform`. Con `prefers-reduced-motion: reduce` todo cae a 0 ms salvo el spinner (se mantiene, es información).

**Layout del shell.**
- Barra lateral teal oscuro (`brand-950`): 240 px expandida, 64 px riel. Secciones con etiqueta ("Trabajo", "Gestión"); ítem activo con fondo 12 % blanco y marca ámbar de 3 px a la izquierda; contador ámbar. <768: fuera de pantalla con cortina. 768-1023: riel. ≥1024: expandida con botón de plegar (hoy está forzada a riel hasta 1199).
- Barra superior 56 px, blanca: izquierda migas con enlaces (`Cooperativa › Hallazgos › INT2026-1-05`); centro buscador/paleta de comandos (`Ctrl K`, campo de 280 px que abre un diálogo); derecha campana y **menú de usuario** (avatar con iniciales, nombre, rol, tema, "Salir"). El botón "Salir" suelto desaparece.
- Cabecera de página: migas pequeñas arriba, `h1` + subtítulo a la izquierda, acciones a la derecha (un solo primario), pestañas debajo y fijas al desplazar.
- Contenido con `max-width: 1360px` centrado, gutter 24/32. Tablas pueden ocupar el ancho completo.

**Modo oscuro.** Superficies teal-neutras (`#0b1415`, `#111d1e`, `#172628`), nunca negro puro. El primario se aclara (`#2fb5b1`, texto oscuro). Estados: fondo = punto al 18 % sobre la superficie, texto claro. Selector `data-theme` (Sistema/Claro/Oscuro) guardado por usuario en `localStorage`, con respaldo a `prefers-color-scheme`.

## 5. Tokens listos para pegar (`packages/ui/src/tokens.css`)

Conservan los nombres actuales (`--ink`, `--bg`, `--estado-*`, `--riesgo-*`, `--radio-*`, `--fuente`) para no romper nada; solo cambian 3 valores de relleno. Los tonos de riesgo se vuelven alias de los estados (hoy son pares idénticos duplicados), salvo el amarillo.

```css
:root {
  color-scheme: light;

  /* Marca */
  --brand-50: #ecf7f6; --brand-100: #d3eceb; --brand-200: #a9d9d7; --brand-300: #74bfbc;
  --brand-400: #3fa19e; --brand-500: #1a8886; --brand-600: #0e7c7b; --brand-700: #0b6665;
  --brand-800: #0a4f50; --brand-900: #0b3b3c; --brand-950: #072a2b;
  --accent: #f2b544;

  /* Superficies y texto */
  --bg: #f4f7f7; --surface: #ffffff; --surface-2: #fafbfb; --surface-hover: #f1f5f5; --surface-hundida: #edf1f1;
  --ink: #172426; --ink-2: #3b4c4e; --muted: #5a6b6d; --placeholder: #6f7f81; --ink-inversa: #ffffff;
  --line: #dde4e4; --line-soft: #edf1f1; --borde-campo: #758587; --borde-fuerte: #4f6163;
  --enlace: #0b6665; --enlace-hover: #084f4e; --foco: #0e7c7b;

  /* Acciones */
  --accion: #0e7c7b; --accion-hover: #0b6665; --accion-activa: #0a4f50; --accion-texto: #ffffff;
  --exito-accion: #1a7a42; --exito-accion-hover: #14663a;
  --peligro-accion: #c0392b; --peligro-accion-hover: #a32b1e;

  /* Barra lateral */
  --barra-fondo: #072a2b; --barra-texto: #cfe3e3; --barra-activa: rgb(255 255 255 / 0.12); --barra-hover: rgb(255 255 255 / 0.07);

  /* Estados (fondo, texto, punto/relleno; relleno >= 3:1 sobre --surface) */
  --estado-vencido-fondo: #fdecea;    --estado-vencido-texto: #8f2419;    --estado-vencido-punto: #c0392b;
  --estado-por-vencer-fondo: #fff3e0; --estado-por-vencer-texto: #7a4a00; --estado-por-vencer-punto: #b87400;
  --estado-en-plazo-fondo: #e8f0fa;   --estado-en-plazo-texto: #1d4f8a;   --estado-en-plazo-punto: #2e6fb7;
  --estado-completado-fondo: #e7f4ec; --estado-completado-texto: #14532d; --estado-completado-punto: #1e8a4c;
  --estado-asumido-fondo: #f1ecf8;    --estado-asumido-texto: #4a2c82;    --estado-asumido-punto: #7b5bb5;
  --estado-neutro-fondo: #eef2f2;     --estado-neutro-texto: #3b4c4e;     --estado-neutro-punto: #6f7f81;

  /* Riesgo: alias de los estados; el amarillo es propio */
  --riesgo-verde-fondo: var(--estado-completado-fondo);  --riesgo-verde-texto: var(--estado-completado-texto);  --riesgo-verde-relleno: var(--estado-completado-punto);
  --riesgo-naranja-fondo: var(--estado-por-vencer-fondo); --riesgo-naranja-texto: var(--estado-por-vencer-texto); --riesgo-naranja-relleno: var(--estado-por-vencer-punto);
  --riesgo-rojo-fondo: var(--estado-vencido-fondo);      --riesgo-rojo-texto: var(--estado-vencido-texto);      --riesgo-rojo-relleno: var(--estado-vencido-punto);
  --riesgo-morado-fondo: var(--estado-asumido-fondo);    --riesgo-morado-texto: var(--estado-asumido-texto);    --riesgo-morado-relleno: var(--estado-asumido-punto);
  --riesgo-azul-fondo: var(--estado-en-plazo-fondo);     --riesgo-azul-texto: var(--estado-en-plazo-texto);     --riesgo-azul-relleno: var(--estado-en-plazo-punto);
  --riesgo-amarillo-fondo: #fef6d6; --riesgo-amarillo-texto: #6b5300; --riesgo-amarillo-relleno: #b58a00;

  /* Tipografía */
  --fuente: 'Public Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --fuente-mono: ui-monospace, 'Cascadia Mono', Consolas, 'Liberation Mono', monospace;
  --texto-xs: 0.75rem; --texto-xs-lh: 1rem;       /* 12/16 */
  --texto-sm: 0.8125rem; --texto-sm-lh: 1.25rem;  /* 13/20 */
  --texto-base: 0.875rem; --texto-base-lh: 1.375rem; /* 14/22 */
  --texto-md: 1rem; --texto-md-lh: 1.5rem;        /* 16/24 */
  --texto-lg: 1.125rem; --texto-lg-lh: 1.625rem;  /* 18/26 */
  --texto-xl: 1.5rem; --texto-xl-lh: 2rem;        /* 24/32 */
  --texto-kpi: 1.875rem; --texto-kpi-lh: 2.25rem; /* 30/36 */
  --peso-normal: 400; --peso-medio: 600; --peso-fuerte: 700;

  /* Espaciado (rejilla de 4 px) */
  --espacio: 4px;
  --e-1: 4px; --e-2: 8px; --e-3: 12px; --e-4: 16px; --e-5: 20px; --e-6: 24px; --e-8: 32px; --e-10: 40px; --e-12: 48px; --e-16: 64px;

  /* Formas */
  --radio-xs: 4px; --radio-sm: 6px; --radio-campo: 8px; --radio-panel: 12px; --radio-pildora: 999px;
  --alto-control: 40px; --alto-control-compacto: 32px; --alto-fila: 48px;

  /* Elevación y capas */
  --sombra-1: 0 1px 2px rgb(14 24 25 / 0.06);
  --sombra-2: 0 4px 12px rgb(14 24 25 / 0.10), 0 1px 3px rgb(14 24 25 / 0.06);
  --sombra-3: 0 12px 32px rgb(14 24 25 / 0.18), 0 2px 6px rgb(14 24 25 / 0.08);
  --sombra-flotante: var(--sombra-3);
  --capa-fondo: rgb(7 42 43 / 0.5); --trama-pendiente: rgb(0 0 0 / 0.14);
  --z-fija: 10; --z-barra: 20; --z-menu: 30; --z-cortina: 40; --z-modal: 50; --z-popover: 60; --z-aviso: 70; --z-sugerencia: 80; --z-saltar: 90;

  /* Movimiento */
  --dur-rapida: 100ms; --dur-normal: 160ms; --dur-entrada: 240ms; --dur-salida: 120ms;
  --ease-salida: cubic-bezier(0.16, 1, 0.3, 1); --ease-entrada: cubic-bezier(0.4, 0, 1, 1);

  /* Layout */
  --ancho-barra: 240px; --ancho-riel: 64px; --alto-barra-superior: 56px; --ancho-contenido: 1360px; --ancho-panel: 560px;
}

:root[data-theme='dark'] {
  color-scheme: dark;
  --bg: #0b1415; --surface: #111d1e; --surface-2: #142325; --surface-hover: #1b2e30; --surface-hundida: #0e191a;
  --ink: #e8f0f0; --ink-2: #b8c7c8; --muted: #8ea1a3; --placeholder: #7f9395; --ink-inversa: #031a1a;
  --line: #2a3f41; --line-soft: #1c2d2f; --borde-campo: #5a7072; --borde-fuerte: #8ea1a3;
  --enlace: #4fd1cc; --enlace-hover: #7fe3df; --foco: #4fd1cc;
  --accion: #2fb5b1; --accion-hover: #3bc4c0; --accion-activa: #26a09c; --accion-texto: #031a1a;
  --exito-accion: #3fa56a; --exito-accion-hover: #4fb87b; --peligro-accion: #e0584a; --peligro-accion-hover: #ea7468;
  --barra-fondo: #081f20; --barra-texto: #bcd2d2; --barra-activa: rgb(255 255 255 / 0.10); --barra-hover: rgb(255 255 255 / 0.06);
  --estado-vencido-fondo: #312220;    --estado-vencido-texto: #f1796b;    --estado-vencido-punto: #f1796b;
  --estado-por-vencer-fondo: #353119; --estado-por-vencer-texto: #f0b04a; --estado-por-vencer-punto: #f0b04a;
  --estado-en-plazo-fondo: #162c3a;   --estado-en-plazo-texto: #7db1ee;   --estado-en-plazo-punto: #7db1ee;
  --estado-completado-fondo: #133126; --estado-completado-texto: #6fcf97; --estado-completado-punto: #6fcf97;
  --estado-asumido-fondo: #242839;    --estado-asumido-texto: #b9a0ec;    --estado-asumido-punto: #b9a0ec;
  --estado-neutro-fondo: #273435;     --estado-neutro-texto: #b8c7c8;     --estado-neutro-punto: #8ea1a3;
  --riesgo-amarillo-fondo: #352f12; --riesgo-amarillo-texto: #f0d25a; --riesgo-amarillo-relleno: #e3b600;
  --sombra-1: 0 1px 2px rgb(0 0 0 / 0.4);
  --sombra-2: 0 4px 12px rgb(0 0 0 / 0.45), 0 1px 3px rgb(0 0 0 / 0.4);
  --sombra-3: 0 12px 32px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.4);
  --capa-fondo: rgb(0 0 0 / 0.6); --trama-pendiente: rgb(255 255 255 / 0.16);
}

/* Repetir el bloque anterior idéntico dentro de:
   @media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ... } } */
```

Base global que corrige DW-01, DW-08 y DW-13 (va en `packages/ui/src/estilos.css`):

```css
a { color: var(--enlace); text-decoration: underline; text-underline-offset: 2px; text-decoration-thickness: 1px; }
a:hover { color: var(--enlace-hover); text-decoration-thickness: 2px; }
:focus-visible { outline: 2px solid var(--foco); outline-offset: 2px; }
.sg-entrada { border-color: var(--borde-campo); transition: border-color var(--dur-rapida), box-shadow var(--dur-rapida); }
.sg-entrada:hover { border-color: var(--borde-fuerte); }
.sg-entrada:focus-visible { outline: 0; border-color: var(--foco); box-shadow: 0 0 0 3px color-mix(in srgb, var(--foco) 28%, transparent); }
.sg-boton:active:not(:disabled) { transform: translateY(1px); }
.sg-boton:disabled { opacity: 1; background: var(--surface-hundida); color: var(--muted); border-color: var(--line); }
.sg-tabla tbody tr:hover { background: var(--surface-hover); }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
  .sg-boton__giro { animation-duration: 1.2s !important; animation-iteration-count: infinite !important; }
}
```

## 6. Componentes y variantes

| Componente | Anatomía y variantes |
|---|---|
| **Botón** | 40 px (32 compacto en tablas), radio 8, ícono 16 + gap 8, peso 600. Variantes: `primario`, `secundario`, `fantasma` (nueva, sin borde, para acciones de fila), `exito`, `peligro`, `peligro-solido`. Estados: hover, `:active` (baja 1 px), foco con anillo, deshabilitado plano (no por opacidad), cargando (spinner, ancho constante). Nunca parte el texto en dos líneas (`white-space: nowrap`). Enlace con aspecto de botón: mismo componente con `as="a"`. |
| **Botón de ícono** | 32 px (44 táctil), borde `--line` → `--borde-fuerte` en hover; `Sugerencia` obligatoria; un único `Tooltip.Provider` en la raíz. |
| **Tarjeta** | Borde 1 px, radio 12, padding 16/20, cabecera con título 16/700 y acciones. Variante `interactiva` (hover `--surface-hover`, sombra 1), `resaltada` (barra izquierda de 3 px del color de estado, sin teñir el fondo). |
| **Tabla** | Cabecera 12/600 mayúsculas en `--surface-2`, **sticky** bajo la barra; filas de 48 px; hover `--surface-hover`; códigos en mono sin salto; acciones de fila como `fantasma`/íconos visibles al hover y al foco; ordenación con flecha y `aria-sort`; primera columna fija bajo 1200 px; densidad `compacta` (40) o `cómoda` (56) por atributo. En <768 px: tarjeta con 3-4 campos clave y "Ver detalle". |
| **Formulario** | Etiqueta 13/600 encima, ayuda 12 debajo, error con ícono y `role="alert"`. Campo: 40 px, borde `--borde-campo`, foco con anillo de 3 px, `placeholder` en `--placeholder`. Grupo en rejilla de 2 columnas ≥768 px; 44 px en táctil. Indicador "obligatorio" textual. |
| **Selector** | Nativo con flecha propia (`appearance: none` + ícono `ChevronDown`); lista larga con búsqueda en fase posterior. |
| **Filtros** | Barra horizontal de 1 fila: chips `Estado: Todos ▾` que abren popover; contador de filtros activos y "Limpiar". En móvil, botón "Filtros" que abre panel inferior. Sustituye los 4 `select` apilados. |
| **Paginador** | Texto "1-25 de 120", anterior/siguiente como botones de ícono, selector de tamaño de página; alineado a la derecha bajo la tabla. Hoy es ad hoc (`informes__paginas`). |
| **Modal** | 480/640 px, radio 12, sombra 3, título 18/700, descripción muted, pie con acciones a la derecha, error arriba del pie. Entrada 240 ms; `max-height: 100dvh - 32px`. |
| **Panel lateral** | 560 px, sombra 3, cabecera fija con código mono + estado + acciones, cuerpo con scroll, pie fijo. Entrada desde la derecha. |
| **Menú desplegable** | Radio 8, sombra 2, ítems de 36 px con ícono 16, separadores, ítem peligroso en rojo. Lo usan: usuario, "Más acciones" de fila, selector de tema. |
| **Toast** | Abajo al centro, 7 s, radio 8, ícono de tipo (info/éxito/error) y barra de color; fondo `--brand-900` (info) o `--peligro-accion-hover` (error); `Esc` lo cierra; con reduced-motion sin animación. |
| **Alerta (nueva)** | En línea, radio 8, ícono 20, título 14/600 + cuerpo; tonos `info`, `exito`, `aviso`, `peligro`, `neutro` con los tripletes de estado; con o sin acción. Sustituye a las 7 alertas ad hoc. |
| **Estados** | Vacío: ícono 40, título 16/700, texto muted, acción. Carga: skeleton de tabla/tarjeta (pulso 1.4 s, estático en reduced-motion). Error: ícono, mensaje y "Reintentar". |
| **Pestañas** | Subrayado de 2 px, 40 px de alto, hover `--surface-hover`, activa `--accion`; variante `segmentada` (control de 3-4 opciones) para vistas y rangos. Scroll horizontal con degradado en el borde. |
| **Píldora / Insignia** | Punto 8 px + texto 12/600, radio 999, tonos de estado y de riesgo; variante `contador` (ámbar o rojo, 18-22 px). |
| **KPI** | Etiqueta 13/600 muted, cifra 30/700 `tabular-nums`, delta con flecha y texto ("▲ 2 vs. mes anterior"), detalle 12 muted, sparkline opcional de 24 px. Rejilla de 4 columnas (2 en tablet, 1 en móvil) con 4 o 8 tarjetas: nunca huérfanas. Vencido/Por vencer = barra lateral de color, no fondo completo. |
| **Gráficos** | Texto ≥12 px reales, relleno de estado ≥3:1, un color por categoría (agrupar estados a 5-6 como máximo y desambiguar con etiqueta), leyenda visible, valores en `tabular-nums`. |

## 7. Orden de ejecución

1. **Fase 0 · Tokens y reparaciones (1-2 días, riesgo bajo).** Pegar §5, la base de §5 y las correcciones de contraste (DW-01, 02, 03, 07). Sustituir literales: 15 hex, 6 `rgb()`, radios, z-index, 100vh por 100dvh. No debe cambiar la maquetación. Prueba Vitest que lea `tokens.css` y falle si algún par de la lista de §3 baja de su umbral.
2. **Fase 1 · Escala y componentes base (3-4 días).** Tokens de espaciado/tamaño aplicados con un barrido por archivo (DW-05, 06); estados hover/active/disabled; `Alerta`, `Insignia contador`, `Boton as="a"`; eliminar duplicados `.bandeja__abrir`, `.campana__boton` y las 7 alertas (DW-08, 09); quitar peso 800.
3. **Fase 2 · Tabla, filtros y paginador (3-4 días).** Tabla densa con cabecera fija, mono, ordenación y primera columna fija; barra de filtros con chips; paginador común. Aplicar primero a Hallazgos e Informes (DW-10).
4. **Fase 3 · Shell (3 días).** Migas con enlaces, menú de usuario, riel 64 px solo <1024, secciones en la barra lateral, `max-width` de contenido, paleta de comandos (el buscador de la guía) y cabecera de página con pestañas fijas (DW-11).
5. **Fase 4 · Movimiento y estados (2 días).** Entradas de modal/panel/toast/tooltip, skeletons, estado de error, un solo `Tooltip.Provider`, `prefers-reduced-motion` verificado (DW-13, 14).
6. **Fase 5 · Modo oscuro (2-3 días).** Duplicar el bloque oscuro en la media query, selector Sistema/Claro/Oscuro en el menú de usuario, quitar `color-scheme: light` de `index.html`, revisar gráficos y el mapa de calor en oscuro.
7. **Fase 6 · Tablero y gráficos (3 días).** KPI con delta y barra lateral, rejilla sin huérfanos, agrupación de los 13 estados, texto de 12 px reales (DW-12).
8. **Fase 7 · Responsive y QA (2 días).** Objetivos táctiles de 44 px, tarjetas de fila reducidas, pruebas visuales Playwright en 1440/1024/768/375, auditoría axe en claro y oscuro, confirmar navegadores mínimos para la sintaxis `width < 768px` (DW-15). Actualizar `06_GUIA_DE_INTERFAZ.md` §3-§4 en el mismo cambio y registrar en `12_DECISIONES.md` la decisión de modo oscuro y, si se adopta, `@radix-ui/react-dropdown-menu`.

Criterio de cierre global: cero literales de color/espaciado/radio fuera de `tokens.css`, todos los pares de §3.2 en verde, ninguna pantalla con scroll horizontal de página a 375 px, filas de tabla de 48 px sin saltos de línea en códigos y botones.
