# Informe total de pruebas de aceptación (UAT) y revisión UI/UX — SIGAUD

**Fecha:** 16/12/2026
**Ambiente:** desarrollo local (`http://localhost:5173`, API `127.0.0.1:3100`), cooperativa ficticia «COAC Horizonte Andino Ltda.».
**Commit probado:** `main` @ `b94d2ed`.
**Detalle de cada hallazgo:** [informe-uat-2026-12-16.md](informe-uat-2026-12-16.md) (reproducciones y textos exactos). Este documento es el consolidado.

---

## 1. Resumen ejecutivo

- **Perfiles probados:** Auditor, Jefatura de Auditoría, Administrador (solo Personas y áreas, como se pidió) y Auditado (flujo de plan de acción).
- **Resultado global:** no hay hallazgos críticos. El sistema **funciona de punta a punta** en el flujo principal: informe → hallazgo → reunión de cierre → papel → revisión → emisión → respuesta del Auditado → aprobación del plan. Los controles de permisos y de segregación de funciones se comportaron bien.
- **Problemas principales:**
  1. **Los mensajes de error hablan en lenguaje técnico** (`aliasCorreo`, `usuarioId`, `nombreCompleto`, «demasiado bajo»). Es el problema más repetido.
  2. **Un error de datos con efecto real:** el primer responsable de un área no recibe los hallazgos abiertos del área (H-AD14).
  3. **Riesgo operativo en Revisión de accesos:** la pantalla lista cuentas reales del directorio, incluidas cuentas de proveedores, con «Mantener» como decisión por defecto. Certificar sin revisar desactivaría cuentas de personas reales (H-J6).
  4. **Diseño:** el sistema tiene buena base visual, pero a 1024 px varias tablas se cortan y el texto de ayuda de algunos formularios es denso.
- **Conclusión:** es utilizable por un perfil que ya conoce el sistema. Para un usuario sin capacitación, necesita trabajar los mensajes de error y las pantallas de Áreas y Revisión de accesos antes de entregarse.

## 2. Alcance y método

- Recorrido por la interfaz como usuario sin capacitación. Cada acción se ejecutó y su resultado se comprobó en pantalla. Cuando hubo duda, se consultó la base de desarrollo.
- Viewports probados: **1024 × 768** (principal), **1280 × 800**, **1440 × 900** y **375 × 812** (móvil).
- Datos de prueba creados (solo en la base de desarrollo): persona `qa.auditado`, informe `INF2026-11` con su hallazgo, reunión de cierre y papel de trabajo ficticio. Ver §8.

**No se hizo, a propósito:**
- No se certificó la Revisión de accesos (es un cierre que desactiva cuentas).
- No se confirmó ningún cambio de responsable de un área real (enviaría correo a personas reales del directorio).
- No se descargó ningún archivo (requiere permiso explícito).
- No se usaron los módulos Correo, Almacenamiento, Respaldos, Autenticación, Reglas de alerta, Bitácora ni Sistema: el Administrador solo usó Personas y áreas.

## 3. Resultados por perfil

### 3.1 Auditor (`rparedes`)

| Pantalla | Resultado |
|---|---|
| Panel | Carga. Indicadores claros, con texto de estado general («0 de 1 indicadores con meta la cumplen…»). |
| PAAR 2026 | Carga y muestra las seis pestañas (Resumen, Matriz, Cronograma, Actividades, Recursos, Indicadores, Cambios). Bloqueo de «Enviado» visible en el paso de estado. |
| Informes | Lista, filtros y **Nuevo informe**. Validación de asunto correcta. |
| Hallazgos | Alta de hallazgo: validaciones correctas pero con nombres de campo sin etiqueta clara (H-A2). |
| Envío a revisión | Funciona. El aviso de confirmación explica el paso. |
| Enlace del papel de trabajo | Rechaza http y dominios no permitidos, con mensajes poco claros (H-A10). |
| Reportes | Carga. «Vencidos y escalamiento» abre con indicadores. La columna «Ver reporte» queda cortada a 1024 px. |
| Informe trimestral | Estado vacío correcto. |
| Notificaciones | Panel funcional. Una notificación de «solicitud por aprobar» sigue «Nueva» aunque el Auditor ya aprobó el plan (H-N1). Hay notificaciones repetidas (H-N2). |

