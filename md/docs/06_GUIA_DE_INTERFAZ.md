# 06 · Guía de interfaz y experiencia de usuario

La referencia visual es el **prototipo navegable** (Claude Design). Esta guía fija las reglas para que la implementación sea consistente.

## 1. Principios

1. **Herramienta de trabajo, no de compliance.** Las pantallas responden "¿qué tengo que hacer hoy?". Los **pendientes de acción** (arriba de cada pantalla) y los estados con color son el centro.
2. **Una pantalla, una tarea.** Si una vista obliga a mucho *scroll*, se divide en pestañas. Ejemplo: Cronograma y Actividades van separados.
3. **Toda acción se puede corregir:**
   - toda eliminación pide confirmación y dice qué más se afecta;
   - todo envío se puede retirar mientras nadie lo revise;
   - cada cambio en un plan aprobado pide un motivo.
4. **Mostrar el porqué.** Si un botón está deshabilitado o una acción no procede, el sistema dice qué falta. Ejemplo: "Aún no se puede emitir: 2 papeles sin visto bueno".
5. **Sin datos fijos.** Todo nombre de cooperativa, rol, ente, órgano o nivel de riesgo sale de la configuración.

## 2. Estructura de pantalla (*app shell*)

- **Barra lateral fija**, plegable a solo íconos (estado recordado por usuario), con: logo o marca, la navegación del rol y un contador de pendientes en cada opción (PAAR, Informes y Hallazgos).
- **Barra superior fija** con:
  - la ruta: cooperativa · área › página;
  - el buscador;
  - la campana de notificaciones;
  - el usuario (nombre y rol, con el nombre configurado);
  - el botón de salir.
- **Cabecera de página** con título, subtítulo, acciones (botón principal a la derecha) y pestañas o segmentos.
- **Solo el contenido tiene *scroll***. La página completa nunca se desplaza.
- **Panel lateral (*drawer*)** a la derecha para **ver el detalle** de un registro (un hallazgo, los papeles de trabajo, una persona): flota con 12 px de margen y las mismas esquinas redondeadas del modal, 560 px de ancho en escritorio y pantalla completa, sin margen ni esquinas, en el celular.
- **Modales** para **crear y editar** (en todos los módulos, igual en Usuarios que en Cargos) y **diálogo de confirmación** para acciones destructivas. El panel lateral nunca contiene un formulario de edición: ofrece acciones que abren un modal. Toda fila de una tabla de administración lleva su botón de editar.

### Navegación por rol

| Rol | Menú |
|---|---|
| Auditor | Dashboard · PAAR · Informes · Hallazgos · Reportes |
| Auditoría Interna | Lo mismo + Configuración |
| Auditado | Mi panel, Mis hallazgos |
| Gerencia / Consejo | Dashboard · PAAR · Informes · Hallazgos · Reportes |
| Administrador | Personas (con la ventana Áreas) · Correo saliente · Almacenamiento · Autenticación · Reglas de alerta · Bitácora · Sistema |

El menú se decide por **permisos** (`GET /autenticacion/sesion`), no por el nombre del rol. "Informes" lo ve quien puede verlos (`informe.ver`): Auditor y Jefatura los elaboran; Gerencia y el órgano aprobador ven los emitidos para dar su acuse. "Bitácora" es del Administrador. El Auditado ve "Mis hallazgos" en lugar de "Hallazgos" y entra por "Mi panel" (`tablero.ver_mi_area`): el resumen de su área, solo de lectura.

### Pestañas del PAAR

Resumen · Matriz de riesgos · Cronograma · Actividades · Recursos · Indicadores · Cambios.

## 3. Identidad visual

### Colores (tokens en `packages/ui/src/tokens.css`)

