# 06 · Guía de interfaz y experiencia de usuario

La referencia visual es el **prototipo navegable** (Claude Design). Esta guía fija las reglas para que la implementación sea consistente.

## 1. Principios

1. **Herramienta de trabajo, no de compliance.** Las pantallas responden "¿qué tengo que hacer hoy?". La bandeja **"Por aprobar"** y los estados con color son el centro.
2. **Una pantalla, una tarea.** Si una vista obliga a mucho *scroll*, se divide en pestañas. Ejemplo: Cronograma y Actividades van separados.
3. **Toda acción se puede corregir:**
   - toda eliminación pide confirmación y dice qué más se afecta;
   - todo envío se puede retirar mientras nadie lo revise;
   - cada cambio en un plan aprobado pide un motivo.
4. **Mostrar el porqué.** Si un botón está deshabilitado o una acción no procede, el sistema dice qué falta. Ejemplo: "Aún no se puede emitir: 2 papeles sin visto bueno".
5. **Sin datos fijos.** Todo nombre de cooperativa, rol, ente, órgano o nivel de riesgo sale de la configuración.

## 2. Estructura de pantalla (*app shell*)

- **Barra lateral fija**, plegable a solo íconos (estado recordado por usuario), con: logo o marca, la navegación del rol y el contador de pendientes en "Por aprobar".
- **Barra superior fija** con:
  - la ruta: cooperativa · área › página;
  - el buscador;
  - la campana de notificaciones;
  - el usuario (nombre y rol, con el nombre configurado);
  - el botón de salir.
- **Cabecera de página** con título, subtítulo, acciones (botón principal a la derecha) y pestañas o segmentos.
- **Solo el contenido tiene *scroll***. La página completa nunca se desplaza.
- **Panel lateral (*drawer*)** a la derecha para el detalle de un hallazgo o de los papeles de trabajo: 560 px en escritorio y pantalla completa en el celular.
- **Modales** para formularios cortos, y **diálogo de confirmación** para acciones destructivas.

### Navegación por rol

| Rol | Menú |
|---|---|
| Auditor | Por aprobar · Dashboard · PAAR · Informes · Hallazgos · Reportes |
| Auditoría Interna | Lo mismo + Configuración |
| Auditado | Mis pendientes · Mis hallazgos |
| Gerencia / Consejo | Por aprobar · Dashboard · PAAR · Hallazgos · Reportes |
| Administrador | Cargos y titulares · Usuarios y roles · Correo saliente · Almacenamiento · Autenticación · Reglas de alerta · Bitácora · Sistema |

El menú se decide por **permisos** (`GET /autenticacion/sesion`), no por el nombre del rol. "Informes" lo ve quien puede crear informes (Auditor y Jefatura); Gerencia y el órgano aprobador reciben los informes en "Por aprobar". "Bitácora" es del Administrador. El Auditado ve "Mis hallazgos" en lugar de "Hallazgos".

### Pestañas del PAAR

Resumen · Matriz de riesgos · Cronograma · Actividades · Recursos · Indicadores · Cambios.

## 3. Identidad visual

### Colores (tokens en `packages/ui/src/tokens.css`)

| Token | Valor | Uso |
|---|---|---|
| `--brand-900` | `#0B3B3C` | Barra lateral, títulos fuertes |
| `--brand-600` | `#0E7C7B` | Botón principal, enlaces, foco |
| `--brand-700` | `#0B6665` | *Hover* del botón principal |
| `--accent` | `#F2B544` | Contadores, acentos de marca (con moderación) |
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
| **Table** | Cabecera gris claro con etiquetas en mayúsculas, filas de 52 px o más, *hover* suave y la columna de acciones a la derecha con IconButtons. En el celular se convierte en **tarjetas** |
| **Drawer** | Cabecera con código, estado y acciones del registro (Editar, Eliminar, Reabrir…), secciones con títulos, pie fijo con las acciones del rol y botón "Volver" cuando se abre desde otro *drawer* |
| **Modal** | Título, subtítulo explicativo, cuerpo y pie con Cancelar y la acción principal. El error de validación se muestra arriba del pie, en rojo. Se cierra con `Esc` |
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

- Barras horizontales para "hallazgos por cargo" y "por estado"; dona solo para una distribución de 2 a 4 partes; línea para tendencias mensuales.
- Los mismos colores de estado de §3, una leyenda siempre visible y el valor con su etiqueta.
- Cada gráfico responde una pregunta, escrita como su título. Ejemplo: "¿Qué áreas acumulan hallazgos vencidos?".
- Tarjetas KPI con la cifra, la etiqueta y la variación frente al periodo anterior.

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