**Positivo:** la pantalla de confirmación de «Enviar a revisión» explica qué pasará. El botón «Retirar envío» permite revertir.

### 3.2 Jefatura de Auditoría (`pvega`)

| Pantalla | Resultado |
|---|---|
| PAAR: «Pendientes de su acción» | Muy claro: lista cada solicitud y la aprobación pendiente con botón de acción. |
| Solicitud de cambio al PAAR (N4) | Modal claro: cambio, actividad, motivo y quién lo pidió. **Rechazar sin motivo → «Escriba el motivo.»** (correcto). |
| Informe: devolver sin motivo | «Escriba el motivo.» (correcto). |
| Informe: emitir | Con requisitos pendientes, el botón queda deshabilitado y explica qué falta. **Funciona el paso real:** emitido tras reunión de cierre y visto bueno. |
| Configuración: Cooperativa | Campos y ayudas claros. Autoguardado al salir del campo (ver H-J5 y H-J7). |
| Configuración: Equipo | Tabla con código, cargo, especialidad y estado. La tabla se corta a 1024 px. |
| Configuración: Metodología | Escala editable por impacto y probabilidad. Texto de ayuda contradictorio con la pestaña Cooperativa (H-J7). |
| Configuración: Normativas e indicadores | Catálogo y tabla de indicadores. El botón «Agregar actividad» se corta a 1024 px. |
| Configuración: Aprobación y plazos | Campos claros con unidades. |
| Configuración: Roles | Roles base con candado y conteo de personas. Muy claro. |
| Revisión de accesos | Carga 97 cuentas. **No se certificó.** Ver H-J6. |

**Positivo:** la lista de PAAR con «Pendientes de su acción» evita buscar trabajo. Los motivos de bloqueo son el mejor mensaje de estado del sistema.

### 3.3 Administrador (`admin`), solo Personas y áreas

| Pantalla | Resultado |
|---|---|
| Acceso a módulos fuera de su rol | La barra lateral muestra todos los módulos, aunque no tiene acceso a la mayoría. Al entrar a una ruta inexistente, aparece «No encontramos esa página». |
| Personas: lista | Carga 97 personas, con búsqueda y filtros por rol y estado. La búsqueda por «qa» encontró la persona correcta. |
| Personas: editar | Formulario claro. Con nombre vacío, el error dice «nombreCompleto es demasiado bajo» (H-AD4). |
| Personas: alta vacía | Varios errores con nombres internos y una etiqueta equivocada (H-AD4). |
| Áreas: chips y contadores | Claros: Todas 22, Del AD 22, Locales 0, Sin responsable 19. |
| Áreas: nuevo cargo | Validación de nombre correcta. Con correo inválido: «aliasCorreo» (H-AD1). Con datos válidos: creado. |
| Áreas: cambiar responsable | El texto de ayuda es correcto. Sin elegir persona: «usuarioId» (H-AD2). El selector ofrece una sola persona sin explicar por qué (H-AD10). La vista previa muestra correos reales del directorio (H-AD11). |
| Áreas: eliminar | Pide motivo y explica la regla («Solo se puede eliminar si nunca tuvo hallazgos»). Un área del AD no tiene eliminar, lo cual es correcto. |
| Móvil 375 px | Las tablas se vuelven tarjetas y se entienden. El título se corta (H-AD13). |

**Restricción respetada:** el Administrador no entró a ningún otro módulo.

### 3.4 Auditado (`qa.auditado`, y `crios`/`gortiz` en la primera pasada)

| Pantalla | Resultado |
|---|---|
| Navegación | Solo Panel e Hallazgos. Correcto. |
| Hallazgos «Pendientes de su acción» | Muy claro: «Contestar la encuesta» y «Responder el hallazgo». |
| Responder: vacío | Lista de campos faltantes y fecha no válida (correcto, aunque con nombres de campo como «Quién la ejecuta»). |
| Responder: «Acepta con un plan» | Correcto. Estado «Plan por aprobar» con historial y fecha propuesta. |
| Acceso a Personas y áreas | Mensaje «No tiene acceso a esta sección…» (correcto). |

