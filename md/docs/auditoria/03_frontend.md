# Auditoría 03 — Frontend (apps/web y packages/ui)

Fecha: 2026-11-13. Alcance: solo lectura. No se modificó código, pruebas ni documentos existentes.

## 1. Resumen ejecutivo

Mediciones (verificadas):

- `tsc --noEmit` sin errores. `vitest run` en apps/web: 13 archivos, 254 pruebas, todas pasan (29 s). `eslint apps/web/src packages/ui/src` sin avisos (con `jsx-a11y` activo).
- Cero `any`, `@ts-ignore` o `as unknown as`. Cero `!important`. Cero claves de i18n faltantes (revisadas las llamadas `t('literal')`). Pruebas basadas en roles accesibles: refactorizar es seguro.
- Bundle (`apps/web/dist/assets`, compilado hoy 16:25): `index` 466 648 B (141 KB gzip), `textos` (es.json) 195 218 B (62 KB gzip), `PaginaPlan` 59 020 B (13 KB gzip), `PaginaHallazgo` 30 749 B, `PaginaConfiguracion` 27 526 B, `PaginaInforme` 20 023 B, `PaginaDashboard` 10 637 B. CSS 34 489 B (6,7 KB gzip). Fuentes: 12 `woff2` (118 KB) más 12 `woff` sin uso en navegadores actuales.
- Estructura sana por feature (`api.ts` + páginas + `prueba`), con un design system propio (`@sigaud/ui`, 20 componentes) y un cliente HTTP único.

Problemas de fondo, en orden de impacto:

1. Falta infraestructura de navegación: no hay `ErrorBoundary`, ni restauración de scroll, ni título de documento por ruta, ni foco al cambiar de ruta, y ningún filtro ni página ni pestaña vive en la URL.
2. Ningún modal devuelve el foco al botón que lo abrió (se verificó en el código de Radix).
3. Dos componentes "dios" (`DetalleHallazgo` ~555 líneas, `DetalleInforme` ~604) con 12-13 diálogos cada uno.
4. Mucha duplicación de patrones (paginador, bloque carga/error/reintento, hooks de mutación, campos, formateo de fechas) y clases CSS genéricas con prefijo de una feature (`informes__*`, `paar__*`, `configuracion__*`) usadas por otras.
5. Carga inicial: la pantalla de ingreso y el asistente de instalación (con `qrcode`) están dentro del bundle principal, y todo `es.json` se carga antes del primer render.

## 2. Hallazgos

### FE-01 (Alta) Sin `ErrorBoundary`
`grep ErrorBoundary|errorElement` no devuelve nada. Una excepción de render (por ejemplo, un dato inesperado de la API) deja la pantalla en blanco sin forma de recuperarse. Corrección: un `ErrorBoundary` en `Disposicion.tsx` alrededor del `<Outlet/>` (reinicia con `key={ubicacion.pathname}`) y otro raíz en `principal.tsx`, con `EstadoVacio` y botón "Reintentar"/"Ir al inicio".

### FE-02 (Alta) El scroll no se restaura ni se reinicia al cambiar de ruta
El único contenedor que se desplaza es `main.shell__contenido` (`estilos.css:42`, `overflow-y:auto`) y `Disposicion.tsx:108-117` lo mantiene montado entre rutas. No existe `scrollTo`, `scrollTop` ni `ScrollRestoration` en todo `src`. Resultado: al abrir un informe desde el final de una lista, el detalle aparece desplazado. `ScrollRestoration` de react-router mira `window`, que aquí nunca se desplaza (regla de `06 §2`), así que tampoco serviría tal cual.
Corrección: hook `useRestaurarScroll(contenedorRef)` en `Disposicion`: al cambiar `location.key` hacer `scrollTop = 0` (PUSH/REPLACE) o restaurar el valor guardado en un `Map<location.key, number>` (POP). Mover además el foco al `<h1>` o a `main` (hoy `tabIndex={-1}` en `main` no se usa nunca) y actualizar `document.title`.

