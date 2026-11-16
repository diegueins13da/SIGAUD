# Auditoría UX/UI de SIGAUD

Auditoría de solo lectura, 13/11/2026, contra la aplicación en `http://localhost:3000` (build de producción, datos ficticios).

**Leyenda de evidencia:** [E] comprobado en ejecución (DOM, captura o comportamiento). [C] solo en código.

**Límites:** el navegador integrado era compartido y la sesión cambió bajo mis pies (apareció Gerencia sin que yo la abriera, luego Jefatura, Administrador y Auditado). Recorrí en ejecución Jefatura, Administrador, Auditado y una vista de Gerencia. Auditor y Consejo los evalué solo por código, porque el límite de intentos de ingreso devolvió 429. La emulación móvil dio mediciones inconsistentes, así que lo móvil es parcial. No confirmé acciones que cambian datos.

## 1. Resumen ejecutivo

El diseño visual es coherente y sobrio: tokens claros, tipografía legible, contraste correcto en las pantallas muestreadas, foco visible, enlace "Saltar al contenido", pestañas y paneles con Radix (teclado y ARIA razonables) y textos en un español de trato respetuoso. La estructura (menú por permisos, "Por aprobar", paneles) sigue la guía 06.

Pero hay un defecto de base que invalida el uso real: **el contenido no se puede desplazar en pantallas con más contenido que alto** (UX-01). Una lista de 20 hallazgos, las actividades del PAAR o una Metodología larga quedan cortadas sin forma de llegar al final, incluida la paginación. Detrás hay brechas de orientación (migas de pan de un nivel, tabs y filtros que no viven en la URL), acciones deshabilitadas o habilitadas sin explicar por qué, secciones vacías ("en construcción") en el menú de Administración y Reportes, y un posible alcance de datos mal resuelto para el Auditado.

**Veredicto:** buena base visual, no apto para primera salida hasta corregir UX-01 a UX-05. El resto son mejoras de claridad y de primer uso.

## 2. Hallazgos

### UX-01 · Crítica · El scroll vertical no funciona en páginas largas
- **Dónde:** `apps/web/src/estilos.css:10-44` (`.shell`, `.shell__principal`, `.shell__contenido`). Pantallas afectadas: Hallazgos, PAAR › Actividades, Configuración › Metodología y cualquier página más alta que la ventana.
- **Evidencia [E]** (viewport 1440×900):
  - En `/paar/2026` pestaña Actividades, `.shell__principal` mide 2232 px dentro de un `.shell` de 900 px. `main` mide 2176 de alto y su `scrollHeight` es igual a su `clientHeight`, así que no desplaza. La rueda del mouse no mueve nada y las filas posteriores a U10 no se ven. En `/hallazgos`, `main` mide 2019 px y tampoco desplaza, así que filas y paginación quedan inalcanzables.
  - En `/dashboard`, `scrollHeight` del documento es 1157 y al desplazar se mueve el `.shell` completo: la barra superior queda a -257 px y debajo queda un hueco en blanco.
- **Causa probable:** la fila de la grilla es `auto`, así que crece con el contenido. `.shell__contenido` (`flex:1; overflow-y:auto`) no tiene `min-height:0`.
- **Impacto:** el usuario no ve la mayor parte de los datos ni el botón "Guardar" de Metodología. Es el principio 06 §2 ("solo el contenido tiene scroll") roto. Los tests de jsdom no lo detectan.
- **Recomendación:** añadir `grid-template-rows: minmax(0,1fr)` a `.shell` y `min-height:0` a `.shell__principal` y `.shell__contenido`. Agregar una prueba E2E (Playwright) que verifique que `main.scrollHeight > clientHeight` permite hacer scroll con la barra superior fija.

### UX-02 · Alta · "Mis hallazgos" del Auditado muestra hallazgos de todas las áreas
- **Dónde:** `/mis-hallazgos` reutiliza `PaginaHallazgos` (`aplicacion.tsx:65`).
- **Evidencia [E]:** con la sesión de `crios` (Auditado, Jefatura de TI), el título dice "Hallazgos — Seguimiento de los hallazgos de todos los informes" y la API devolvió 23 hallazgos de 5 áreas (4 son de su área). Tiene además "Exportar a Excel" y filtro "Tipo de auditoría". El ADR de `12_DECISIONES.md:178` dice "un auditado solo ve su cargo".
- **Impacto:** confusión (no es "mis" hallazgos) y posible exposición de información entre áreas. Pasar al auditor de seguridad.
- **Recomendación:** filtrar por cargo en el backend. En la interfaz, otro título ("Mis hallazgos"), subtítulo y filtros propios (por estado y plazo), y ocultar la exportación a Excel si no corresponde.

