# Manual de usuario de SIGAUD

**SIGAUD — Sistema de Seguimiento de Auditoría** para cooperativas de ahorro y crédito.

Este manual explica, paso a paso y sin necesidad de conocimientos técnicos, cómo usar cada módulo del sistema: qué hace cada pantalla, cada botón y cada campo, con ejemplos y con capturas reales.

> Las pantallas son de la cooperativa **ficticia «COAC Horizonte Andino Ltda.»** y las personas que aparecen son inventadas.

---

## Cómo usar este manual

1. **Si es la primera vez**, lea el [capítulo 1](01_Introduccion_e_ingreso.md) (qué es SIGAUD, roles, ingreso y pantalla general) y después **el capítulo de su rol** (tabla de abajo).
2. **Si busca algo concreto**, vaya al índice o a las [preguntas frecuentes](10_Preguntas_frecuentes.md).
3. Los recuadros le avisan de lo importante:

| Símbolo | Significado |
|---|---|
| 💡 | Recomendación o buena práctica |
| ℹ️ | Nota informativa |
| ⚠️ | **Advertencia:** algo que no se puede deshacer o que tiene consecuencias |

## Índice

| Capítulo | Contenido |
|---|---|
| [1 · Introducción, ingreso y pantalla general](01_Introduccion_e_ingreso.md) | Qué es SIGAUD, roles, glosario, ingreso, doble factor, contraseña, menú, campana |
| [2 · Pendientes, Mi panel y Dashboard](02_Pendientes_y_paneles.md) | Lo que espera su acción, el panel del Auditado y el Dashboard gerencial |
| [3 · El PAAR](03_PAAR.md) | Plan anual: matriz de riesgos, actividades, recursos, aprobación, cambios, ejecución |
| [4 · Informes de auditoría](04_Informes.md) | Crear, papeles de trabajo, reunión de cierre, revisión, emisión, acuse, encuesta |
| [5 · Hallazgos y plan de acción](05_Hallazgos.md) | Responder, revisar, evidencias, reprogramar, cerrar, verificar, riesgo asumido |
| [6 · Reportes, informe trimestral y revisión de accesos](06_Reportes_y_trimestral.md) | Reportes, informe al órgano aprobador, certificación de accesos |
| [7 · Configuración de auditoría](07_Configuracion_de_auditoria.md) | Cooperativa, equipo, metodología de riesgo, catálogos, plazos, roles |
| [8 · Administración del sistema](08_Administracion.md) | Cargos, usuarios, correo, almacenamiento, respaldos, autenticación, alertas, bitácora, estado |
| [9 · Notificaciones](09_Notificaciones.md) | Qué avisos recibe cada rol y cómo resolver «no me llega» |
| [10 · Preguntas frecuentes y solución de problemas](10_Preguntas_frecuentes.md) | Problemas comunes, buenas prácticas |

## ¿Qué capítulos debo leer según mi rol?

| Rol | Lea primero | Luego |
|---|---|---|
| **Auditor** | 1 · 2 · 3 · 4 · 5 | 6 · 9 · 10 |
| **Auditoría Interna (Jefatura)** | 1 · 2 · 3 · 4 · 5 · 6 | 7 · 9 · 10 |
| **Área auditada** | 1 · 2 (Mi panel) · 5 (secciones 5.4, 5.7 y 5.8) | 4 (4.10, encuesta) · 9 · 10 |
| **Gerencia General** | 1 · 2 (Dashboard) · 4 (4.10) · 5 (5.11) | 6 · 9 |
| **Consejo de Vigilancia** | 1 · 2 (Dashboard) · 4 (4.10) · 5 (5.11) · 6 (6.2) | 9 |
| **Administrador** | 1 · 8 | 9 · 10 |

## Guía rápida: lo que más se hace

| Quiero… | Dónde | Capítulo |
|---|---|---|
| Ingresar por primera vez / recuperar mi contraseña | Pantalla de ingreso | 1.4 – 1.5 |
| Ver qué tengo pendiente | Tarjeta «Pendientes de su acción» y menú | 2.1 |
| Crear el plan del año | PAAR → Nuevo plan | 3.3 |
| Aprobar el plan | Plan → Aprobar plan anual | 3.8 |
| Pedir un cambio a un plan aprobado | PAAR → Actividades → Solicitar… | 3.9 |
| Crear un informe y cargar papeles | Informes → Nuevo informe | 4.3 – 4.5 |
| Emitir un informe | Informes → Emitir informe | 4.9 |
| Responder un hallazgo de mi área | Mis hallazgos → Responder al hallazgo | 5.4 |
| Aprobar o devolver un plan de acción | Hallazgos → Aprobar / Devolver el plan | 5.5 |
| Subir evidencias | Hallazgo → Avance y evidencias | 5.7 |
| Reprogramar una fecha | Hallazgo → Reprogramaciones | 5.8 |
| Bajar un reporte en Excel o PDF | Reportes | 6.1 |
| Enviar el informe trimestral | Informe trimestral | 6.2 |
| Revisar los accesos de las personas | Revisión de accesos | 6.3 |
| Crear una persona o cambiar el titular de un cargo | Administración | 8.1 – 8.2 |
| Configurar el correo o los respaldos | Administración | 8.3, 8.5 |

## Versión imprimible

Todo el manual, con las imágenes incluidas, está en **`Manual_de_usuario_SIGAUD.html`** (en esta misma carpeta). Ábralo con el navegador; con **Imprimir → Guardar como PDF** obtiene una copia lista para capacitación. Se genera con `npm run manual`.

## Cómo se mantienen las capturas

Las capturas se sacan automáticamente del sistema real (con los datos de demostración) con `npm run manual:capturas`, para que no queden desactualizadas cuando cambie la interfaz. Los pasos están en `scripts/capturas-capitulos.mjs`.

## Instalación y operación

La instalación del sistema, los respaldos, las actualizaciones y la seguridad están en la guía técnica: `md/docs/10_DESPLIEGUE.md` y `md/docs/08_SEGURIDAD.md`.

> **Versión del manual:** corresponde a SIGAUD en desarrollo (noviembre de 2026). Si algo de la pantalla no coincide con lo que ve, avise al Administrador: puede haber cambiado en una versión posterior.
