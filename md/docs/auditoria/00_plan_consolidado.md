# 00 · Auditoría integral: hallazgos consolidados y plan de ejecución

Fecha: 13/11/2026. Siete agentes especializados revisaron la plataforma en solo lectura (informes `01` a `07` de esta carpeta). Este documento los une, descarta lo que no se comprobó y fija el orden de trabajo. **No se agregan funciones nuevas hasta cerrar las fases A a C.**

## 1. Veredicto

| Área | Estado | Fuente |
|---|---|---|
| Servidor (arquitectura, dominio, transacciones, bitácora) | Sano: mantenibilidad alta, sin hallazgos de severidad alta | 06 |
| Seguridad | Riesgo medio-bajo: 0 críticas, 0 altas, 4 medias. Permisos y alcance por API verificados | 05 |
| Interfaz: comportamiento | **Defectos graves**: las páginas largas no se desplazan, el foco se pierde al cerrar diálogos, el estado no vive en la URL | 01, 03, 04 |
| Interfaz: diseño | Básico: solo el color está en tokens; tipografía, espacios, radios, sombras y movimiento están escritos a mano | 02 |
| Dashboard y reportes | Cifras que engañan (recomendaciones en plazo, cumplimiento del PAAR, desviación de horas) y sin metas, semáforos ni variación | 07 |

## 2. Hallazgos descartados

- **UX-02 («Mis hallazgos» del auditado muestra 23 de 5 áreas»):** falso. Tres agentes lo contrastaron por API y por pantalla con sesión confirmada: el auditado ve 3 hallazgos, todos de su cargo; los ajenos dan 404. Fue una sesión cruzada del navegador compartido durante la auditoría.

## 3. Hallazgos consolidados (varios agentes coinciden)

### P0 · Defectos que impiden usar el producto

| Id | Hallazgo | Informes | Corrección |
|---|---|---|---|
| C-01 | El scroll vertical no funciona en páginas largas; en `/dashboard` se desplaza la página entera y la barra superior sale de pantalla | UX-01, QA-01, QA-02, FE-02 | `grid-template-rows: minmax(0, 1fr)` en `.shell`, `min-height: 0` en sus hijos y `position: relative` en `.shell` (para lo `absolute`). **Aplicada; falta verificarla en pantalla.** |
| C-02 | El scroll y el foco no se restablecen al cambiar de ruta; no hay título de documento por ruta | FE-02, QA-04 | Restablecer el scroll, enfocar el `h1` y fijar `document.title` en el shell |
| C-03 | Ningún modal, panel o diálogo de confirmación devuelve el foco al cerrar (28 + 23 usos) | FE-03, QA-06 | Recordar el elemento que abrió y restaurarlo en `onCloseAutoFocus`, una sola vez en `@sigaud/ui` |
| C-04 | Página, filtros y pestañas no están en la URL: se pierden al recargar, con Atrás o al cambiar de módulo | UX-06, FE, QA-05 | `useFiltrosUrl` con `useSearchParams` en Hallazgos, Informes, historial y pestañas del PAAR |
| C-05 | No hay `ErrorBoundary`: una excepción de render deja la pantalla en blanco | FE-01 | `ErrorBoundary` en el shell con pantalla de recuperación |
| C-06 | Ítems «en construcción» visibles (Reportes y 8 de Administración); el Administrador aterriza en una pantalla vacía | UX-03 | Ocultar lo no construido hasta que exista; el Administrador aterriza en lo que sí funciona |
| C-07 | «Emitir informe» está habilitado con requisitos pendientes; los iconos deshabilitados no explican por qué | UX-04 | Deshabilitar con `aria-disabled` y razón visible |
| C-08 | Al paginar la tabla desaparece (falta `keepPreviousData`), y los formularios vacíos solo dicen «Revise los datos» sin error por campo | FE, QA-09 | `keepPreviousData` y errores por campo desde los `issues` de Zod |

### P1 · Calidad de interfaz y diseño