### UX-03 · Alta · Secciones de menú vacías: Reportes y las 8 de Administración
- **Dónde:** `aplicacion.tsx:72` (`PaginaEnConstruccion`), `navegacion.ts:62-111`.
- **Evidencia [E]:** el Administrador aterriza en "Cargos y titulares" con "Esta sección se está construyendo". Los 8 ítems de su menú son iguales. "Reportes" muestra lo mismo a Jefatura, Gerencia y Consejo.
- **Impacto:** un usuario nuevo concluye que el producto está roto. El Administrador no puede dar de alta usuarios ni cargos.
- **Recomendación:** ocultar del menú lo que no está construido (flag por ítem) o marcarlo "Próximamente" y deshabilitado. Si sale a producción, terminar al menos Usuarios y Cargos.

### UX-04 · Alta · No se explica por qué una acción está bloqueada, o se permite una que fallará
- **Evidencia [E]:**
  - En `/informes/:id` (INF2026-3) "Emitir informe" está habilitado (verde, `disabled=false`) mientras la tarjeta dice "Faltan requisitos para emitir: papeles con visto bueno 1 de 2; reunión de cierre registrada". `PaginaInforme.tsx:295-303` solo oculta o muestra el botón. Contradice 06 §1.4 ("Aún no se puede emitir: 2 papeles sin visto bueno").
  - En PAAR › Actividades, 3 de 4 iconos por fila están `disabled` sin motivo visible (`PestanaActividades.tsx:180-197`). Radix Tooltip no se activa sobre un `<button disabled>`: ni el mouse ni el teclado dan ninguna explicación.
  - En Informes, "Quitar" (papel de trabajo) es un botón secundario sin estilo de peligro, pegado a "Dar visto bueno".
- **Impacto:** clics frustrados y errores tardíos del servidor.
- **Recomendación:** botón con `aria-disabled` y un tooltip o texto con el motivo ("Faltan: 1 papel sin visto bueno"). Que "Emitir" quede deshabilitado con el motivo. "Quitar" en variante `danger` y con confirmación.

### UX-05 · Alta · Orientación: migas de un solo nivel y menú sin resaltar en rutas profundas
- **Dónde:** `Disposicion.tsx:47-48` (busca `startsWith` en el menú) y `BarraSuperior.tsx`.
- **Evidencia [E]:**
  - `/informes/:id/encuesta` (Auditado) muestra solo "Horizonte Andino" en la barra, sin menú resaltado y sin enlace de regreso.
  - `/paar/2026` muestra "PAAR", no "PAAR › 2026".
  - El detalle de hallazgo siempre ofrece "Volver a los hallazgos" aunque se llegó desde "Por aprobar" o desde un informe.
  - Con el Auditado, `/hallazgos/:id` no resalta nada.
- **Recomendación:** migas jerárquicas con el nombre del registro (Hallazgos › INT2026-2-03). Que "Volver" use `navigate(-1)` con respaldo a la lista. Mapear rutas hijas a su ítem de menú.

### UX-06 · Alta · Pestañas, filtros y páginas no viven en la URL
- **Dónde:** `PaginaPlan.tsx:24`, `PaginaConfiguracion.tsx:15` (`useState`) y `PaginaHallazgos.tsx:38-44`. No hay ningún `useSearchParams` en `apps/web/src` [C].
- **Impacto:** al abrir un hallazgo y volver se pierden los filtros y la página. Recargar vuelve a "Resumen". No se puede compartir un enlace a "Plan 2026 › Actividades". El botón Atrás del navegador sale del módulo.
- **Recomendación:** persistir `?pestana=`, `?estado=&riesgo=&pagina=` en la URL.

### UX-07 · Media · Dos puertas distintas al mismo detalle
- **Evidencia [E]:** en Hallazgos, el código abre la página completa y "Ver detalle" abre un panel lateral. En Informes, el código y "Abrir" hacen lo mismo. El botón "Ver detalle" ocupa dos líneas y el código se parte ("INT2026-" / "1-05").
- **Recomendación:** una sola acción primaria (clic en la fila abre el panel; "Abrir en pantalla completa" dentro). Código sin cortes (`white-space:nowrap`). Quitar la columna de botón.

### UX-08 · Media · Lista de hallazgos con poca capacidad de búsqueda
- **Evidencia [E][C]:** 4 selects (estado, riesgo, tipo de auditoría, alerta). No hay búsqueda por texto, ni filtro por área, informe o responsable, ni orden por columna. La cabecera de la columna de acciones está vacía (`<th>` sin texto). La paginación solo está al pie. En móvil los 4 selects ocupan media pantalla antes del primer resultado.
- **Recomendación:** buscador, filtro por área, orden por plazo, chips de filtros activos y una fila de filtros colapsable en móvil.