### FE-03 (Alta) Los modales no devuelven el foco
`Modal.tsx`, `PanelLateral.tsx` y `DialogoConfirmacion.tsx` usan `Dialog.Root` controlado sin `Dialog.Trigger`. En `node_modules/@radix-ui/react-dialog/dist/index.mjs:174-177`, `onCloseAutoFocus` hace `event.preventDefault(); context.triggerRef.current?.focus()`: sin Trigger no se enfoca nada y el foco cae a `body` (WCAG 2.4.3). Afecta a los 28 `<Modal>`, 23 `<DialogoConfirmacion>` y al panel de hallazgos. Ninguna prueba lo cubre (solo `campana.prueba.tsx:108`).
Corrección (en `@sigaud/ui`, una sola vez): hook `useRestaurarFoco(abierto)` que guarda `document.activeElement` al abrir y lo enfoca en `onCloseAutoFocus` (con `preventDefault`). Añadir una prueba en `componentes.prueba.tsx`.

### FE-04 (Alta) Dos componentes de ~600 líneas
- `hallazgos/PaginaHallazgo.tsx:145-699`: `DetalleHallazgo` tiene 13 variantes de diálogo (`type Dialogo`, líneas 31-44), 10 bloques `{acciones.x ? <Boton onClick={() => setDialogo('...')}>…}` idénticos (líneas 185-292) y ~230 líneas de diálogos (`DialogoTexto`/`DialogoConfirmacion`) que solo cambian textos, ruta y mensaje.
- `informes/PaginaInforme.tsx:93-697`: `DetalleInforme` mezcla subida de archivos, tabla de papeles, reunión de cierre, distribución y otros 12 diálogos.
Corrección: descriptor de acciones `{ permiso, texto, variante, dialogo }[]` y descriptor de diálogos `{ clave, tipo:'texto'|'confirmar', textos, ruta, cuerpo(texto), mensaje }`, renderizados por un `AccionesRegistro` y un `DialogosDeAccion`. Debe reducir cada archivo a unas 250 líneas sin cambiar el DOM (las pruebas son por rol).

### FE-05 (Media) Filtros, página y pestañas no están en la URL
`useSearchParams` no se usa en ningún lugar. `PaginaHallazgos.tsx:38` e `PaginaInformes.tsx:33` guardan filtro y página con `useState`; `PaginaDashboard.tsx:223` el origen; `PaginaPlan.tsx:24` y `PaginaConfiguracion.tsx:15` la pestaña; `PestanaCambios.tsx:28-29` página y fase. Al recargar, volver desde un detalle o compartir un enlace se pierde todo. Positivo: todos los cambios de filtro reinician `pagina: 1` (`PaginaHallazgos.tsx:48`, `PaginaInformes.tsx:116,130`, `PestanaCambios.tsx:101`).
Corrección: hook `useFiltrosUrl(esquemaZod)` sobre `useSearchParams` (con `replace:true` para filtros), validado con Zod en `packages/shared`. Las pestañas pasan a `?pestana=` (con valor por defecto). El panel de hallazgo abierto a `?hallazgo=id`.

### FE-06 (Media) Al paginar no se reinicia el scroll y en Cambios parpadea
`PaginaHallazgos`/`PaginaInformes` usan `keepPreviousData` (bien) pero el paginador está al pie: tras "Siguiente" el usuario sigue abajo, viendo el final de la página nueva. `useCambios` (`paar/api.ts:103-112`) no usa `placeholderData`: al cambiar de página `consulta.data` queda `undefined`, desaparecen tabla y paginador y la altura del contenido se desploma (salto de scroll).
Corrección: `placeholderData: keepPreviousData` en `useCambios`; el componente `Paginador` (sección 3) hace `scrollIntoView({block:'nearest'})` del inicio de la tabla.

### FE-07 (Media) Clave de consulta de hallazgos sin nombres de campo
`hallazgos/api.ts:50`: `claveHallazgos('lista', ...[...parametros.values()])`. Usa solo los valores (sin `estado`, `riesgo`...). Hoy no colisiona porque los conjuntos de valores son disjuntos (`ESTADOS_HALLAZGO`, `RIESGOS_HALLAZGO`, `ORIGENES_INFORME`, `ALERTAS_HALLAZGO`), pero es frágil: un valor repetido entre dos enums haría servir datos ajenos. Compárese con `informes/api.ts:37`, que sí lo hace bien. Corrección: `claveHallazgos('lista', filtro)` (objeto; TanStack lo serializa de forma estable).