## 4. Flujo completo de plan de acción (probado de punta a punta)

| Paso | Perfil | Resultado |
|---|---|---|
| Crear informe y hallazgo en Operaciones | Auditor | Correcto. |
| Registrar reunión de cierre | Auditor | Correcto. |
| Enlace http | Auditor | Rechazado, mensaje repetido (H-A10). |
| Enlace de dominio no permitido | Auditor | Rechazado, sin lista de dominios (H-A10). |
| Enviar a revisión | Auditor | Correcto. |
| Visto bueno al papel | Jefatura | Correcto. |
| Emitir | Jefatura | Correcto. «Cumple los requisitos para emitir». |
| Ver el hallazgo | Auditado | Correcto. Aparece en «Pendientes». |
| Responder vacío | Auditado | Correcto. |
| Responder con plan | Auditado | Correcto. «Plan por aprobar». |
| Devolver sin motivo | Auditor | «Escriba el motivo.» (correcto). |
| Aprobar plan (fecha dentro de 180 días) | Auditor | Correcto. Pasa a «En curso». |

**No probado:** la ruta en que la fecha propuesta supera el plazo (requiere aprobación de la Jefatura), contestar la encuesta, y devolver un plan con motivo.

## 5. Revisión de UI/UX

### 5.1 Lo que funciona bien

- **Coherencia visual:** paleta teal consistente, tarjetas con sombra suave y estados con píldoras de color. Los estados se leen igual en todas las pantallas.
- **Jerarquía:** los títulos y las acciones principales están claros. Los botones primarios son fáciles de identificar.
- **Estados vacíos:** explican qué pasará («Todavía no hay informes trimestrales… El sistema genera el borrador…»).
- **Confirmaciones:** los diálogos de acción explican las consecuencias antes de confirmar.
- **Móvil:** la tabla de Áreas se convierte en tarjetas legibles y el menú es un botón hamburguesa.
- **Anchos de escritorio:** a 1280 y 1440 px la barra lateral muestra etiquetas y las tablas caben.

### 5.2 Problemas de diseño

| ID | Problema | Dónde | Recomendación |
|---|---|---|---|
| D-1 | Tablas y botones cortados a 1024 px: la columna de acciones queda fuera de la pantalla. | Hallazgos, Reportes, Actividades PAAR, Equipo, Normativas, Historial de cambios | Ocultar columnas secundarias en anchos medianos o pasar acciones a un menú «…». |
| D-2 | Barra lateral sin etiquetas cuando se contrae (a 1024 px). | Todos los perfiles | Mostrar etiqueta al pasar el mouse y en el lector de pantalla; o no contraer por debajo de 1280. |
| D-3 | Botones solo con íconos en las acciones de Áreas (lápiz, ⇄, …). | Personas y áreas | Texto visible junto al ícono o tooltip permanente en el primer uso. |
| D-4 | Mensajes de error en un bloque al pie del formulario, lejos del campo. | Formularios de alta y edición | Mensaje junto a cada campo, con borde rojo en el campo. |
| D-5 | Botón «Emitir» deshabilitado con aspecto casi igual al activo. | Informe | Gris y con el motivo junto al botón. |
| D-6 | Texto de ayuda denso y mezcla de tres conceptos. | Alta de persona, campo Área | Una línea de ayuda y aviso visible solo cuando el rol cambie de verdad. |
| D-7 | Título truncado en móvil. | Encabezados en 375 px | Permitir dos líneas o reducir el título. |
| D-8 | Gráficas sin leyenda: las celdas con trama del cronograma no se explican. | PAAR → Cronograma | Leyenda debajo de la tabla. |
| D-9 | Un bloque grande vacío en el Panel, a 1024 px. | Dashboard | Revisar si el gráfico no cargó o si el bloque necesita contenido. (No confirmado.) |
| D-10 | Campo «Segmento» con un número («2») sin contexto. | Configuración → Cooperativa, PAAR → Resumen | Mostrar la unidad o la descripción del segmento. |

## 6. Hallazgos consolidados por criticidad