| Id | Hallazgo | Corrección |
|---|---|---|
| D-01 | Tokens solo de color; 11 tamaños de letra, 206 espaciados literales, 14 radios, sin sombras ni z-index ni movimiento tokenizados | Sistema de diseño completo (02 §propuesta) |
| D-02 | Contrastes bajo AA: borde de campos 1,29:1, botón de éxito 4,38:1, rellenos de gráficos 1,9 a 2,9:1; hover de fila invisible | Tokens corregidos |
| D-03 | Sin regla `a`: los códigos de la lista salen azul del navegador; sin `:active`, sin `prefers-reduced-motion`, sin modo oscuro | Reglas base y estados |
| D-04 | Tabla de Hallazgos: filas de 77 px, sin cabecera fija, desborda a 1024 y 768 px; dos puertas al mismo detalle; sin búsqueda ni orden | Rediseño de tabla, filtros y paginador |
| D-05 | Migas de un solo nivel y sin enlaces; «Volver» fijo; encuesta sin menú activo; sin buscador; campana fuera de pantalla a 375 px | Shell con migas jerárquicas |
| D-06 | Componentes y CSS duplicados (7 alertas a mano, 4 hooks de mutación, 13 formateadores de fecha, clases `informes__*` usadas por otras features) | Extraer a `@sigaud/ui` (`Paginador`, `EstadoConsulta`, `Alerta`, `DialogoFormulario`…) |
| D-07 | Peso: `index` 467 KB y `es.json` 195 KB precargado; ingreso e instalación no son `lazy` | Carga diferida |

### P1 · Dashboards y reportes (informe 07)

- El dashboard actual tiene 9 tarjetas sin meta ni variación y seis gráficos de bajo valor. Se descartan: dona de riesgo, barras por estado, línea de nuevos y cerrados y la satisfacción en el ejecutivo.
- Cifras que corregir: recomendaciones en plazo 82 % (sobre lo exigible, 60 %), cumplimiento del PAAR 42 % contra el año completo (a la fecha, 71 %), desviación de horas 0 % (en valor absoluto, 4 %).
- Puntos ciegos con datos que ya existen: hallazgos esperando una decisión interna entre 115 y 261 días sin alerta; verificación posterior vencida; acuses atrasados; unidad de nivel Alto sin trabajo ni justificación; reprogramaciones encadenadas.
- Seis vistas por rol con 6 a 8 indicadores cada una (36 en total; 31 se calculan hoy). Cuatro reportes analíticos (por informe, trimestral, resumen mensual del PAAR y vencidos con escalamiento).

### P2 · Seguridad y arquitectura

SEC-02 `trustProxy`, SEC-03 reautenticación sin aplicar, SEC-05 inscripción del doble factor solo con la sesión, SEC-07 rutas del NAS en errores, SEC-08 `Cache-Control: no-store`, SEC-11 tablero y CSV sin límite y sin bitácora, SEC-13 CSP; sourcemaps públicos; AR-11 `tsbuildinfo` versionados; AR-01 funciones duplicadas de `cambiarEstado` y `evento`; AR-05 y AR-06 N+1 del trabajo nocturno y avisos en bucle al emitir; AR-03 ciclo `archivos` ↔ `hallazgos`.

## 4. Plan de ejecución