### FE-08 (Media) Carga inicial más pesada de lo necesario
- `aplicacion.tsx:5,8`: `PaginaIngreso` (importa `qrcode`; `toDataURL` aparece 3 veces en `index-*.js`) y `PaginaInstalacion` (asistente de 10 archivos) no son `lazy`. Todo usuario autenticado descarga el asistente de instalación y el generador de QR.
- `i18n/textos.ts:1` importa `es.json` completo (1486 claves, 195 KB / 62 KB gzip) y `index.html` lo precarga (`modulepreload`). Incluye textos de pantallas que quizá nunca se abran.
- `PaginaPlan` (59 KB) agrupa las 7 pestañas del PAAR; solo se usa una a la vez.
- `vite.config.ts`: `sourcemap:true` publica mapas en `dist` (2,8 MB en total con 25 `.map`).
Corrección: `lazy()` para ingreso e instalación; las pestañas del plan con `lazy` + `Suspense`; dividir `es.json` por espacio de nombres con `import()` por ruta (opcional); `sourcemap:'hidden'` para producción on-premise; precargar el chunk de la ruta en `onMouseEnter`/`onFocus` de `NavLink`.

### FE-09 (Media) Cascada de peticiones
Sesión → chunk de la página → consulta de datos → (en `PaginaPlan`) consultas de cada pestaña. `PaginaPlan` espera a `usePlan` para montar `PestanaX`, aunque `useActividades(plan.anio)` solo necesita el año de la URL (`PaginaPlan.tsx:21-23`). Corrección: `queryClient.prefetchQuery` de `actividades`/`unidades` al montar `PaginaPlan` y en el `onMouseEnter` de las filas de `PaginaPaar`.

### FE-10 (Media) Estados de carga, error y vacío inconsistentes
Hay tres tratamientos distintos del mismo caso (verificado):
- `PaginaHallazgos`/`PaginaInformes`/`PaginaConfiguracion`: `role="status"` + `EstadoVacio` de error con "Reintentar".
- `PaginaDashboard.tsx:237`: `<p>` sin `role="status"`; el error (línea 229) no ofrece reintentar.
- `PaginaBandeja.tsx:43`: error con `<p role="alert">` sin reintentar; mientras carga muestra un `<ul>` vacío.
- `PestanaCambios.tsx:97` y `Campana.tsx:111-116`: sin reintento; la campana muestra "No tiene notificaciones" mientras carga (`isPending` cae en `length === 0`).
- Con datos viejos y refetch fallido, `PaginaHallazgos.tsx:182-197` muestra a la vez el error y la tabla.
Corrección: componente `EstadoConsulta` (sección 3).

### FE-11 (Media) Validación de formularios genérica
14 usos de `t('errores.ERROR_VALIDACION')` tras `safeParse` fallido (`PaginaInformes.tsx:225`, `FormularioHallazgo.tsx:107,117`, `PaginaPaar.tsx:162`...). Se descarta `error.issues`, así que la persona no sabe qué campo falló ni se marca `aria-invalid` (WCAG 3.3.1). Solo ingreso e instalación usan `react-hook-form`. 38 componentes repiten `useState<error>` y 35 el pie "Cancelar + acción".
Corrección: hook `useFormularioZod(esquema)` que devuelva `{ errores: Record<campo,string>, validar() }` y que `Campo*` reciba `error` por campo; y `DialogoFormulario` (sección 3).

### FE-12 (Media) Hooks de mutación casi idénticos
`useCambioHallazgo` (`hallazgos/api.ts:104`), `useCambioInforme` (`informes/api.ts:67`), `useCambioPlan` (`paar/api.ts:~150`) y `useGuardarConfiguracion` (`configuracion/api.ts:27`) repiten ~40 líneas: `useMutation` + `onSettled` con `CONFLICTO_VERSION` + `ejecutar`/`ejecutarConAviso`. Solo cambian la ruta base y las claves a invalidar. Corrección: `crearHookCambio({ raiz, invalidar })` en `src/api/`.

### FE-13 (Media) Clases CSS genéricas con prefijo de feature
Uso entre features (verificado por conteo): `informes__acciones` 4 en hallazgos, `informes__filtros/paginas/rejilla/migas` en hallazgos; `paar__datos` 11 usos en hallazgos e informes; `paar__lista`, `paar__alerta` fuera de paar; `configuracion__campos` 26 usos en cuatro features; `asistente__enlace` (un hack de `justify-self`+`text-decoration:none`) en 9 enlaces con clases `sg-boton` copiadas a mano (instalación, paar, informes, hallazgos). `CampoGuardable` vive en `configuracion/` y lo usa paar (12 usos). Corrección: mover a `@sigaud/ui` con prefijo `sg-` (`ListaDescripcion`, `Rejilla`, `BarraFiltros`, `EnlaceBoton`, `Paginador`) y borrar los selectores de `estilos.css`.