### UX-09 · Media · Iconografía y densidad en acciones de tabla
- **Evidencia [E]:** en Actividades hay 4 a 5 `BotonIcono` de 32 px por fila que se parten en dos líneas; solo se distinguen por tooltip (Reabrir, Cerrar, Revertir, Calendario, Cancelar). En Equipo, el ícono "power" sirve para activar o desactivar sin mostrar estado.
- **Recomendación:** dejar 1 acción primaria visible con texto ("Iniciar", "Cerrar trabajo") y el resto en un menú "⋯". Alinear iconos con la tabla de equivalencias 06 §4.

### UX-10 · Media · Pestaña "Matriz de riesgos" mal ordenada y con avisos obsoletos
- **Evidencia [E]:** la pestaña apila: alerta roja "Sin trabajo en el plan: U11 Falta justificar", alerta ámbar "Orden sugerido" (5 líneas), tabla "Prioridad por riesgo", la matriz propiamente dicha y el mapa de calor. Los mismos 10 códigos U aparecen en tres tablas. Todo ello en el plan 2026, que ya está **enviado** al ente de control.
- **Recomendación:** matriz y mapa de calor primero; los avisos como un resumen plegable. Mostrar los avisos solo en Borrador.

### UX-11 · Media · Configuración: guardado inconsistente y pestañas cajón de sastre
- **Evidencia [E]:**
  - Cooperativa, Equipo y Plazos guardan al salir del campo (autosave), pero Metodología dice "Todo se guarda junto, con el botón de abajo", que además queda inalcanzable por UX-01.
  - "Aprobación y plazos" mezcla órgano aprobador, firmas, plazos de hallazgos, priorización, patrones de código y retención.
  - "Normativas e indicadores" junta dos catálogos.
  - Campos truncados: "Nombre del ente de control" ("Superintendencia de Economía Popu…") y "Cartera".
  - Etiquetas redundantes ("Impacto: Nombre 1").
  - "Equipo" en Configuración compite con "Usuarios y roles" en Administración.
- **Recomendación:** un solo modelo de guardado (o autosave con indicador "Guardado" visible) y pestañas por tema (Cooperativa · Equipo · Riesgo · Plazos y códigos · Normativas · Indicadores).

### UX-12 · Media · El Dashboard no es navegable
- **Evidencia [E][C]:** KPIs ("Vencidos 1", "Por vencer 4") y barras no son enlaces (sin `<a>` en el dashboard). Etiquetas truncadas ("Esperan al órgano aprob…"). La lectura "Sin plan · responder" no se entiende sin contexto.
- **Recomendación:** cada KPI y barra lleva a `/hallazgos?estado=…`. Mostrar etiquetas completas con tooltip. Las preguntas como título de gráfico son un acierto.

### UX-13 · Media · Detalles que confunden al Auditado y al usuario nuevo
- **Evidencia [E]:**
  - En el hallazgo, el `h1` es el código y el título queda como subtítulo gris. La página son ~8 tarjetas en una columna larga (contra 06 §1.2).
  - Evidencias con "Huella SHA-256" y "Enlace".
  - Resumen del PAAR con "Origen: En blanco", "Segmento: 2" y "Carpeta de archivos 2026/INF2026-3" sin explicación.
  - La encuesta dice "respuestas anónimas" pero encabeza "Área: Jefatura de TI".
- **Recomendación:** título descriptivo como `h1` con el código como etiqueta. Pestañas Resumen / Plan / Evidencias / Historial. Ocultar la huella tras "Detalles técnicos". Aclarar la promesa de anonimato.

### UX-14 · Media · Menú: nombres y agrupación
- **Evidencia [E]:** "PAAR" y "Dashboard" son siglas y anglicismos (el código usa "tablero"). El menú de Administración son 8 ítems planos. "Hallazgos" y "Mis hallazgos" usan el mismo ícono. Falta el buscador de la barra superior que promete 06 §2. La campana no tiene "Ver todas".
- **Recomendación:** ver el mapa propuesto (sección 3).

### UX-15 · Baja · Ingreso y primer uso
- **Evidencia [E][C]:** la pantalla solo dice "Ingreso a SIGAUD", sin nombre ni logo de la cooperativa. No tiene "mostrar contraseña", ni orientación de recuperación ("contacte al Administrador"). "Este dato es obligatorio" es el único mensaje de validación. No hay orientación de bienvenida en la primera pantalla del rol (por ejemplo, tres pasos en un PAAR vacío).
- **Recomendación:** usar `organizacion.nombre` y el logo, añadir el ojo de contraseña y una línea de ayuda.

