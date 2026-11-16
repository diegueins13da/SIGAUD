# 08 · Informe final de la revisión integral

Fecha: 16/11/2026. Cierra la revisión pedida (auditoría, rediseño, dashboards, reportes, seguridad y validación). El detalle técnico está en los ADR-044 a ADR-052 de `docs/12_DECISIONES.md`; este documento resume qué se hizo, cómo se verificó y qué queda.

## 1. Resultado

| Frente | Estado |
|---|---|
| Auditoría con siete especialidades (`01` a `07`) | Hecha; falsos positivos descartados y documentados en `00` §2 |
| Defectos de comportamiento de la interfaz (C-01 a C-08) | Corregidos (ADR-044), cada uno con prueba |
| Seguridad | 0 críticas y 0 altas; SEC-02, 07, 08 y 13 corregidas; SEC-01, 03, 05 y 11 quedan abiertas a propósito (son decisiones de producto) |
| Sistema de diseño y rediseño de vidrio ligero (modo claro) | Hecho (ADR-045): tokens, shell de paneles flotantes, componentes y todas las pantallas |
| Dashboard con indicadores accionables | Hecho (ADR-046, 049, 051): metas desde la configuración, semáforo, variación con fotografía mensual, pestaña de hallazgos |
| Reportes analíticos con PDF y Excel | Hechos (ADR-047, 048): por informe, vencidos y escalamiento, resumen mensual del PAAR |
| Flujo de trabajo en la bandeja | Hecho (ADR-050, 052): decidir en modal o panel lateral y resumen personal |

## 2. Sistema de diseño