| Token | Valor | Uso |
|---|---|---|
| `--brand-900` | `#0B3B3C` | Barra lateral, títulos fuertes |
| `--brand-600` | `#0E7C7B` | Botón principal, enlaces, foco |
| `--brand-700` | `#0B6665` | *Hover* del botón principal |
| `--accent` | `#0E7C7B` (teal de marca, ADR-076) | Marca del menú, contadores de pendientes; texto `--accent-texto` (blanco) encima |
| `--ink` | `#172426` | Texto principal |
| `--ink-2` | `#3B4C4E` | Texto secundario |
| `--muted` | `#5A6B6D` | Texto auxiliar (contraste ≥ 4.5:1 sobre blanco) |
| `--line` | `#DDE4E4` | Bordes |
| `--line-soft` | `#EDF1F1` | Separadores de filas |
| `--bg` | `#F4F7F7` | Fondo de la aplicación |
| `--surface` | `#FFFFFF` | Paneles |

### Colores de estado (siempre acompañados de texto o ícono)

| Estado | Fondo | Texto | Punto / barra |
|---|---|---|---|
| Vencido / error / eliminar | `#FDECEA` | `#8F2419` | `#C0392B` |
| Por vencer / pendiente | `#FFF3E0` | `#7A4A00` | `#D98A00` |
| En plazo / información | `#E8F0FA` | `#1D4F8A` | `#2E6FB7` |
| Completado / aprobado | `#E7F4EC` | `#14532D` | `#1E8A4C` |
| Riesgo asumido / discrepancia | `#F1ECF8` | `#4A2C82` | `#7B5BB5` |
| Neutro / borrador / desestimado | `#EEF2F2` | `#3B4C4E` | `#8D9A9C` |

Los colores de los **niveles de riesgo** los elige la cooperativa entre seis tonos: verde, amarillo, naranja, rojo, morado y azul. Cada tono es un trío de fondo, texto y relleno definido en los tokens.

### Tipografía

- **Public Sans** (Google Fonts, empaquetada localmente: no se carga desde Internet porque el servidor puede no tener salida). Pesos 400, 600, 700 y 800.
- Escala: título de página 24/700 · título de panel 16/700 · cuerpo 14/400 · auxiliar 12–13 · etiquetas en mayúsculas 11/700 con tracking de 0.06em.
- Las cifras de los KPI van en 28–32/800, con `font-variant-numeric: tabular-nums` en tablas y cifras.

### Formas y espaciado

- Radio: paneles 12 px · botones y campos 8 px · *pills* 999 px.
- Espaciado en múltiplos de 4. Paneles con un *padding* de 16–20 px.
- Sombra solo en *drawer*, modal y *tooltip*. Los paneles usan borde, sin sombra.

## 4. Componentes (`packages/ui`)

