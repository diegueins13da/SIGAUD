# Informe integral de pruebas — SIGAUD (QA, UI/UX y seguridad básica)

**Fecha:** 16/12/2026
**Ambiente:** desarrollo local. Web `http://localhost:5173`, API `http://127.0.0.1:3100/api/v1`, base PostgreSQL de desarrollo (`sigaud_dev`, puerto 5433). Cooperativa ficticia «COAC Horizonte Andino Ltda.».
**Código probado:** `main` @ `b94d2ed`, sin cambios de código durante esta pasada.
**Documentos relacionados:** [informe-uat-total-2026-12-16.md](informe-uat-total-2026-12-16.md) (consolidado anterior, con el detalle de cada reproducción) y [informe-uat-2026-12-16.md](informe-uat-2026-12-16.md) (primera pasada).

---

## 1. Resumen ejecutivo

| Indicador | Resultado |
|---|---|
| Línea base de calidad | Lint: 0 errores, 53 advertencias. Typecheck: correcto. Pruebas unitarias e integración: ver §3. |
| Permisos por endpoint (automático) | **851 comprobaciones, 0 fallos.** 6 roles × endpoints con permiso. |
| Seguridad básica (cabeceras, CSRF, origen, errores) | Correcto en lo comprobado. Dos puntos pendientes: cookie sin `Secure` (depende de HTTPS) y ausencia de pruebas E2E. |
| Flujos funcionales en interfaz | Positivos en el flujo principal. Un defecto de reglas (alta de Auditado sin área) y el defecto de datos de H-AD14. |
| Hallazgos | **40 en total: 0 críticos, 9 altas, 21 medias, 10 bajas.** Detalle en §7. |
| Riesgo más relevante | **Datos reales en el entorno de desarrollo** (83 cuentas del directorio y 3 correos pendientes a direcciones reales). Ver H-SEC-1. |

**Conclusión:** el sistema protege bien sus permisos y su superficie de API en lo que se pudo probar. No hay fallos críticos. Antes de usarlo con personas reales, hay que resolver: la revisión de accesos con cuentas del directorio (H-J6), el datos reales en desarrollo (H-SEC-1), los errores que muestran nombres internos (H-AD1, H-AD2, H-AD4) y la regla de Auditado sin área (H-AD15). Los detalles y el orden de corrección están en §8 y §9.

---

## 2. Alcance, método y criterios

### 2.1 Alcance

- **Perfiles:** Administrador (solo Personas y áreas, como se pidió), Auditoría Interna (Jefatura), Auditor, Auditado, Gerencia y Consejo de Vigilancia (estos dos, solo en la prueba de permisos).
- **Tipos de prueba:** automática de calidad; automática de permisos por endpoint; de seguridad básica; funcional en interfaz (positivas, negativas, validaciones, filtros, flujos completos); y revisión de diseño en 375, 1024, 1280 y 1440 px.
- **Fuera de alcance deliberadamente:** certificar la revisión de accesos, enviar correos a personas reales, descargar archivos, cambiar la configuración de otros módulos fuera de Personas y áreas para el Administrador, y pruebas contra un Active Directory real (no disponible).

### 2.2 Estados de cada caso

- **Aprobado:** el resultado observado coincide con lo que dice la especificación (`md/docs`) o con el comportamiento esperado de la interfaz.
- **Fallido:** no coincide. Se abre un hallazgo.
- **No ejecutado:** no se probó en esta pasada. Se indica la razón.

### 2.3 Criterios de criticidad

- **Crítica:** impide completar un flujo principal, expone datos de otra persona o permite una acción no autorizada.
- **Alta:** bloquea o induce a error en un flujo principal, o tiene riesgo operativo o de datos.
- **Media:** degrada la experiencia o contradice la especificación, pero hay una salida.
- **Baja:** cosmética, o datos de demostración.

---

## 3. Línea base automática

| Prueba | Comando | Resultado |
|---|---|---|
| Lint | `npm run lint` | **0 errores**, 53 advertencias (sobre todo `security/detect-unsafe-regex` en `scripts/`). Código de salida 0. |
| Typecheck | `npm run typecheck` | **Correcto**, código de salida 0. |
| Pruebas de la API (unitarias e integración) | `npx vitest run --maxWorkers=1` en `apps/api` | **Ver §3.1.** |
| Pruebas de la web | `npx vitest run` en `apps/web` | **Ver §3.1.** |
| Pruebas E2E (Playwright) | — | **No existe la suite.** Solo hay `e2e/fixtures/`. La estrategia (`09_ESTRATEGIA_DE_PRUEBAS.md`) la pide en el pipeline. Ver H-QA-1. |