- **Tokens** en `packages/ui/src/tokens.css`: color, tipografía, espacios, radios, sombras, capas, movimiento y los tres niveles de vidrio (base, elevado, overlay). Una prueba (`tokens.prueba.ts`) impide colores literales fuera de los tokens, exige los contrastes medidos en el peor caso detrás del vidrio y verifica que el vidrio solo aparezca en los selectores permitidos.
- **Componentes** (`packages/ui`): `Boton`, `BotonIcono`, `Tarjeta`, `Tabla` (se vuelve tarjetas bajo 768 px), `Paginador`, `Pestanas`, `Modal`, `DialogoConfirmacion`, `PanelLateral`, `Pildora`, `Esqueleto`, `EstadoVacio`, `Cronograma`, `MapaCalor`, campos de formulario y avisos. Todos con foco visible, objetivos táctiles de 44 px y estados con texto o ícono además de color.
- **Accesibilidad y respaldo:** `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, `@supports` sin `backdrop-filter` e impresión sin vidrio ni fondos.
- **Reglas del vidrio:** máximo dos capas, solo en barra lateral y superior, ventanas, paneles, menús, tarjetas de resumen, ingreso y avisos; **nunca** en tablas, formularios, vistas de detalle, bitácoras ni impresión.

## 3. Pantallas: vidrio y superficie sólida

La lista completa está en `00_plan_consolidado.md` §6. En resumen:

| Con vidrio (V) | Sólidas (S) |
|---|---|
| Ingreso, doble factor y asistente de instalación; barra lateral y superior, migas y campana; tarjetas de resumen del dashboard; cabecera y pie de modales; marco del panel lateral; avisos | Bandeja, PAAR (lista y plan), informes, hallazgos, configuración, **reportes** (centro, por informe, vencidos y PAAR), gráficos y tablas del dashboard |

## 4. Cambios de marcado más allá de los estilos

- **Shell:** tres paneles flotantes (barra lateral, barra superior y hoja de contenido) con separación y esquinas redondeadas; barras de desplazamiento propias que respetan las esquinas.
- **Dashboard:** pestañas «Resumen» y «Hallazgos» (en la URL); tarjetas de indicadores con pregunta, meta, semáforo con texto y base de la cifra.
- **Bandeja:** el enlace «Abrir» se vuelve botón «Revisar» y abre un modal o el panel lateral del hallazgo; bloque personal arriba de la lista.
- **Informes:** el control de emisión se extrajo a un componente compartido con la bandeja.
- **Navegación:** «Reportes» deja de decir «Pronto» y su permiso pasa a `informe.ver`.
- **Nuevas pantallas:** `/reportes`, `/reportes/informes/:id`, `/reportes/vencidos`, `/reportes/paar/:anio`.

## 5. Dashboards y reportes: qué mide y de dónde sale

- Cada cifra sale de datos que el sistema ya guarda; ninguna se estima. La variación de vencidos, cumplimiento, PAAR y decisiones estancadas se compara con la **fotografía mensual** (`instantaneas_indicador`, de solo inserción) y la pantalla dice contra qué día; los hallazgos abiertos se reconstruyen con fechas.
- Las **metas**, los plazos de cierre, los días para responder y los niveles de escalamiento salen de la configuración de la cooperativa (RF-94 y reglas de alerta), no del código.
- Las **conclusiones y recomendaciones** de los reportes las producen reglas explícitas que citan la cifra o los códigos que las sustentan; si ninguna regla se activa, el reporte lo dice. Con menos de 3 casos una cifra se marca «muestra insuficiente» y no genera conclusión.
- La **satisfacción** del auditado no se publica con menos de 3 respuestas ni por informe o área (Q-05).
- Excel (ExcelJS) neutraliza fórmulas inyectadas; el PDF (pdfmake) no puede abrir direcciones ni archivos del servidor. Toda descarga queda en la bitácora.

## 6. Verificación

| Comprobación | Resultado |
|---|---|
| Lint y typecheck (`npm run lint`, `npm run typecheck`) | Limpios, sin advertencias |
| Pruebas | 1 321 en total: 856 de la API (con base de datos real), 305 de la web, 82 de `ui` y 78 de `shared` |
| Permisos por rol y alcance | Matriz automática rol × endpoint, y pruebas de `403`, `401` y `404` en cada endpoint nuevo |
| Responsive | Sin desborde horizontal en 360, 768, 1024, 1440 y 1920 px en las pantallas nuevas; las tablas anchas se desplazan dentro de su caja entre 768 y 1199 px |
| Datos reales | Reportes, dashboard, bandeja y resumen personal comprobados contra la demostración de «COAC Horizonte Andino Ltda.»; las cifras coinciden con las que el informe `07` calculó a mano |
| Fallas intermitentes de la suite | Resueltas: venían de agotar las conexiones de PostgreSQL (ADR-049); la suite pasó completa varias veces seguidas |
| Dependencias (`npm audit`) | 5 avisos (3 altos, 2 moderados): `deepmerge-ts` dentro de la CLI de Prisma (exige Prisma 7, solo herramienta de desarrollo) y `uuid` dentro de ExcelJS (afecta solo a un uso con búfer que ExcelJS no hace). Sin corrección sin cambio mayor; pendientes antes de publicar |

**Lo que no pude verificar:** la apariencia de los PDF (no hay visor en la máquina de desarrollo; sí que son válidos y de 2 a 3 páginas), la impresión en papel, y las capturas de pantalla del navegador integrado fallaron por tiempo, así que el diseño se revisó midiendo con JavaScript y con pruebas, no a ojo. La revisión estética de vidrio queda para el responsable del producto.

## 7. Decisiones pendientes del responsable del producto

| Id | Decisión |
|---|---|
| SEC-01, SEC-03, SEC-05, SEC-11 | Hallazgos de seguridad de severidad media que dependen de una política de producto (ver `05_seguridad.md`) |
| Q-12 | Confirmar la definición de «cumplimiento de fechas» (solo lo exigible) |
| Q-13 | Confirmar que a 90 días de atraso se informa al órgano aprobador y si debe ser configurable |
| Semáforo | Confirmar que amarillo es «a menos de 10 % de la meta» |
| Reprogramaciones | Definir un semáforo para el porcentaje de reprogramaciones (hoy se muestran las cifras sin semáforo) |
| Horas reales | Decidir si se registran por persona; sin eso no hay comparación individual de horas (B3) |

## 8. Pendiente fuera de esta revisión

Exportar a Excel y PDF la pestaña de hallazgos del dashboard; el informe trimestral al órgano (T-606) y la revisión de accesos (T-607); las pantallas de administración, la importación del plan desde Excel y toda la parte de entrega (instaladores, respaldos, actualizaciones, pruebas en máquinas limpias, rendimiento y seguridad, manuales). Ver `docs/11_TAREAS.md`.