### FE-14 (Media) Fechas y números: formateadores repetidos
`Intl.DateTimeFormat('es-EC', …)` declarado en 13 archivos; 8 lugares hacen `new Date(`${fecha}T00:00:00`)` (`PaginaBandeja.tsx:9`, `DialogoResponder.tsx:15`, `PaginaHallazgo.tsx:30`, `PaginaHallazgos.tsx:101`, `TarjetaReprogramaciones.tsx:27`, `TarjetaVerificacion.tsx:15`, `PaginaInforme.tsx:483`). `PestanaRecursos.tsx:14-17` instancia `new Intl.NumberFormat` en cada llamada (dentro de filas). `porcentaje` existe con dos significados (`PaginaDashboard.tsx:63` y `PestanaRecursos.tsx:16`). `AccionesPlan.tsx:215` usa `toLocaleDateString('en-CA')` para obtener ISO. El tamaño de archivo (`/ 1024`) se calcula en dos sitios (`TarjetaEvidencias.tsx:110`, `PaginaInforme.tsx:142`). Corrección: `src/formato.ts` con `fechaCorta`, `fechaIso`, `fechaHora`, `mes`, `entero`, `porcentaje`, `tamanoArchivo`, `hoyIso`.

### FE-15 (Media) Accesibilidad en componentes compartidos
- `.sg-tabla-contenedor` tiene `overflow-x:auto` (`packages/ui/src/estilos.css:259`) pero no es enfocable: con teclado no se puede desplazar la tabla en 768-1199 px (regla axe `scrollable-region-focusable`). Añadir `tabIndex={0}`, `role="region"` y `aria-label` en `Tabla.tsx:36`.
- `PaginaDashboard.tsx:255`: `role="list"` en un `div` cuyos hijos (`Indicador`) no tienen `role="listitem"`; ARIA inválido. Usar `<ul>/<li>`.
- `PaginaHallazgos.tsx:212` y `PaginaInformes.tsx:~172`: el `<nav>` del paginador usa el mismo `aria-label` que la tabla (`…lista.tabla`).
- `Campana.tsx`: el panel no se cierra al salir con Tab; `aria-controls` apunta a un id que no existe mientras está cerrado.
- `Sugerencia.tsx:16`: un `Tooltip.Provider` por botón de ícono; debe haber uno solo en `AvisosProveedor`/raíz (pierde `skipDelayDuration`).
- No hay `prefers-reduced-motion`: `sg-giro` gira indefinidamente (`ui/estilos.css:111`) y hay transiciones (`estilos.css:554`).
- `index.html` fija `<title>SIGAUD</title>`; no cambia por ruta (WCAG 2.4.2).
- El mensaje de error del campo (`role="alert"` en cada `CampoTexto`) y el error del `Modal` (`role="alert"`) pueden anunciarse dos veces.

### FE-16 (Baja) Textos fijos fuera de `es.json` (regla del proyecto)
`Tabla.tsx:33` "No hay registros"; `PanelLateral.tsx:64` "Cerrar" y `:55` "Volver"; `DialogoConfirmacion.tsx:33-35` "Confirmar/Cancelar/Entendido"; `Avisos.tsx:32,53` "Aviso" y "Avisos ({hotkey})"; `MapaCalor.tsx:34-35`; `api/mensajes.ts:34` " Falta: ". Los componentes de `@sigaud/ui` no pueden importar el `t()` de la app: recibir un objeto `textos` por contexto (`UiTextosProveedor`) o requerir las props.