**Criterio:** *Crítica* impide completar un flujo principal o expone datos. *Alta* bloquea o confunde en un flujo principal, o tiene riesgo operativo. *Media* degrada la experiencia pero hay salida. *Baja* es cosmética o de datos de demostración.

### Altas (8)

| ID | Perfil | Resumen |
|---|---|---|
| H-AD14 | Auditor / Admin | Al asignar el primer responsable de un área, los hallazgos abiertos de esa área no le pasan. Confirmado en base: `INF2026-10-1` sigue sin titular y su informe está en revisión. **El impacto aparece al emitir ese informe**, porque ningún Auditado lo verá sin titular. |
| H-J6 | Jefatura | **Revisión de accesos no cumple su propósito con cuentas del directorio.** Verificado en código y base (detalle en §6.1): (a) una cuenta del directorio revocada vuelve a activarse en la siguiente sincronización; (b) la pantalla marca «Mantener» por defecto, así que se puede certificar sin decidir nada; (c) 3 cuentas que no son personas (CloudStudio, DPSOFT, svc-authservice) tienen rol Auditado. |
| H-AD11 | Admin | La vista previa del cambio de responsable muestra correos reales del directorio. En un entorno de prueba, confirmar enviaría un correo a una persona real. |
| H-A1 | Auditor | El selector de áreas ofrece Crédito y Tesorería, que luego el sistema rechaza al guardar. Solo Operaciones se acepta. |
| H-AD1 | Admin | Error de correo con el nombre interno «aliasCorreo». |
| H-AD2 | Admin | Error al cambiar el responsable sin elegir persona: «usuarioId». |
| H-AD4 | Admin | Alta y edición de persona con nombres internos («nombreCompleto»), etiqueta equivocada («Área responsable») y «demasiado bajo». |
| H-AD3 | Admin | Correo válido rechazado al escribir con teclado. **No confirmado**: requiere verificación a mano. |

### Medias (19)

| ID | Perfil | Resumen |
|---|---|---|
| H-A2 | Auditor | Validación de hallazgo sin campos obligatorios marcados y con etiquetas técnicas. |
| H-A3 | Auditor | Modal del hallazgo más alto que la pantalla a 768 px; el error queda sobre los botones. |
| H-A4 | Auditor | Columna «Ver detalle» de Hallazgos cortada a 1024 px (D-1). |
| H-A5 | Auditor | Panel «Faltan requisitos para emitir» en Informe en revisión: no aclara si impiden enviar. |
| H-A7 | Auditor | Barra lateral sin etiquetas al contraerse (D-2). Con etiquetas a 1280 y 1440 px. **Bajada de Alta a Media** tras revisar anchos. |
| H-A8 | Auditor | Columna «Ver reporte» cortada a 1024 px (D-1). |
| H-A10 | Auditor | Mensajes del enlace del papel: http repetido sin pista de https; dominio no permitido sin lista de dominios. |
| H-J1 | Jefatura | Botón «Emitir» deshabilitado con aspecto de activo (D-5). |
| H-J2 | Jefatura | Revisión de accesos incluye cuentas de prueba («Admin Prueba», «Administrador»). |
| H-J4 | Jefatura | Motivo de bloqueo de «Emitir» poco visible. |
| H-J5 | Jefatura | Autoguardado al salir del campo sin aviso claro: un RUC inválido muestra «ruc» y el valor anterior queda. |
| H-J7 | Jefatura | Configuración contradice su propia ayuda: la pestaña Cooperativa dice que guarda al salir del campo; Metodología dice «Todo se guarda junto, con el botón de abajo». |
| H-N1 | Auditor | Notificación de «solicitud por aprobar» sigue «Nueva» aunque la acción ya se hizo. |
| H-AD5 | Admin | Texto de ayuda denso en el alta de persona (D-6). |
| H-AD6 | Admin | Áreas «Creditos» y «Crédito» duplicadas en el selector de hallazgos. |
| H-AD7 | Admin | Tres conceptos de «responsable» en Áreas (Jefe, Por definir, Suplencias). |
| H-AD8 | Admin | Acciones de Áreas solo con íconos (D-3). |
| H-AD10 | Admin | El selector de responsable ofrece una sola persona sin explicar que el resto ya son responsables de otra área. |
| H-AD12 | Admin | Solo 1 de 22 áreas acepta hallazgos en la demostración (dato de demo). |