| Componente | Reglas |
|---|---|
| **Button** | Variantes `primary` (verde petróleo), `secondary` (borde), `success` (verde), `danger` (borde rojo) y `danger-solid` (confirmaciones). Alto 40 px (36 en tablas). Ícono a la izquierda opcional. Un solo `primary` por zona |
| **IconButton** | 32 × 32 px, borde 1 px, ícono de 16 px. Variantes `default`, `primary`, `success`, `danger`. Siempre con `aria-label` y **tooltip** al pasar el mouse o con el foco del teclado (ver abajo). Se usa en las columnas de acciones de las tablas |
| **Tooltip** | Fondo `--brand-900`, texto blanco 12/600, radio 6 px, aparece encima y alineado a la derecha del ícono, con un retraso de 300 ms. En pantallas táctiles no se usan IconButtons sueltos: se muestran botones con texto |
| **Pill / Badge** | Estado con punto de color y texto; nunca solo color |
| **Table** | Cabecera gris claro con etiquetas en mayúsculas, filas de 52 px o más, *hover* suave y la columna de acciones a la derecha con IconButtons. El encabezado queda **fijo y opaco** al desplazar, pegado al borde de la hoja de contenido (sin dejar ver filas por encima). En el celular se convierte en **tarjetas** |
| **Drawer** | Cabecera con código, estado y acciones del registro (Editar, Eliminar, Reabrir…), secciones con títulos, pie fijo con las acciones del rol y botón "Volver" cuando se abre desde otro *drawer* |
| **Modal** | Título, subtítulo explicativo, cuerpo y pie con Cancelar y la acción principal. El error de validación se muestra arriba del pie, en rojo. **Un clic fuera de la ventana no la cierra** (un toque por error no debe hacer perder lo escrito): se cierra con **Cancelar** o con `Esc`. Lo mismo vale para el diálogo de confirmación y el panel lateral (que se cierra con «Cerrar») |
| **ConfirmDialog** | Ícono de advertencia, título "Eliminar …", texto con las consecuencias y botones Cancelar / acción en `danger-solid`. Variante informativa con un solo botón ("Entendido") para explicar por qué no se puede |
| **Toast** | Abajo al centro; 6–9 s; uno a la vez. No tiene botón "Deshacer" (ver 02 §7) |
| **EmptyState** | Mensaje y acción sugerida ("No tiene nada pendiente ✓") |
| **CampoAreaTexto** | Texto de varias líneas (mínimo 3), con etiqueta, ayuda y error como `CampoTexto` |
| **CampoSeleccion** / **CasillaVerificacion** | Lista desplegable nativa y casilla con su texto; misma etiqueta, ayuda y error que `CampoTexto` |
| **CampoTexto** | Etiqueta encima, ayuda y error debajo (`role="alert"`), `aria-invalid` y `aria-describedby` enlazados |
| **CabeceraPagina** | Título (`h1`), subtítulo y acciones a la derecha |
| **Stepper** (`Pasos`) | Flujo del PAAR (Borrador → Aprobado → Enviado al ente de control), con un subtítulo por paso |
| **Gantt** | Una fila por actividad y 12 columnas de mes; barra con el color del nivel de riesgo. En borrador, clic en el mes para marcar y desmarcar, y clic en el nombre para editar. Las actividades **pendientes de aprobación** van con barra rayada y borde punteado ámbar |
| **HeatMap** (`MapaCalor`) | Matriz `n × n` según la escala configurada, con los códigos de las unidades en cada celda y el *tooltip* con I × P |
| **FileDrop** | Selección múltiple; muestra el nombre, el tamaño, el progreso, la huella SHA-256 abreviada y la versión |
| **Inbox item** | Etiqueta del tipo, título, subtítulo y botones de acción; enlaza al lugar exacto |

### Íconos

Línea de 2 px, 24 px de base, estilo Lucide. Equivalencias fijas:

| Acción | Ícono |
|---|---|
| Iniciar | ▶ (*play*) |
| Cerrar trabajo | círculo con ✓ |
| Reprogramar | calendario con flecha |
| Recordatorio | campana |
| Editar | lápiz |
| Eliminar | papelera |
| Cancelar | círculo tachado |
| Revertir | flecha circular hacia atrás |
| Reabrir | flecha circular hacia adelante |
| Aprobar / Rechazar | ✓ / ✗ |
| Hallazgos | lista |
| Control del informe | portapapeles con ✓ |
| Papeles | carpeta (con número) |
| Enviar | avión de papel |
| Cambiar titular | flechas de intercambio |
| Suplente | persona con + |

## 5. Gráficos (dashboard)