### FE-17 (Baja) Cliente HTTP y reintentos
- `api/cliente.ts:84`: `JSON.parse(texto)` sin `try`. Una respuesta HTML de un proxy (502) lanza `SyntaxError`, que `textoDeFallo` convierte en `ERROR_INTERNO` genérico en lugar de `SIN_CONEXION`/error de servidor.
- `principal.tsx:14`: `retry:1` aplica también a 401/403/404/409; reintenta peticiones que no pueden mejorar. Usar `retry: (n, e) => !(e instanceof ErrorApi && e.estado < 500) && n < 1`. `refetchOnWindowFocus:true` ya es el valor por defecto.
- `RutaProtegida.tsx:19` redirige a `/ingreso` sin guardar la ruta; tras ingresar (`PaginaIngreso.tsx:43`) siempre va a `/`, así que se pierde el enlace profundo (por ejemplo, el de una notificación).
- `BarraLateral.tsx:23` consulta la bandeja completa cada 60 s solo para leer `total`, para todos los roles (aunque su menú no incluya la bandeja). Idealmente un endpoint de contador o `enabled` según permiso.
- El tablero (`['tablero', origen]`) no se invalida con las mutaciones de hallazgos/informes; solo lo protege `staleTime:15s`.

### FE-18 (Baja) Detalles de la lista de hallazgos
`PaginaHallazgos.tsx:104-125`: la columna "Avance" está después de la columna de acciones "Ver detalle" (probable orden invertido). `PanelHallazgo.tsx:12-13` intercambia dos `PanelLateral` distintos (cargando → `DetalleHallazgo`), lo que remonta el diálogo y reinicia el foco; el panel debe ser uno solo y su contenido cambiar. El nombre `PaginaHallazgos`/`PaginaInformes` designa a la vez la interfaz de datos (`api.ts`) y el componente de pantalla.

### FE-19 (Baja) CSS
Orden y especificidad correctos (sin `!important`, selectores planos). Pendientes: 12 colores literales fuera de `tokens.css` (`#fff` ×10, `#d6e6e6`, `#f9fbfb` en `ui/estilos.css:286`, `rgb(…/16%)` en `estilos.css:449`, la cortina `rgb(11 59 60/.45)` duplicada en `estilos.css:568` y `ui/estilos.css:327`): crear `--sobre-marca`, `--fila-hover`, `--cortina`. Escala de `z-index` repartida y sin tokens: 50 (campana) = 50 (capa de modal), 51, 55, 60, 100, 200, 300; definir `--z-*`. `estilos.css` web (1004 líneas) mezcla 13 secciones de features; mover cada una a un CSS por feature importado desde su página. `.sg-boton--peligro-solido` se usa desde `DialogoConfirmacion` (no es muerta); no se halló CSS muerto relevante (script: 228 clases, 0 huérfanas). `.sg-modal` usa `100vh` (en móvil, `dvh`).

## 3. Componentes a extraer o unificar en `@sigaud/ui`

| Componente | API propuesta | Reemplaza |
|---|---|---|
| `Paginador` | `{ pagina, paginas, alCambiar(n), etiqueta }` | Tres paginadores copiados (`PaginaHallazgos.tsx:211`, `PaginaInformes.tsx:~170`, `PestanaCambios.tsx:119`) |
| `EstadoConsulta` | `{ consulta, vacio?: ReactNode, cargandoTexto, errorTexto, children(datos) }` | Bloques isPending/isError/refetch (9 archivos con `refetch()`, 32 `role="status"`) |
| `BarraFiltros` + `useFiltrosUrl` | `useFiltrosUrl(esquema)` → `[filtro, cambiar]`; `<BarraFiltros>` solo layout | `informes__filtros` y los `useState` de filtros |
| `EnlaceBoton` | `{ to \| href, variante, tamano, icono, externo }` (usa `Link` o `<a>`, `rel` automático) | 9 usos de `sg-boton … asistente__enlace` |
| `Campo` (base) | `{ etiqueta, ayuda, error, etiquetaOculta, children(propsAria) }` | Estructura repetida en `CampoTexto`, `CampoSeleccion`, `CampoAreaTexto` |
| `SelectorArchivos` | `{ etiqueta, multiple, accept, cargando, alElegir(File[]) }` | Input oculto + botón en `TarjetaEvidencias.tsx:180`, `PaginaInforme.tsx:420`, `PestanaCooperativa.tsx:110` |
| `DialogoFormulario` | `{ titulo, descripcion, alEnviar(): Promise<void>, textoAccion, children }` con estado `enviando/error` interno | 28 `Modal` con `Cancelar + acción` (`DialogoTexto` queda como caso particular) |
| `ListaDescripcion` | `{ filas: {termino, valor, oculto?}[] }` | `dl.paar__datos` (11 usos) |
| `PildoraEstado` | `crearPildoraEstado(mapaTonos, prefijoTexto)` | `Etiquetas.tsx`, `EstadoInforme.tsx`, `EstadoPlan.tsx`, 3 mapas más de `TonoPildora` |
| `CampoGuardable` | mover desde `configuracion/` | uso en paar |
| `AccionesRegistro` (app) | descriptor de acciones por permiso (FE-04) | 10 bloques condicionales |
| `src/formato.ts` (app) | funciones de FE-14 | 13 `Intl` y 8 parseos de fecha |
| `ErrorBoundary` + `useRestaurarFoco` + `useRestaurarScroll` | ver FE-01, FE-02, FE-03 | infraestructura ausente |