### Bajas (9)

| ID | Perfil | Resumen |
|---|---|---|
| H-A6 | Auditor | Jerga sin explicación: «papeles de trabajo», «reunión de cierre», «Carpeta de archivos». |
| H-A9 | Auditor | Datos de prueba en la lista de informes («prueba plan», «Prueba SIGUA»). |
| H-J3 | Jefatura | «Sin plan» tiene dos nombres distintos según la pantalla (PAAR y Hallazgos). |
| H-J8 | Jefatura | Campo «Segmento» con número sin contexto (D-10). |
| H-P1 | Jefatura / Auditor | Cronograma del PAAR sin leyenda para las celdas con trama (D-8). |
| H-N2 | Auditor | Notificaciones repetidas para el mismo informe. |
| H-D1 | Todos | Bloque vacío en el Panel a 1024 px (D-9). No confirmado. |
| H-AD9 | Admin | Datos de prueba en la lista de Personas («Admin Prueba», «Prueba AD»). |
| H-AD13 | Admin | Título truncado en móvil (D-7). |

**Total:** 0 críticas · 8 altas (una sin confirmar) · 19 medias · 9 bajas · **36 hallazgos**.

**Cambios frente a la versión anterior:** H-A7 bajó de alta a media. Se añadieron H-J6, H-J7, H-J8, H-P1, H-D1, H-N1 y H-N2. H-AD14 se corrigió: el impacto depende de emitir el informe.

### 6.1 Detalle de H-J6 (revisión de accesos)

**Qué dice la especificación:** RF-101 y ADR-063 piden una revisión trimestral certificada por la Jefatura. Cada cuenta activa necesita una decisión y los revocados se desactivan. ADR-082 dice que las cuentas `ldap` siguen al directorio.

**Lo que encontré:**

1. **Revocar una cuenta del directorio no dura.** El trabajo de sincronización corre cada 5 minutos y sincroniza según el intervalo configurado (60 minutos por defecto). En cada sincronización, `activo` toma el valor del directorio (`sincronizacion-directorio.servicio.ts`, línea 184). Si la persona sigue activa en el directorio, la cuenta vuelve a quedar activa. La bitácora de la revisión dice «desactivado», pero la cuenta vuelve. Lo confirma también la prueba de integración de reactivación.
2. **Se puede certificar sin decidir nada.** La pantalla muestra «Mantener» para cualquier cuenta sin decisión (`PaginaRevisionAccesos.tsx`, línea 62). Al certificar, envía «mantener» para todas. La API no puede distinguir una decisión real de una predeterminada. ADR-063 pide «una decisión por cada cuenta». Esto no cumple ese requisito.
3. **La lista incluye cuentas que no son personas.** En la base de desarrollo hay 97 cuentas activas: 83 `ldap` y 14 `local`. Tres no tienen correo y no parecen personas: `cloudstudio`, `dpsoft` y `svc-authservice`. Tienen rol Auditado. Esto se da porque la sincronización crea como Auditado, sin área, toda cuenta nueva del directorio (ADR-082). No hay filtro que excluya cuentas de servicio.
4. **Las 83 cuentas del directorio figuran como «Nunca ingresó»** en los datos de desarrollo. Es un dato de prueba: el ingreso con directorio no se probó contra un Active Directory real (ADR-082, pendiente). No lo tomo como defecto del código, pero hay que verificarlo antes de confiar en el filtro de 90 días.

**Recomendaciones (requieren una decisión de la cooperativa):**

- Para cuentas `ldap`, la revisión debe **dar de baja en el directorio**, o al menos **no reactivar** una cuenta revocada en la revisión hasta que el directorio la deshabilite. Hoy no hay ninguna de las dos cosas.
- Quitar el «Mantener» predeterminado: el botón de certificar debe quedar deshabilitado hasta que cada fila tenga una decisión elegida.
- Excluir o marcar las cuentas que no son personas, y no asignarles rol Auditado por defecto.