- **Cada gráfico responde una pregunta de gestión**, escrita como su título (ADR-103). Sin tarjetas que solo muestren un número: un número va en la franja de indicadores, con su meta y su semáforo.
- **Pantalla «Resumen» con desplazamiento vertical permitido** (decisión del 17/12/2026): franja de cuatro indicadores con mini gráfica de su serie en abiertos y vencidos, gráficas grandes (línea, dona y barras) para leerlas sin ampliar; una fila con «¿Dónde están los hallazgos abiertos?» (barras apiladas por área y riesgo alto, medio y bajo) y «¿Mejoramos o empeoramos?» (línea de abiertos y vencidos por mes); y una fila con «¿Dónde se atascan los abiertos?» (dona por etapa) y el cumplimiento de compromisos por área frente a la meta (barras con marca de meta).
- **Escala:** el dashboard se dibuja al 80 % (`zoom` en `.dashboard-escala`) para que se vea completo sin ajustar el zoom del navegador. Aplica a todas sus pestañas.
- **Pestañas con gráficas (ADR-104):** cada pestaña muestra sus datos en gráficas Chart.js. Hallazgos: estado, antigüedad y áreas con vencidos, con la lista de críticos. Plazos: respuesta, cierre y reprogramaciones, con la cantidad de casos en cada barra. PAAR: avance, atrasados y cobertura por riesgo. Decisiones: cuellos y riesgos asumidos. Informes: avance por informe, en proceso y acuses. El texto se limita a título y a una frase de ayuda.
- **Pestañas:** Resumen · Hallazgos (estados, antigüedad de vencidos, acciones requeridas) · Plazos (respuesta, cierre y reprogramaciones frente al plazo) · PAAR y cobertura · Decisiones (embudo por estado y dona de riesgos asumidos) · Informes (avance por informe, informes en proceso y acuses).
- **Librería:** los gráficos del dashboard usan Chart.js (ADR-104), con los colores del prototipo: azul para abiertos, rojo para vencidos, verde, ámbar y rojo para cumplimiento frente a la meta. Cada gráfico tiene texto alternativo.
- **Tipos de gráfico:** barras horizontales para comparar categorías; barras apiladas para partes de un total por área; línea para tendencias mensuales; dona solo para repartir un total en 2 a 4 partes; barras con marca de meta para cumplimiento y plazos.
- Los colores de estado siguen §3. Cada gráfico tiene leyenda y los números escritos; el color nunca es el único dato.

## 6. Formularios

- La etiqueta va encima del campo y la ayuda debajo, en gris. Los campos obligatorios se marcan con texto ("obligatorio") cuando no es evidente.
- Validación al enviar y al salir del campo, con un mensaje concreto. Ejemplo: "La fecha debe ser posterior a hoy".
- Los campos de motivo o justificación son `textarea` de al menos 3 líneas.
- En la configuración, los cambios se guardan al salir del campo (*autosave*) y se confirman con un toast "Guardado". Los cambios que afectan a todo, como el tamaño de la escala, piden confirmación.
- Fechas en el formato `dd/mm/aaaa` en pantalla, con un selector nativo.

## 7. Textos y tono

- Español de Ecuador con trato de **usted**. Verbos de acción en los botones: "Aprobar plan anual", "Responder al hallazgo", "Enviar a revisión".
- Siempre se dice **qué pasará**. Ejemplo: "Al aprobar, el plan queda bloqueado; los cambios necesitarán aprobación".
- Sin jerga técnica para el auditado. Glosario visible: "Plan de acción", "Fecha compromiso", "Evidencia".
- Los nombres configurables (ente de control, órgano aprobador, roles, niveles) se insertan desde la configuración, nunca escritos dentro del componente.

### Nomenclatura de títulos y encabezados

- Títulos cortos y directos: sin artículos ni preposiciones cuando la comprensión no se pierde. Cada palabra con mayúscula inicial: "Responsable Área", "Administración Usuarios", "Gestión Áreas", "Registro Hallazgos", "Asignación Responsable".
- Sin redundancia: un título no repite el de la pantalla o de la ventana que lo contiene (dentro de Reportes, la sección no se llama "Reportes de gestión", sino "Gestión").
- Se aplica a títulos de página, pestañas, tarjetas, ventanas, encabezados de tabla y etiquetas de campo. Los subtítulos y las explicaciones son frases completas y no siguen esta regla.
- El texto visible de un botón de acción ("Editar", "Eliminar") es un verbo corto; el título de la ventana que abre puede ser el sustantivo del caso ("Editar Carolina Ríos").
- El ícono de acción tiene como texto accesible y de sugerencia solo la acción ("Asignar Área"), sin el nombre de la persona. El nombre se ve en la fila.