## 4. Plan de refactor priorizado y seguro

Regla general: antes de cada paso ejecutar `npm run lint && npm run typecheck && npm run test`. Las pruebas usan roles accesibles (`getByRole` ≈ 500 usos; solo una consulta por clase CSS, `paar.prueba.tsx:1421`), por lo que cambios internos de marcado son seguros siempre que se conserven roles y nombres.

1. **Infraestructura transversal sin cambios visuales** (riesgo bajo): `ErrorBoundary` (FE-01), `useRestaurarFoco` en `Modal`/`PanelLateral`/`DialogoConfirmacion` con prueba (FE-03), reinicio de scroll y `document.title` en `Disposicion` (FE-02), `tabIndex` en `Tabla` (FE-15), `placeholderData` en `useCambios` (FE-06), clave de consulta de hallazgos (FE-07), `try` en `cliente.ts` y `retry` (FE-17). Añadir una prueba por cada uno.
2. **`src/formato.ts`** (FE-14): reemplazo mecánico archivo por archivo. Las pruebas ven el texto formateado; si un formato no cambia, no se rompe nada.
3. **Carga**: `lazy` para ingreso, instalación y pestañas de `PaginaPlan` (FE-08). Las pruebas con `Suspense` necesitan `await findBy…`; revisar `disposicion.prueba.tsx` y `ingreso.prueba.tsx`.
4. **`Paginador`, `EstadoConsulta`, `EnlaceBoton`** (FE-10, FE-13): introducirlos en un feature (hallazgos), verificar, extender al resto.
5. **Mover CSS genérico a `@sigaud/ui`** con prefijo `sg-` y eliminar `informes__*`/`paar__datos`/`configuracion__campos` de uso transversal; luego tokens de color y z-index (FE-13, FE-19). Un commit por clase renombrada.
6. **URL como estado** (FE-05): primero hallazgos e informes (`useFiltrosUrl`), luego pestañas y dashboard. Las pruebas actuales montan con `MemoryRouter`; basta con inicializar sin parámetros.
7. **`crearHookCambio`** (FE-12) y **`DialogoFormulario` + validación por campo** (FE-11), empezando por `informes/Dialogos.tsx`.
8. **Dividir `DetalleHallazgo` y `DetalleInforme`** (FE-04) usando los descriptores; es el paso de mayor riesgo, por eso va al final, cuando ya existen `DialogoFormulario` y `AccionesRegistro`. Mantener el orden de los botones y los nombres accesibles para no romper `hallazgos.prueba.tsx` (1595 líneas) ni `informes.prueba.tsx`.
9. **Pendientes de baja prioridad**: textos de `@sigaud/ui` en `es.json` (FE-16), un único `Tooltip.Provider`, `prefers-reduced-motion`, endpoint/permiso para el contador de la bandeja, `sourcemap:'hidden'`, orden de columnas de hallazgos (FE-18), dividir los dos archivos de prueba de >1500 líneas por flujo.

## 5. Lo que está bien

Código en español y sin `any`; `es.json` completo; `Tabla` responsiva con `data-etiqueta`; `Pildora` con texto además de color; enlace "Saltar al contenido"; `aria-busy` y `type="button"` por defecto en `Boton`; `placeholderData: keepPreviousData` en listas; `rel="noopener noreferrer"` en todos los `target="_blank"`; invalidaciones centralizadas por raíz de clave (`['paar']`, `['hallazgos']`, `['informes']`); `refetchInterval` solo en bandeja y notificaciones (sin polling en segundo plano); gráficos del dashboard propios y sin dependencia nueva.