### UX-16 · Baja · Consistencia y textos
- **Evidencia [E][C]:**
  - Tres formatos de fecha: "5 dic 2026", "09/12/2025" y "2025 12 12" (lista de planes del PAAR). 06 §6 pide `dd/mm/aaaa`.
  - `PanelLateral.tsx:55,64` tiene "Volver" y "Cerrar" fijos fuera de `es.json`.
  - La página "Sin acceso" repite el título dos veces (`h1` y `EstadoVacio`).
  - El tooltip "Cerrar" aparece permanentemente al abrir el panel, porque el foco inicial cae en ese botón.
- **Recomendación:** un formateador único de fechas y mover los textos a `es.json`. Enfocar el título del panel.

### UX-17 · Baja · Formularios
- **Evidencia [C]:** `Campo*` no marca obligatorios ni usa `aria-required`. La validación es solo al enviar. Los motivos o notas son `textarea`, bien.
- **Recomendación:** "(obligatorio)" cuando no sea evidente y validación al salir del campo, como indica 06 §6.

### UX-18 · Baja · Estados de carga y accesibilidad residual
- **Evidencia [E][C]:** "Cargando…" es texto plano sin esqueleto; cada pestaña del PAAR lo muestra un instante. No hay `prefers-reduced-motion` en CSS. Los objetivos táctiles son de 32 px, y bajan a 44 solo en móvil, por diseño.
- **Positivo:** foco visible global, skip link, `role="alert"` en errores, tabs y diálogos con Radix, contraste ≥ 4.5:1 en `/hallazgos`.

## 3. Mapa de navegación propuesto

Se mantiene la regla "el menú sale de permisos". Cambios: nombres sin siglas, grupos y ocultar lo no construido.

| Rol | Grupo "Mi trabajo" | Grupo "Auditoría" | Grupo "Administración" |
|---|---|---|---|
| Jefatura de Auditoría Interna | Pendientes de aprobación (con contador) | Tablero · Plan anual (PAAR) · Informes · Hallazgos · Reportes | Configuración |
| Auditor | Pendientes de aprobación | Tablero · Plan anual (PAAR) · Informes · Hallazgos · Reportes | — |
| Gerencia / Consejo | Pendientes de aprobación | Tablero · Plan anual (PAAR) · Hallazgos · Reportes | — |
| Auditado | Mis pendientes (con contador) · Mis hallazgos | — | — |
| Administrador | — | — | Usuarios y roles · Cargos y titulares · Correo · Almacenamiento · Autenticación · Reglas de alerta · Bitácora · Sistema |

- Para el Administrador agrupar en "Personas" (Usuarios, Cargos), "Sistema" (Correo, Almacenamiento, Autenticación, Sistema) y "Control" (Reglas de alerta, Bitácora).
- Aterrizaje por rol: Jefatura, Auditor, Gerencia y Consejo a "Pendientes de aprobación"; Auditado a "Mis pendientes"; Administrador a Usuarios y roles.
- "Equipo" de Configuración se renombra "Equipo de auditoría" para distinguirlo de "Usuarios y roles".

## 4. Los 10 cambios de mayor impacto

1. **Arreglar el scroll del `shell`** (UX-01): `minmax(0,1fr)` y `min-height:0`, más prueba E2E. Sin esto no hay producto.
2. **Corregir el alcance del Auditado** (UX-02): backend por cargo, y pantalla propia "Mis hallazgos".
3. **Ocultar o marcar lo "en construcción"** (UX-03) y terminar Usuarios y Cargos.
4. **Acciones con motivo**: botones con `aria-disabled` y razón visible; "Emitir" bloqueado hasta cumplir requisitos (UX-04).
5. **Migas jerárquicas, "Volver" real y menú resaltado en rutas hijas** (UX-05).
6. **Estado en la URL**: pestañas, filtros y página (UX-06).
7. **Una sola puerta al detalle y una lista de hallazgos con búsqueda y orden** (UX-07, UX-08).
8. **Dashboard con enlaces a la lista filtrada** (UX-12).
9. **Reordenar la Matriz y la Configuración** (UX-10, UX-11), con un modelo de guardado único y avisos solo en Borrador.
10. **Renombrar y agrupar el menú, y suavizar el primer uso**: nombres en español, ingreso con marca, formateador de fechas único y textos en `es.json` (UX-14 a UX-17).