| Fase | Contenido | Criterio de cierre |
|---|---|---|
| **A1** ✅ | C-01 a C-08: scroll, foco, URL, errores, lo no construido, razones visibles. Hecho el 13/11 (ADR-044); queda de C-08 el error por campo en los formularios, que se resuelve con los formularios del sistema de diseño (B1) | Prueba de comportamiento por cada uno; scroll verificado en el navegador (Hallazgos y Dashboard) |
| **A2** ✅ parcial | Hecho: SEC-02, SEC-07, SEC-08, SEC-13, mapas ocultos, AR-11. Pendiente por ser decisiones de producto: SEC-01, SEC-03, SEC-05, SEC-11 | Pruebas de API; `npm run lint/typecheck/test` |
| **B1** | Sistema de diseño: tokens, base tipográfica, componentes (`Boton`, `Tarjeta`, `Alerta`, `Campo`, `Tabla`, `Paginador`, `Pestanas`, `Modal`) | Sin colores ni tamaños literales fuera de los tokens; contrastes AA |
| **B2** | Shell (barra lateral, superior, migas, campana, buscador), listas con filtros en la URL, paneles | Navegación por rol probada a 1440, 1024, 768 y 375 px |
| **C1** ✅ | `dominio/indicadores.ts` único; dashboard ejecutivo corregido con metas, semáforos y variación (ADR-046) | Cada cifra contrastada con una consulta independiente |
| **C2** ✅ parcial | Hecho: vista de informes en el dashboard (informes en proceso y acuses pendientes, ADR-048). Fotografía mensual de indicadores y variación de todo el dashboard hecha (ADR-049). Vista de hallazgos (ADR-051) y resumen personal de la bandeja (ADR-052, sin B3) hechos | Pruebas de cálculo por KPI |
| **C3** ✅ | Reportes por informe, vencidos y escalamiento, y resumen mensual del PAAR, con conclusiones y recomendaciones por reglas explícitas; vista imprimible, Excel (ExcelJS) y PDF (pdfmake) (ADR-047 y ADR-048, T-605). El trimestral al órgano (R2) sigue con T-606 | Pruebas de dominio y de API (roles, 404 de borradores, Excel y PDF válidos, bitácora) |
| **D** | Validación integral, pruebas automáticas de lo que faltaba, documentación | Informe final con lo ejecutado y lo que sigue pendiente |

## 5. Decisiones que necesitan al responsable del producto

1. **Librerías de exportación** (C3): ExcelJS y pdfmake (MIT, JavaScript puro) o solo HTML imprimible y CSV. Sin esto, T-405, T-413 y T-605 siguen bloqueadas.
2. **Metas de los indicadores** (semáforos): las propuestas del informe 07 deben confirmarlas la Jefatura o la Gerencia; hasta entonces van como parámetros editables con valores por defecto, nunca como constantes.
3. **Q-12:** definición de «recomendaciones en plazo».
4. **Fuente tipográfica:** Public Sans (ya empaquetada) o mantener la del sistema.

## 6. Rediseño de vidrio ligero: lista de pantallas (16/11/2026)

Leyenda: **V** = lleva vidrio en su marco o en sus tarjetas de resumen; **S** = zona de trabajo sobre superficie sólida. ✅ = rediseñada con los tokens y componentes nuevos y revisada.

| Pantalla | Tratamiento | Estado |
|---|---|---|
| Ingreso y doble factor | V (tarjeta sobre fondo ambiental) | ✅ |
| Asistente de instalación | V (misma tarjeta de ingreso) | ✅ por herencia |
| Shell: barra lateral, barra superior, migas, campana | V | ✅ |
| Por aprobar / Mis pendientes | S (lista de tarjetas sólidas) | ✅ |
| Dashboard | V en las tarjetas de resumen, S en los gráficos | ✅ (el rediseño analítico es la Fase C) |
| PAAR: lista de planes | S | ✅ |
| PAAR: plan (resumen, matriz, cronograma, actividades, recursos, indicadores, cambios) | S | ✅ componentes; la distribución propia se conserva |
| Informes: lista, detalle, papeles, encuesta | S | ✅ |
| Hallazgos: lista, detalle, panel lateral | S (el marco del panel, V) | ✅ |
| Configuración (cinco pestañas) | S | ✅ |
| Ventanas modales y de confirmación | V en cabecera y pie, S en el cuerpo | ✅ |
| Avisos | V | ✅ |
| Impresión | Sin vidrio ni fondos | ✅ reglas; sin probar en papel |
| Reportes: centro, por informe, vencidos y PAAR | S (hoja imprimible) | ✅ |
| Administración | En construcción (marcados «Pronto») | — |

Informe final de la revisión: `08_informe_final.md`.