### 3.1 Pruebas de la API y la web

**Resultado final:** API: 97 archivos y 1169 pruebas, todas en verde. Web: 26 archivos y 375 pruebas, todas en verde. Ejecución en serie (`--maxWorkers=1`) sobre la base de desarrollo. El `ERROR` de `DespachoCorreoServicio` por «buzón inexistente» es ruido esperado de las pruebas.

**Nota sobre la ejecución:** las pruebas de integración usan la misma PostgreSQL de desarrollo. Con paralelismo (`maxWorkers: 6`) hubo colisiones en una pasada anterior. Por eso esta pasada se corrió en serie (`--maxWorkers=1`).

---

## 4. Pruebas automáticas de permisos por endpoint

**Qué hace:** extrae los 196 endpoints de los controladores, lee el permiso declarado en cada uno, inicia sesión con seis roles y comprueba que cada rol recibe 403 cuando no tiene el permiso y no recibe 403 cuando sí lo tiene. Las escrituras solo se llaman con roles que **no** tienen permiso, para verificar el rechazo sin cambiar datos. Script en la carpeta de trabajo, fuera del repositorio.

| Dato | Valor |
|---|---|
| Endpoints extraídos | 196 |
| Con permiso declarado | 168 |
| Públicos (`@Publico`) | 9 |
| Solo autenticado (`@SoloAutenticado`) | 10 |
| Sin guardia declarada | 9, todos del asistente de instalación (`/instalacion/*`) |
| Comprobaciones de permiso | **851** |
| Fallos | **0** |

**Sesiones y permisos por rol (leídos de `/autenticacion/sesion`):**

| Rol | Permisos |
|---|---|
| Administrador | 3 |
| Jefatura de Auditoría | 42 |
| Auditor | 26 |
| Auditado | 8 |
| Gerencia | 7 |
| Consejo de Vigilancia | 7 |

**Asistente de instalación:** después de instalar, `GET /instalacion/requisitos` responde **404**. Está cerrado. Caso aprobado.

**Límite de intentos de ingreso:** tras varios ingresos seguidos desde la misma IP, el sistema responde **429** con `reintentarEnSegundos`. Es el comportamiento esperado. La prueba automática espera y reintenta. Caso aprobado. Nota: en pruebas automáticas hay que contar con esta espera.

---

## 5. Seguridad básica