### Estado de los botones de acción

- Cuando la acción ya tiene un resultado vigente, el botón cambia de color: "Asignar Área" se destaca si la persona ya es responsable de un área, y el botón "Responsable" del área se destaca si ya tiene responsable.
- Desactivar una cuenta solo se permite si la persona no tiene nada asignado (áreas ni suplencias). Si las tiene, el icono de desactivar se ve deshabilitado y la ventana explica qué cambiar primero en Áreas (ADR-097).
- Colores de botones de ícono y sugerencias (ADR-102): el botón de ícono cambia de color según su acción al pasar el mouse (primario, éxito o peligro, con su fondo de estado), y la sugerencia (*tooltip*) es sólida, con fondo `--brand-900` y texto blanco, como indica §4. La sombra lateral de las tablas sale de `--sombra-lateral`. Los iconos de acción tienen color según su significado: **editar** y **asignar** en neutro o teal; **desactivar** (reversible) en ámbar; **habilitar** en verde; **restablecer el doble factor** en teal; **eliminar** en rojo. En el dashboard, cada tarjeta de indicador tiene un borde izquierdo: neutro si no tiene meta, y verde, ámbar o rojo según el semáforo; la cifra toma el color del estado en verde y en rojo. Los botones de éxito y de peligro sólido oscurecen su fondo al pasar el mouse, con el mismo color de texto del estado, para que el contraste con el texto blanco se mantenga.
- Página de inicio por rol (ADR-100): al ingresar, cada rol llega a su página: Administrador a Sistema; Auditor, Jefatura de Auditoría y Gerencia al Dashboard; Auditado a Mi panel; Consejo de Vigilancia a Informes. Si esa página no corresponde por permisos, se usa la primera opción del menú.
- Alta y edición de personas (ADR-099): el **área de pertenencia** es obligatoria y se elige de las áreas existentes. El rol por defecto es Usuario; el rol Auditado no aparece en la lista: lo da el campo «Responde por el área» del alta o la asignación desde Áreas. Quien responde por un área muestra su rol como fijo, con la explicación.

## 8. *Responsive*

| Ancho | Comportamiento |
|---|---|
| ≥ 1200 px | Barra lateral expandida y tablas completas |
| 768–1199 px | Barra lateral plegada a íconos; las tablas se desplazan en horizontal |
| < 768 px | Barra lateral como menú desplegable; tablas como tarjetas; *drawer* a pantalla completa; botones con texto en lugar de IconButtons |

Margen lateral mínimo de 16 px. Sin *scroll* horizontal de la página.

## 9. Accesibilidad (WCAG 2.2 AA)

- Contraste de 4.5:1 en texto y de 3:1 en componentes.
- Foco visible: anillo de 2 px de `--brand-600` con 2 px de separación.
- Todo operable con teclado: `Tab`, `Enter`, `Esc` y flechas en las pestañas.
- `aria-label` en los IconButtons, `role="alert"` en los errores y `aria-live` en los toasts.
- El color nunca es el único indicador: siempre va con texto o ícono.
- Objetivos táctiles de 44 × 44 px o más en el celular.

## 10. Impresión y PDF

- Los reportes se generan en el servidor (pdfmake) con: el logo y el nombre de la cooperativa, la fecha de generación, el usuario, la numeración de páginas y la leyenda "Documento generado por SIGAUD".
- La vista "Imprimir" del navegador oculta la barra lateral, la barra superior y los botones.

## 10. Lenguaje visual: vidrio ligero (solo modo claro)

Todo valor visual sale de `packages/ui/src/tokens.css`; `tokens.prueba.ts` comprueba los contrastes y el uso del vidrio. **No hay modo oscuro.**

### 10.1 Dónde va vidrio y dónde va superficie sólida