## 7. Lo que no se probó

- **Ruta con fecha que supera el plazo** (requiere aprobación de la Jefatura).
- **Encuesta de satisfacción del informe.**
- **Devolver un plan con motivo** y ver cómo lo responde el Auditado.
- **Aprobar o rechazar solicitudes de cambio al PAAR** (se probó el modal y la validación de motivo; no se aprobó ninguna solicitud para no alterar el plan).
- **Certificar la Revisión de accesos** (acción de cierre; ver H-J6).
- **Exportaciones CSV, Excel y PDF** (requieren permiso para descargar).
- **Cambio real de responsable** con correos (ver H-AD11).
- **Paginación con muchos registros.**
- **Tablero y dashboards gerenciales completos** (solo el Panel del Auditor).
- **Sincronizar desde AD** y desactivar cuentas (efectos fuera del sistema).
- **Verificación de H-AD3** a mano.

## 8. Datos de prueba creados y decisiones tomadas

Todo se creó en la base de desarrollo, nunca en una base de cooperativa real.

- **Persona `qa.auditado`** («Auditado Prueba QA», `qa.auditado@horizonteandino.test`), rol Auditado, área Operaciones.
- **Contraseña de `qa.auditado`:** se copió el hash de la contraseña de demostración con un `UPDATE` directo, porque no hay buzón para la invitación. **No es un procedimiento de la aplicación.** Conviene borrar la cuenta antes de cualquier uso real.
- **Informe `INF2026-11`** con el hallazgo `INF2026-11-1`, reunión de cierre y papel de trabajo con un enlace de SharePoint ficticio (`horizonte-andino-qa.sharepoint.com`).
- Se emitió `INF2026-11`. Los avisos de emisión solo llegan a cuentas de prueba, lo cual se verificó antes de emitir.

## 9. Recomendaciones, en orden de prioridad

1. **H-J6 (riesgo operativo):** antes de usar Revisión de accesos en producción, revisar que la lista solo contenga cuentas de personas que deben seguir o dejar de tener acceso, y separar las cuentas de proveedores.
2. **H-AD14:** al asignar el primer responsable, pasar los hallazgos abiertos del área, igual que en un cambio de responsable (ADR-090). Probar con un informe emitido.
3. **Mensajes de error (H-AD1, H-AD2, H-AD4, H-A10):** un diccionario de etiquetas visibles para los nombres de campo, y un mensaje por campo junto al campo (D-4).
4. **H-AD11:** que el entorno de desarrollo no pueda enviar correos a cuentas reales, o que la vista previa avise cuando el destinatario no sea de demostración.
5. **H-A1 y H-AD10:** filtrar el selector de áreas para hallazgos, o deshabilitar las demás con su motivo.
6. **Diseño (D-1, D-2, D-3):** tablas responsivas a 1024 px, etiquetas en la barra lateral al contraerse y texto visible en las acciones de Áreas.
7. **Coherencia de guardado (H-J5, H-J7):** elegir un solo modo (autoguardado o botón) y decirlo igual en todas las pestañas de Configuración.
8. **Limpieza de datos de demostración** (H-A9, H-AD6, H-AD9, H-AD12) y de notificaciones repetidas (H-N2).
9. **Glosario corto** en el primer uso de: responsable, titular, suplencia, papeles de trabajo, reunión de cierre.

## 10. Conclusión general

El aplicativo **cumple su flujo principal de principio a fin** y los permisos se aplican en el servidor. No hay hallazgos críticos.

Para un usuario sin capacitación no es todavía suficientemente claro, por tres razones:

1. **Los errores hablan en lenguaje técnico** y muchas veces no dicen qué campo falló.
2. **Hay un error de datos con efecto real** (H-AD14) y **un riesgo operativo** en Revisión de accesos (H-J6) que conviene resolver antes de usar esas pantallas en producción.
3. **El diseño es sólido en escritorio amplio** (1280 y 1440 px), pero a 1024 px las tablas y las acciones se cortan.

Con las recomendaciones 1 a 5 el aplicativo queda en buen nivel para una capacitación breve. Las recomendaciones 6 a 9 son de pulido.