| Control | Prueba | Resultado |
|---|---|---|
| Cabeceras de la API | Respuesta de `/salud` | Presentes: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`. **Aprobado.** |
| CSRF | POST con sesión válida y sin `x-csrf-token` | **403** `CSRF_INVALIDO`. **Aprobado.** |
| Origen ajeno | POST con `Origin` de otro sitio y token falso | **403**. **Aprobado.** |
| Cookie de sesión | Atributos en `Set-Cookie` | `HttpOnly`, `SameSite=Lax`. **Aprobado en lo que aplica.** Sin `Secure`: correcto mientras se sirva por HTTP local; debe activarse al pasar a HTTPS (ADR-078 lo deja fuera de esta versión). |
| Mensajes de error | Identificador no válido en la ruta | Respuesta de validación JSON, sin pila ni datos internos. **Aprobado.** Observación: el error dice `(cuerpo)` aunque el dato viene de la ruta (baja, ver H-API-1). |
| Límite de intentos | Ingresos seguidos | 429 con tiempo de espera. **Aprobado.** |
| HSTS | Cabecera `Strict-Transport-Security` | No aparece en HTTP local. Corresponde cuando haya HTTPS. **No aplicable** en esta versión. |
| Datos reales en desarrollo | Consulta a la base | **Fallido** al revisar. **Corregido el 16/12** (ADR-091): cuentas del directorio purgadas, AD deshabilitado en desarrollo y correos pendientes a direcciones reales eliminados. |

---

## 6. Casos funcionales en la interfaz

Cada caso indica perfil, pantalla, acción y resultado. Los casos marcados **(re-verificado hoy)** se repitieron en esta pasada. Los demás vienen de las pasadas anteriores, documentadas en el informe consolidado, y se referencian por su ID (`H-…`). No se presentan como nuevos.

### 6.1 Auditor (`rparedes`)

| ID | Caso | Resultado |
|---|---|---|
| CP-A01 | Panel: carga, indicadores y estado general | **Aprobado.** |
| CP-A02 | PAAR: lista de planes, apertura de un plan enviado | **Aprobado.** Pestañas Resumen, Matriz, Cronograma, Actividades, Recursos, Indicadores y Cambios cargan. |
| CP-A03 | PAAR: el plan enviado es de solo lectura | **Aprobado.** Solicitud de nueva actividad disponible; la edición directa no. |
| CP-A04 | Informe nuevo: validación de asunto vacío | **Aprobado.** «Falta «Asunto»». |
| CP-A05 | Informe nuevo: creación válida y redirección al detalle | **Aprobado.** |
| CP-A06 | Hallazgo nuevo: validación de campos obligatorios | **Parcial.** Los campos faltantes se listan con su nombre visible. Un selector vacío dice «no es válido» en lugar de «falta» (H-A2). |
| CP-A07 | Hallazgo nuevo: creación válida | **Aprobado** (INF2026-12-1). |
| CP-A08 | Hallazgo: edición con datos válidos | **Aprobado.** Riesgo cambió a Alto y se guardó. |
| CP-A09 | Hallazgo: edición con título vacío | **Aprobado.** «Falta «Título»». |
| CP-A10 | Hallazgo: eliminación sin motivo | **Aprobado.** «Escriba el motivo.». |
| CP-A11 | Hallazgo: eliminación con motivo | **Aprobado.** Queda registrado en historial y bitácora (según el aviso de la pantalla). |
| CP-A12 | Hallazgo con área que no recibe hallazgos | **Fallido** (H-A1). El selector ofrece Crédito y Tesorería y el sistema las rechaza al guardar. |
| CP-A13 | Informe emitido: no ofrece agregar ni editar hallazgos | **Aprobado.** |
| CP-A14 | Enlace del papel de trabajo: http, dominio no permitido | **Aprobado** en el rechazo. **Fallido** en el mensaje (H-A10). |
| CP-A15 | Envío a revisión con confirmación explicada | **Aprobado.** |
| CP-A16 | Reportes: lista y «Vencidos y escalamiento» | **Aprobado.** Columna de acciones cortada a 1024 px (H-A8). |
| CP-A17 | Notificaciones: panel y contador | **Aprobado** en lo visible. Una notificación no se marca resuelta tras la acción (H-N1). |
| CP-A18 | Trimestral: estado vacío | **Aprobado.** |
| CP-A19 | Acceso a Configuración y a Revisión de accesos | **Aprobado.** Sin acceso (no aparecen en el menú). |
| CP-A20 | Filtros de la lista de hallazgos | **Parcial.** Los filtros cargan; no se verificó fila por fila el resultado de cada combinación. |

### 6.2 Jefatura de Auditoría (`pvega`)

| ID | Caso | Resultado |
|---|---|---|
| CP-J01 | PAAR: «Pendientes de su acción» (3) con botón de acción | **Aprobado.** |
| CP-J02 | Solicitud de cambio al PAAR: modal con actividad, motivo y solicitante | **Aprobado.** |
| CP-J03 | Rechazo de solicitud sin motivo | **Aprobado.** «Escriba el motivo.». |
| CP-J04 | Aprobación de solicitud | **No ejecutado.** Cambiaría el plan demostrativo. |
| CP-J05 | Devolver informe sin motivo | **Aprobado.** |
| CP-J06 | Emitir informe con requisitos pendientes | **Aprobado.** Botón deshabilitado y motivo visible. Aviso poco visible (H-J4) y aspecto de activo (H-J1). |
| CP-J07 | Emitir informe con requisitos cumplidos | **Aprobado** (pasada anterior). |
| CP-J09 | Configuración: pestañas Cooperativa, Equipo, Metodología, Normativas e indicadores, Aprobación y plazos, Roles | **Aprobado** en navegación y contenido. |
| CP-J10 | Configuración: autoguardado al salir del campo | **Fallido** (H-J5, H-J7). El modo de guardado no es consistente entre pestañas. |
| CP-J11 | Revisión de accesos: lista de cuentas | **Fallido** (H-J6). Incluye cuentas del directorio y de servicio con rol Auditado. |
| CP-J12 | Revisión de accesos: certificar | **No ejecutado** (acción de cierre). Ver H-J6, que documenta el riesgo. |

### 6.3 Administrador (`admin`), solo Personas y áreas

| ID | Caso | Resultado |
|---|---|---|
| CP-AD01 | Acceso a Personas y áreas | **Aprobado.** |
| CP-AD02 | Personas: búsqueda por texto | **Aprobado.** «qa» devuelve solo la persona correcta. |
| CP-AD03 | Personas: alta válida con rol Auditor, sin área | **Aprobado.** Persona creada, invitación enviada a dirección de prueba (`.test`). |
| CP-AD04 | Personas: alta con usuario duplicado (rol Auditor) | **No concluyente.** Mi prueba usó un correo mal escrito y no llegó a la validación de duplicado. Repetir. |
| CP-AD05 | Personas: alta de Auditado **sin área** | **Fallido** (H-AD15). Se rechaza con un mensaje que no corresponde. |
| CP-AD06 | Personas: alta vacía, mensaje de errores | **Fallido** (H-AD4). Nombres internos y etiqueta equivocada. |
| CP-AD07 | Personas: edición con nombre vacío | **Fallido** (H-AD4). Dice «nombreCompleto es demasiado bajo». |
| CP-AD08 | Personas: edición con cancelación | **Aprobado.** No guarda cambios. |
| CP-AD09 | Áreas: chips de filtro con contador | **Aprobado.** |
| CP-AD10 | Áreas: nuevo cargo sin nombre | **Aprobado.** |
| CP-AD11 | Áreas: nuevo cargo con correo inválido | **Fallido** (H-AD1). Dice «aliasCorreo». |
| CP-AD12 | Áreas: nuevo cargo válido | **Aprobado.** |
| CP-AD13 | Áreas: cambiar responsable sin elegir persona | **Fallido** (H-AD2). Dice «usuarioId». |
| CP-AD14 | Áreas: vista previa del cambio de responsable | **Fallido** (H-AD11). Muestra correos reales del directorio. No confirmado. |
| CP-AD15 | Áreas: eliminar sin motivo / con motivo | **Aprobado.** |
| CP-AD16 | Áreas del directorio: sin acción de eliminar | **Aprobado.** |
| CP-AD17 | Restricción: Administrador fuera de Personas y áreas | **Aprobado.** Acceso denegado claro y sin entrar a otros módulos. |
| CP-AD18 | Duplicados en el selector de áreas | **Fallido** (H-AD6). «Creditos» y «Crédito». Contradice RF-64. |
| CP-AD19 | Desactivar y reactivar persona | **No ejecutado.** Se evitó para no afectar cuentas del directorio. |

### 6.4 Auditado (`qa.auditado`)

| ID | Caso | Resultado |
|---|---|---|
| CP-U01 | Navegación limitada a Panel e Hallazgos | **Aprobado.** |
| CP-U02 | Hallazgos pendientes: «Contestar la encuesta» y «Responder el hallazgo» | **Aprobado.** |
| CP-U03 | Responder con campos vacíos | **Aprobado** en el bloqueo. Mensajes con etiquetas visibles. |
| CP-U04 | Responder «Acepta con un plan» dentro de plazo | **Aprobado.** Queda «Plan por aprobar» con historial. |
| CP-U05 | Acceso a Personas y áreas | **Aprobado.** Mensaje de acceso denegado. |
| CP-U06 | Encuesta de satisfacción | **No ejecutado** en esta pasada. |
| CP-U07 | Plan con fecha fuera de plazo | **No ejecutado.** |

### 6.5 Plan de acción completo (flujo de punta a punta)

Ejecutado en la pasada anterior y revalidado en esta. Resultado: **aprobado** en el caso dentro de plazo (creación → reunión de cierre → papel → revisión → visto bueno → emisión → respuesta del Auditado → devolución sin motivo rechazada → aprobación). Los pasos fuera de plazo y la encuesta no se ejecutaron.

---

## 7. Hallazgos consolidados

**Criterio:** ver §2.3. Los IDs `H-…` del informe anterior se mantienen. Se agregan H-SEC-1, H-AD15, H-QA-1 y H-API-1.

### 7.1 Altas (9)

| ID | Perfil | Resumen |
|---|---|---|
| H-SEC-1 (corregido, ADR-091) | Todos (entorno) | **Datos reales en desarrollo.** La base de desarrollo contiene 83 cuentas del directorio con correos reales y 3 correos pendientes en la bandeja de salida dirigidos a direcciones reales del directorio (creados el 10 dic 2026). Los mensajes no tenían intentos de envío. **Corregido el 16/12** (ADR-091): se purgaron las cuentas, sus dependencias y los mensajes; el AD quedó deshabilitado en desarrollo. |
| H-J6 | Jefatura | **Revisión de accesos no cumple su propósito con cuentas del directorio.** (a) Una cuenta del directorio revocada vuelve a activarse en la siguiente sincronización. (b) La pantalla marca «Mantener» por defecto y permite certificar sin decidir. (c) Tres cuentas de servicio tienen rol Auditado. Detalle en el informe consolidado, §6.1. |
| H-AD14 | Auditor / Admin | Al asignar el primer responsable de un área, los hallazgos abiertos del área no le pasan. Confirmado: `INF2026-10-1` sigue sin titular. El efecto aparece al emitir su informe. |
| H-AD11 | Admin | La vista previa del cambio de responsable muestra correos reales del directorio. |
| H-A1 | Auditor | El selector de áreas ofrece Crédito y Tesorería, que luego se rechazan al guardar. Contradice RF-64. |
| H-AD1 | Admin | Error de correo con el nombre interno «aliasCorreo». |
| H-AD2 | Admin | Error al cambiar responsable sin elegir persona: «usuarioId». |
| H-AD4 | Admin | Alta y edición de persona con nombres internos («nombreCompleto»), etiqueta equivocada («Área responsable») y «demasiado bajo». Reconfirmado en esta pasada. |

### 7.2 Medias (21)

| ID | Perfil | Resumen |
|---|---|---|
| H-AD15 (corregido, ADR-091) | Admin | **Regla contradictoria y mensaje engañoso.** Crear un Auditado sin área se rechaza con «Área responsable no es válido». La regla (ADR-075, A-04: el Auditado debe tener área) es intencional, pero la sincronización del directorio crea Auditados sin área (ADR-082) y la pantalla de Personas muestra varios así. **Corregido** (ADR-091): todo Auditado tiene área; las altas del directorio nacen pendientes; el mensaje del alta es el correcto. |
| H-QA-1 | Corregido (ADR-093) | Playwright con 26 pruebas en `e2e/`: ingreso y menú por rol, flujos F-01 a F-05 y F-09 a F-13, respuesta y reprogramación (F-05, F-07), requisitos de emisión (F-04), emisión, aprobación de cierre y verificación posterior con cambio de estado (F-04, F-06, F-08), y revisión de diseño (H-A3, H-A7). No cubren revertir emisión, reabrir cierre ni reincidencia desde la interfaz |
| H-A2 | Auditor | Campos obligatorios sin marca visual. Un selector vacío dice «no es válido» en lugar de «falta». |
| H-A3 | Auditor | Modal del hallazgo más alto que la pantalla a 768 px. El error queda sobre los botones. |
| H-A4 | Auditor | Columnas de Hallazgos cortadas a 1024 px (D-1). |
| H-A5 | Auditor | Panel «Faltan requisitos para emitir» en informe en revisión no aclara si impiden enviar. |
| H-A7 | Auditor | Barra lateral sin etiquetas al contraerse (a ≤1024 px). Con etiquetas a 1280 y 1440 px. |
| H-A8 | Auditor | Columna «Ver reporte» cortada a 1024 px. |
| H-A10 | Auditor | Mensajes del enlace del papel: http repetido, y dominio no permitido sin lista de dominios. |
| H-J1 | Jefatura | Botón «Emitir» deshabilitado con aspecto de activo. |
| H-J2 | Jefatura | Revisión de accesos incluye cuentas de prueba. |
| H-J4 | Jefatura | Motivo de bloqueo de «Emitir» poco visible. |
| H-J5 | Jefatura | Autoguardado sin aviso claro: un RUC inválido muestra «ruc» y el valor anterior queda. |
| H-J7 | Jefatura | Configuración contradice su ayuda: Cooperativa autoguarda, Metodología pide botón. |
| H-N1 | Auditor | Notificación de «solicitud por aprobar» sigue «Nueva» después de la acción. |
| H-AD5 | Admin | Texto de ayuda denso en el alta de persona (D-6). |
| H-AD6 | Admin | Áreas «Creditos» y «Crédito» duplicadas. Contradice RF-64 (no duplicar por tildes o mayúsculas). |
| H-AD7 | Admin | Tres conceptos de responsable en Áreas. |
| H-AD8 | Admin | Acciones de Áreas solo con íconos (D-3). |
| H-AD10 | Admin | Selector de responsable con una sola opción sin explicación. |
| H-AD12 | Admin | Solo 1 de 22 áreas acepta hallazgos en demostración (dato de demo). |

### 7.3 Bajas (10)

| ID | Perfil | Resumen |
|---|---|---|
| H-A6 | Auditor | Jerga sin explicación («papeles de trabajo», «reunión de cierre»). |
| H-A9 | Auditor | Datos de prueba en la lista de informes. |
| H-J3 | Jefatura | «Sin plan» con dos nombres distintos. |
| H-J8 | Jefatura | Campo «Segmento» con un número sin contexto. |
| H-P1 | Jefatura / Auditor | Cronograma del PAAR sin leyenda para las celdas con trama. |
| H-N2 | Auditor | Notificaciones repetidas para el mismo informe. |
| H-D1 | Todos | Bloque vacío en el Panel a 1024 px. No confirmado. |
| H-AD9 | Admin | Datos de prueba en la lista de Personas. |
| H-AD13 | Admin | Título truncado en móvil (375 px). |
| H-API-1 | Técnico | El error de validación de un identificador en la ruta dice `(cuerpo)`. |

**Total:** 0 críticos · **9 altas** · **21 medias** · **10 bajas** · **40 hallazgos**. H-D1 queda como baja sin confirmar; H-AD3 se retiró de la lista por no confirmarse.

---

## 8. Diseño UI/UX (revisión de la misma pasada)

### 8.1 Lo que funciona bien

- **Coherencia visual:** paleta teal consistente, tarjetas con sombra suave, píldoras de estado que se leen igual en todas las pantallas.
- **Jerarquía:** título, acción principal y estados claros en la mayoría de pantallas.
- **Estados vacíos con explicación** («Todavía no hay informes trimestrales… El sistema genera el borrador…»).
- **Confirmaciones con consecuencias** antes de actuar (envío a revisión, eliminación, devolución).
- **Etiquetas visibles en formularios de hallazgo** («Condición (qué se encontró)»), con ejemplo de su propósito. Mejora.
- **Móvil:** las tablas de Áreas pasan a tarjetas legibles y el menú es un botón hamburguesa.
- **Escritorio amplio:** a 1280 y 1440 px la barra lateral muestra etiquetas y las tablas caben.

### 8.2 Problemas de diseño

| ID | Problema | Dónde | Recomendación |
|---|---|---|---|
| D-1 | Tablas y botones cortados a 1024 px. | Hallazgos, Reportes, Actividades PAAR, Equipo, Normativas, Historial de cambios, Recursos. | Ocultar columnas secundarias en anchos medianos o pasar acciones a un menú «…». |
| D-2 | Barra lateral sin etiquetas cuando se contrae. | Todos los perfiles, ≤1024 px. | Tooltip y nombre accesible siempre; no contraer por debajo de 1280 px. |
| D-3 | Botones solo con íconos en Áreas. | Personas y áreas. | Texto visible junto al ícono o tooltip en el primer uso. |
| D-4 | Errores en un bloque al pie del formulario, lejos del campo. | Formularios de alta y edición. | Mensaje junto a cada campo, con marca roja en el campo. |
| D-5 | Botón «Emitir» deshabilitado parecido al activo. | Informe. | Gris, con el motivo junto al botón. |
| D-6 | Texto de ayuda denso. | Alta de persona, campo Área. | Una línea, y aviso visible solo cuando el rol cambie de verdad. |
| D-7 | Título truncado en móvil. | Encabezados en 375 px. | Permitir dos líneas. |
| D-8 | Cronograma sin leyenda de celdas con trama. | PAAR → Cronograma. | Leyenda debajo de la tabla. |
| D-9 | Bloque vacío en el Panel a 1024 px. | Dashboard. | Revisar si el gráfico no cargó. No confirmado. |
| D-10 | «Segmento» con un número sin unidad. | Configuración, PAAR → Resumen. | Mostrar descripción. |
| D-11 | Administrador ve todo el menú aunque solo puede usar Personas y áreas. | Barra lateral del Administrador. | Mostrar solo los módulos a los que tiene acceso. Relacionado con la restricción del rol. |

---

## 9. Lo que no se ejecutó y por qué

- **CP-J04** aprobar solicitud del PAAR: cambiaría el plan de demostración.
- **CP-J12** certificar la revisión de accesos: es una acción de cierre que desactiva cuentas (ver H-J6).
- **CP-AD19** desactivar y reactivar personas: afecta cuentas del directorio y podría sincronizarse de vuelta.
- **CP-AD14** confirmar el cambio de responsable: enviaría correos a personas reales (H-AD11).
- **CP-U06, CP-U07** encuesta del Auditado y plan fuera de plazo: no se alcanzó tiempo en esta pasada. Pendiente.
- **Exportaciones CSV, Excel y PDF:** requieren permiso para descargar.
- **Pruebas contra Active Directory real:** no disponible. ADR-082 lo deja pendiente.
- **Paginación con gran volumen y rendimiento (RNF-03):** no se midió.
- **Pruebas E2E automatizadas:** no existen (H-QA-1).

---

## 10. Plan de mejoras y arreglos propuesto

Propuesta, **sin cambios en el código**. Se implementa cuando lo apruebes.

**Prioridad 1 — riesgos de datos y de operación (antes de usar con personas reales):**
1. **H-SEC-1:** decidir qué hacer con los datos reales en desarrollo (dejar de sincronizar el directorio en desarrollo, o purgar datos reales) y revisar la bandeja de salida. *Requiere tu decisión.*
2. **H-J6:** en Revisión de accesos, quitar «Mantener» por defecto; no reactivar cuentas revocadas; separar cuentas de servicio. *Requiere decidir si la baja se hace en el directorio.*
3. **H-AD14:** al asignar el primer responsable de un área, pasar los hallazgos abiertos del área, igual que en un cambio de responsable.
4. **H-AD11:** la vista previa del cambio de responsable no debe mostrar correos reales del directorio en un entorno de prueba, y la confirmación debe pedir revisión explícita.

**Prioridad 2 — errores que confunden al usuario:**
5. **H-AD1, H-AD2, H-AD4:** diccionario de etiquetas visibles y un error por campo junto al campo (D-4).
6. **H-AD15:** decidir si un Auditado puede no tener área. Hoy la regla y el directorio se contradicen. *Requiere tu decisión.*
7. **H-A1, H-AD10:** selector de áreas que solo ofrezca áreas que reciben hallazgos.
8. **H-AD6:** no permitir áreas duplicadas por tilde o mayúsculas (RF-64), y limpiar la demostración.
9. **H-A2:** marcar obligatorios y decir «Falta» cuando un selector esté vacío.

**Prioridad 3 — diseño:**
10. **D-1, D-2, D-3:** tablas responsivas a 1024 px, etiquetas de la barra lateral, texto visible en las acciones de Áreas.
11. **D-11:** mostrar al Administrador solo los módulos que puede usar.
12. **H-J5, H-J7:** un solo modo de guardado en toda la Configuración.

**Prioridad 4 — calidad:**
13. **H-QA-1:** crear la suite E2E con Playwright para los flujos de este informe (plan de acción, permisos por rol, alta de persona). Este informe deja los casos listos.
14. **H-API-1 y H-N1, H-N2:** mensajes y notificaciones.
15. **Lint:** revisar las 53 advertencias de `scripts/` (sobre todo expresiones regulares inseguras).
16. **Cookie `Secure`:** activarla al pasar a HTTPS.

---

## 11. Conclusión

El sistema **protege bien sus permisos**: 851 comprobaciones automáticas sin fallos, un rechazo correcto de CSRF y de origen ajeno, y cabeceras de seguridad adecuadas. No hay fallos críticos en los flujos probados.

Los problemas que más importan no son de programación sino de **datos y de reglas**: datos reales en un entorno de prueba (H-SEC-1), una revisión de accesos que no revoca de forma duradera las cuentas del directorio (H-J6), un área que se pierde al asignar el primer responsable (H-AD14), y una regla de Auditado sin área que contradice la sincronización (H-AD15).

Para un usuario sin capacitación, los mensajes de error con nombres internos (H-AD1, H-AD2, H-AD4) son lo que más confunde. Y la falta de pruebas E2E (H-QA-1) hace que cada cambio dependa de revisar a mano.

## 9. Estado de aplicación (segunda pasada)

Decisión del usuario: se aplican todos los hallazgos pendientes, incluidos los de diseño (no se dan por buenos). **Queda fuera todo lo del directorio activo (AD) y lo ligado a él** (sincronización, cuentas y áreas que vienen del directorio). Las cuentas, áreas y textos locales sí se corrigen.

| Hallazgo | Estado | Nota |
|---|---|---|
| H-SEC-1, H-AD15 | Corregido | ADR-091 |
| H-AD1, H-AD2, H-AD4 | Corregido | Etiquetas de `errores.campos` |
| H-A1, H-AD10 | Corregido | El selector ofrece solo áreas con responsable (`recibeHallazgos`) |
| H-AD14 | Corregido | Al asignar el primer responsable pasan los hallazgos abiertos del área (evento `titular_cambiado`) |
| H-J6 | Corregido en lo local | Sin decisión por defecto; certificar exige decidir cada cuenta. Fuera de alcance: la reactivación por sincronización del directorio (ligada al AD) |
| H-N1 | Corregido | Al aprobar o rechazar la solicitud, su aviso queda leído; el enlace apunta a la solicitud |
| H-N2 | Corregido | No se repite un aviso no leído con el mismo tipo, título y enlace |
| H-A2 | Corregido | Selector vacío dice «Falta» |
| H-A5 | Corregido | El texto aclara que los requisitos bloquean solo la emisión |
| H-A10 | Corregido en lo visible | El mensaje lista los dominios permitidos. La repetición de «http» no se reprodujo en el código |
| H-API-1 | Corregido | Identificadores de ruta etiquetados como «(identificador)» |
| H-J1, H-J4, D-5 | Corregido | «Emitir» deshabilitado (no solo aria) y el motivo visible |
| H-J5 | Parcial | El RUC ya tiene nombre visible; el autoguardado sigue igual (decisión de diseño pendiente) |
| H-J7 | Sin cambio de modo | Cada pestaña dice cómo guarda. Unificar el modo de guardado es una decisión de producto |
| H-J3 | Corregido | «Sin plan de acción» en todo el texto de hallazgos |
| H-J8, D-10 | Corregido | Segmento con descripción |
| H-AD5, D-6 | Corregido | Texto de ayuda del área más corto |
| H-AD7 | Corregido | El subtítulo define responsable y suplente; la acción de la tabla dice «Cambiar» |
| H-AD8, D-3 | Corregido | Acciones de Áreas con texto visible |
| H-A7, D-2 | Corregido | La barra lateral conserva etiquetas desde 1024 px |
| H-A8, H-A4, D-1 | Corregido | Columna de acciones (o «Ver detalle») fijada a la derecha en Hallazgos y demás tablas. Verificado en navegador a 1024 y 768 px |
| D-7, H-AD13 | Corregido | Títulos en dos líneas en celular |
| D-8, H-P1 | Corregido | Leyenda de celdas con trama bajo el cronograma |
| D-4 | Corregido | El error del servidor va junto a cada campo en los formularios con validación de campos (áreas, personas, hallazgo, informe, actividad del PAAR, respuesta, reprogramación, verificación, cierre, configuración, almacenamiento, correo, respaldos, reglas, autenticación, encuesta, trimestral y asistente de instalación). El avance de evidencias y el SMTP opcional también muestran el error junto al campo |
| D-9, H-D1 | No confirmado | No se reprodujo el bloque vacío |
| D-11 | No aplica | El menú ya filtra por permiso; el Administrador tiene los módulos de sistema según 02_FLUJOS §1 |
| H-A3 | Corregido | El modal del hallazgo cabe en 768 px y su botón queda a la vista (prueba `e2e/visual.spec.ts`) |
| H-A6 | Parcial | Explicaciones de «papeles de trabajo» y «reunión de cierre» en la pantalla del informe |
| H-AD6 | Fuera de alcance | Áreas del directorio (AD) |
| H-AD11 | Fuera de alcance | Vista previa con correos del directorio (AD) |
| H-AD9, H-A9, H-J2, H-AD12 | Datos de demostración | Decisión sobre datos de prueba, no de código |
| H-QA-1 | Parcial (ADR-093) | Playwright con 23 pruebas en `e2e/`: ingreso y menú por rol, flujos F-01 a F-05 y F-09 a F-13 hasta el estado que la interfaz permite validar, F-06 a F-08 en sus pantallas, requisitos de emisión del informe y revisión de diseño (H-A3, H-A7). No ejecutan emisión, aprobaciones de cierre ni verificación con cambio de estado |