| Con vidrio (translúcido, desenfoque, borde de 1 px, brillo interior) | Sólido (blanco opaco, sin desenfoque, borde definido, sombra mínima) |
|---|---|
| Barra lateral y barra superior | Tablas, listas, matrices y bitácoras |
| Marco de modales y paneles laterales (cabecera y pie) | Cuerpo de modales y paneles (donde se lee y se escribe) |
| Panel de la campana, menús y sugerencias | Formularios y campos |
| Avisos (toasts) | Detalles, evidencias y documentos |
| Tarjetas de resumen del dashboard | Tarjetas de contenido y gráficos |
| Ingreso y asistente de instalación | Impresión y exportación a PDF |

Reglas: máximo dos capas de vidrio superpuestas; nunca vidrio sobre vidrio en zonas de lectura; el fondo ambiental (`--ambiente`) solo está en el shell y detrás de las tarjetas de resumen, nunca detrás de contenido denso; no se anima el desenfoque ni las sombras de listas largas; cada efecto responde a una razón de uso (jerarquía, profundidad o separar lo que flota).

### 10.2 Tokens

- **Superficies:** vidrio en tres niveles (`--vidrio-base-*`, `--vidrio-elevado-*`, `--vidrio-overlay-*`, de 0,70 a 0,93 de opacidad: cuanto más cerca de la lectura, más opaco) y sólidas en dos (`--solida-base`, `--solida-elevada`). Cada elemento de vidrio elige su nivel con `--v-fondo` y `--v-desenfoque`.
- **Respaldos:** sin soporte de `backdrop-filter`, con `prefers-reduced-transparency` o `prefers-contrast: more`, el vidrio pasa a blanco opaco con borde más fuerte. En impresión no hay vidrio, ni sombras, ni fondo ambiental: negro sobre blanco.
- **Tipografía:** Public Sans (empaquetada); escala `--texto-xs` a `--texto-3xl` (12, 13, 14, 16, 18, 24 y 30 px); números tabulares en tablas; los códigos (`.sg-codigo`) usan la pila monoespaciada del sistema. **Espacio:** escala de 4 px (`--esp-1` a `--esp-10`). **Radios:** `--radio-sm`, `-campo`, `-panel`, `-lg`, `-pildora`. **Sombras:** `--sombra-0` a `--sombra-flotante`. **Capas:** `--z-*`. **Movimiento:** 150 a 250 ms con `--mov-curva`; solo `transform` y `opacity` en ventanas y listas; `prefers-reduced-motion` lo apaga.
- **Estados interactivos:** todo control tiene reposo, hover, `:focus-visible` (anillo de 2 px de marca), activo y deshabilitado; los botones suben 1 px al pasar el cursor.
- **Color:** estados (vencido, por vencer, en plazo, completado, asumido, neutro) y tonos de riesgo con fondo, texto y punto; los textos sobre su fondo cumplen 4,5:1 y los elementos gráficos, 3:1 sobre blanco (la prueba lo verifica). Ningún estado depende solo del color: lleva texto, ícono o forma (las píldoras llevan su nombre; los avisos, un ícono; las tarjetas con tono, un borde grueso).

### 10.3 Componentes nuevos o unificados en `@sigaud/ui`

`Paginador` («Página 2 de 5 · 87 resultados»), `Esqueleto` (carga con la forma del contenido: líneas, tabla o tarjetas), `useRestaurarFoco` (foco al cerrar ventanas) y la clase `.sg-vidrio` con sus variantes. En la aplicación: `useFiltrosUrl` y `usePestanaUrl` (estado en la dirección), `LimiteDeErrores` y las migas jerárquicas (`useMigas`).

### 10.4 Responsive

| Ancho | Comportamiento |
|---|---|
| ≥ 1200 px | Barra lateral expandida; tablas completas con encabezado fijo |
| 768 a 1199 px | Barra lateral plegada a íconos; la tabla se desplaza dentro de su marco (ancho mínimo 920 px) |
| < 768 px | Menú lateral como cajón; tablas como tarjetas; la ruta muestra solo el tramo actual; áreas táctiles de 44 px; filtros en una columna |
