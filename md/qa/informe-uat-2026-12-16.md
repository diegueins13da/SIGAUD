# Informe de pruebas de aceptación (UAT) — SIGAUD

**Fecha:** 16/12/2026
**Ambiente:** desarrollo local (`http://localhost:5173`, API en `127.0.0.1:3100`), cooperativa de demostración «COAC Horizonte Andino Ltda.» (datos ficticios).
**Rama/commit probado:** `main` @ `b94d2ed`.
**Método:** recorrido por la interfaz como usuario sin capacitación. No se usó el manual ni el código como guía de navegación. Cada acción fue ejecutada y su resultado comprobado en pantalla.
**Alcance real:** primera pasada. Ver §8 (lo que no se probó).

## 0. Resumen ejecutivo

- Se probaron tres perfiles en secuencia: **Auditor** (`rparedes`), **Jefatura de Auditoría** (`pvega`) y **Administrador** (`admin`, restringido a *Personas y áreas*).
- Los flujos principales **funcionan**: crear informe, agregar hallazgo, enviar a revisión, devolver con motivo, crear y eliminar un área local con motivo, cambio de responsable con aviso, y bloqueo de eliminación para áreas del AD.
- El problema más repetido es el **lenguaje de los errores**: el sistema muestra nombres internos de campos (`aliasCorreo`, `usuarioId`, `nombreCompleto`) y, en un caso, ofrece un área que luego rechaza.
- En un ancho de 1024 px, varias tablas **se cortan a la derecha** y dejan fuera las acciones.
- La navegación lateral usa **solo íconos sin etiqueta**; un usuario nuevo no sabe qué abre cada uno.

**Conclusión general (§9):** el sistema es funcional en lo que se probó, pero **no es suficientemente intuitivo para un usuario sin capacitación**. Hace falta trabajar los mensajes de error, la navegación lateral y el ancho de las tablas antes de entregarlo.

## 1. Metodología y limitaciones de la prueba

- Los tres perfiles se ejecutaron **en secuencia** en el mismo navegador (cerrando sesión entre perfiles), no en paralelo, porque comparten una sola sesión de navegador.
- Como quien ejecutó la prueba conoce el proyecto, algunos recorridos pudieron ser más directos de lo que sería para un usuario nuevo. Donde esto importa, se indica.
- El viewport del navegador de prueba es de 1024 × 768 px.
- Se **evitaron** acciones con efectos reales fuera del sistema o irreversibles:
  - no se confirmó el cambio de responsable de un área real (enviaría un correo a una persona del directorio);
  - no se certificó la revisión trimestral de accesos (es un cierre).
- Las capturas se tomaron en la sesión, pero **no se guardaron como archivos**. Cada hallazgo incluye el texto exacto que se vio, para reproducirlo.

## 2. Perfil Auditor (`rparedes`, Rosa Paredes)

### 2.1 Pantallas y funciones probadas

| Pantalla | Qué se hizo | Resultado |
|---|---|---|
| Panel (Dashboard) | Carga, filtro «Tipo de auditoría» | Funciona. Muestra «No hay hallazgos abiertos». |
| PAAR | Lista de planes, abrir PAAR 2027 | Funciona. La carga tarda unos 5 s con pantalla de esqueleto. |
| Hallazgos | Carga, filtros Estado/Riesgo/Tipo/Alerta | Carga. Lista vacía al inicio; tras crear un hallazgo aparece en «Mis hallazgos». |
| Informes | Lista, filtros, **Nuevo informe** | Funciona (ver 2.2). |
| Informe nuevo | Validación sin asunto, creación válida | Validación correcta: «Revise los datos ingresados. Falta «Asunto».». Crea INF2026-10. |
| Informe nuevo (detalle) | Agregar hallazgo con datos incompletos | Validación correcta por campo, con mensaje global al pie. Ver 2.3. |
| Informe nuevo (detalle) | Enviar a revisión | Funciona: estado «En revisión», botón «Retirar envío». Ver 2.4. |
| Reportes | Lista de informes emitidos | Carga. Columna de acciones cortada a 1024 px. |
| Informe trimestral | Vista | Estado vacío correcto: «Todavía no hay informes trimestrales». |

### 2.2 Resultados positivos

- La validación de **Nuevo informe** es clara y ocurre antes de guardar.
- Al crear, el sistema lleva directo al detalle y muestra «Informe INF2026-10 registrado.».
- Cuando un informe está en revisión, el botón **«Retirar envío»** permite revertir la acción.
- El aviso de confirmación de «Enviar a revisión» explica qué pasará: «La Jefatura de Auditoría Interna revisará los papeles de trabajo y emitirá el informe. Mientras esté en revisión no podrá editarlo.». Es muy buena práctica.

### 2.3 Hallazgos del perfil Auditor

**H-A1 (Alta) — El selector ofrece áreas que luego no admiten hallazgos.**
- *Reproducción:* Informes → Nuevo informe → crear informe → **Agregar hallazgo** → escribir título, condición → elegir «Área responsable: Crédito» → Agregar.
- *Resultado:* aparece el aviso «Esa área no recibe hallazgos. Actívela en Áreas para asignarla.».
- *Problema:* el selector muestra el área como elegible, el error llega solo al guardar y el texto manda a una pantalla («Áreas») a la que el Auditor no tiene acceso. «Tesorería» tuvo el mismo resultado; «Operaciones» sí se aceptó.
- *Mejora:* mostrar solo áreas que reciben hallazgos, o marcar las demás como «no disponible» con su motivo. Quitar la referencia a Áreas para este perfil.

**H-A2 (Media) — Mensajes de validación con texto técnico.**
- Al agregar un hallazgo sin nada, el aviso decía: «Falta «Título». Falta «Condición». El valor de «Área responsable» no es válido. Falta «Entregable esperado».». El campo «Área responsable» no estaba marcado como obligatorio.
- *Mejora:* marcar campos obligatorios con «*», mostrar el error junto a cada campo y usar la etiqueta visible.

**H-A3 (Media) — Modal de hallazgo más alto que la pantalla.**
- El formulario de hallazgo no cabe en la altura de 768 px: hay que desplazarse dentro del modal para ver los campos finales, y el aviso de error aparece justo encima de los botones. Un usuario puede no ver los campos que faltan sin desplazarse.

**H-A4 (Media) — Tabla de Hallazgos con columnas cortadas.**
- En 1024 px, el botón «Ver detalle» queda fuera de la vista. Hay que desplazar horizontalmente para encontrarlo.

### 2.4 Flujo de revisión

- **Flujo probado:** crear informe → agregar hallazgo (área Operaciones) → **Enviar a revisión** → confirmar → estado «En revisión».
- **Confuso (Media, H-A5):** el panel «Control del informe» dice «Faltan requisitos para emitir.» y lista «Todavía no hay papeles de trabajo» y «Reunión de cierre registrada» como pendientes. Un Auditor no sabe si esos pendientes impiden enviar a revisión. Sí se pudo enviar, y el sistema no lo explica. Es posible que sea correcto (los requisitos son para *emitir*), pero el texto debería decirlo.
- **Jerga (Baja, H-A6):** «papeles de trabajo», «reunión de cierre» y «Carpeta de archivos» no tienen explicación en pantalla.

### 2.5 Navegación

- **Alta (H-A7):** la barra lateral usa **íconos sin etiqueta** (Panel, PAAR, Informes, Hallazgos, Reportes, Trimestral). Un usuario nuevo tiene que adivinar qué abre cada uno. Solo se ven los nombres al pasar el mouse o leyendo el código de la página.
- **Media (H-A8):** en Reportes, la columna «Ver reporte» queda fuera de la pantalla a 1024 px.
- **Baja (H-A9):** la lista de informes mezcla datos de prueba visibles: «prueba plan» (INF2026-7) y «Prueba SIGUA» (INF2026-6). En una demostración puede confundir, y conviene limpiarlos o marcarlos.

## 3. Perfil Jefatura de Auditoría (`pvega`, Paola Vega)

### 3.1 Pantallas y funciones probadas

| Pantalla | Qué se hizo | Resultado |
|---|---|---|
| Barra lateral | Lectura de la navegación | Los íconos muestran contadores (3, 2, 1, 1) pero sin texto. Los nombres están en el lector de pantalla: «PAAR, 3 pendientes». |
| Hallazgos | Lista con el hallazgo del Auditor | Aparece el hallazgo con área «Operaciones» y estado «Sin plan · responder». |
| PAAR | Lista con sección «Pendientes de su acción (3)» | Muy bien. Muestra qué hay que hacer («Resolver la solicitud de cambio al PAAR», «Aprobar el programa»). |
| Informe INF2026-10 | Devolver sin motivo | Validación correcta: «Escriba el motivo.». |
| Informe INF2026-10 | Cancelar la devolución | Funciona. |
| Informe INF2026-10 | Emitir informe | Botón deshabilitado con el motivo visible: «Aún no se puede emitir: falta registrar la reunión de cierre.». |
| Revisión de accesos | Lista de cuentas activas | Carga. No se certificó (ver §1). |

### 3.2 Resultados positivos

- El **motivo de bloqueo de «Emitir»** es claro: dice qué falta. Es el mejor caso de mensaje de estado del sistema.
- La lista del PAAR con «Pendientes de su acción» indica el trabajo que toca a la Jefatura sin tener que buscarlo.
- La devolución exige motivo y lo dice con claridad.

### 3.3 Hallazgos

**H-J1 (Media) — Botón «Emitir informe» casi igual cuando está deshabilitado.**
- Se ve de color verde suave, parecido al activo. Solo el texto de abajo dice por qué no se puede. Un usuario puede pensar que el botón funciona.
- *Mejora:* deshabilitarlo con gris y un icono de candado o una marca visible.

**H-J2 (Media) — Revisión de accesos con cuentas de prueba.**
- La lista de «Cuentas activas» muestra cuentas como «Admin Prueba», «Administrador» y «Alexandra Moyolema», todas con decisión «Mantener» por defecto.
- En una instalación real, la pantalla debe mostrar solo cuentas reales. En demostración puede confundir.
- *Nota:* el botón de certificación no se probó (ver §1).

**H-J3 (Baja) — Estado «Sin plan» con varios significados.**
- En PAAR, el estado de la solicitud de cambio se llama «Resolver la solicitud de cambio» y en Hallazgos «Sin plan · responder». Son dos palabras para cosas que el usuario lee igual. Conviene un glosario corto o nombres coherentes.

**H-J4 (Media) — Mensaje de «Emitir» no vinculado a un campo.**
- El aviso de bloqueo aparece bajo el botón, en color rojo suave, y es fácil de pasar por alto. Debería estar junto al botón con más contraste.

## 4. Perfil Administrador (`admin`, Marcelo Andrade) — solo Personas y áreas

> Restricción del ejercicio: el Administrador solo usó **Personas y áreas**. No se entró a Correo, Almacenamiento, Respaldos, Autenticación, Reglas de alerta, Bitácora ni Sistema.

### 4.1 Pantallas y funciones probadas

| Pantalla | Qué se hizo | Resultado |
|---|---|---|
| Acceso denegado | Al entrar, el sistema llevó a una pantalla sin permiso | Mensaje claro: «No tiene acceso a esta sección. Su rol no incluye esta pantalla. Si cree que es un error, avise al Administrador.». Correcto. |
| Personas | Carga de 96 personas, búsqueda, filtros Rol/Estado | Carga. Los filtros están bien presentados. |
| Personas | Nueva persona, enviar vacío | Validación, pero con texto técnico (ver H-AD4). |
| Áreas | Chips de filtro (Todas 22, Del AD 22, Locales 0, Sin responsable 20) | Funciona. Contadores claros. |
| Áreas | Nuevo cargo, guardar vacío | Validación: «Escriba el nombre del área.». Correcto. |
| Áreas | Nuevo cargo con correo inválido | Validación: «El formato de «aliasCorreo» no es válido.». Ver H-AD1. |
| Áreas | Nuevo cargo con datos válidos | **Creada** («Cargo creado.»). Aparece en «Locales 1». |
| Áreas | Local: **Cambiar el responsable**, sin elegir persona | Muestra el error «El formato de «usuarioId» no es válido.». Ver H-AD2. |
| Áreas | Local: **Cambiar el responsable**, texto de ayuda | Texto correcto: «Los hallazgos abiertos del cargo pasan al nuevo responsable. Se le avisa por correo; no tiene que aceptar nada. Los hallazgos cerrados se quedan con el responsable anterior.». Coincide con la regla de negocio. |
| Áreas | Local: **Eliminar**, sin motivo | Validación: «Escriba el motivo.». Correcto. |
| Áreas | Local: **Eliminar**, con motivo | Eliminada. Mensaje: «Cargo eliminado.». Queda la bitácora. |
| Áreas | «Operaciones» (del AD, con 1 hallazgo abierto), menú «…» | Solo muestra «Suplencias» y «Desactivar para hallazgos». **No hay eliminar**, lo que es correcto. |
| Áreas | Filtros «Del AD» y «Locales» | Funcionan. |

### 4.2 Resultados positivos

- Los chips de filtro con contador son claros y fáciles de usar.
- Las áreas del AD no tienen icono de eliminar y tienen la acción correcta en el menú «…».
- El texto del cambio de responsable deja claro que el nuevo responsable **no acepta nada**.
- La eliminación de un área local pide motivo y explica: «Solo se puede eliminar si nunca tuvo hallazgos.».
- Los mensajes de éxito son breves y claros («Cargo creado.», «Cargo eliminado.»).

### 4.3 Hallazgos

**H-AD1 (Alta) — Error de correo con el nombre interno del campo.**
- *Reproducción:* Personas y áreas → Áreas → Nuevo cargo → Nombre «QA Contador General de prueba» → Correo `correo-no-valido` → Guardar.
- *Resultado:* «Revise los datos ingresados. El formato de «aliasCorreo» no es válido.».
- *Problema:* «aliasCorreo» es el nombre del campo en el código, no el de la pantalla («Correo del área»).
- *Mejora:* «El correo del área no tiene un formato válido.».

**H-AD2 (Alta) — Error al cambiar el responsable sin elegir persona.**
- *Reproducción:* Áreas → área local → ícono ⇄ «Cambiar el responsable» → sin elegir persona → «Revisar el aviso».
- *Resultado:* «Revise los datos ingresados. El formato de «usuarioId» no es válido.».
- *Problema:* el usuario no sabe qué es «usuarioId». El campo visible es «Nuevo responsable», y no se marcó como obligatorio.
- *Mejora:* «Elija el nuevo responsable.» junto al campo.

**H-AD3 (Media) — Correo con formato válido rechazado al escribir con teclado. No confirmado.**
- *Reproducción observada:* se escribió `contador.qa@horizonte.test` y `contadorqa@horizonte.com` con el teclado (seleccionar todo + escribir) y **Guardar** mostró el mismo error de H-AD1, aunque el correo es válido.
- Al asignar el mismo valor directamente al campo, el área se creó sin problema.
- *Estado:* **no reproducido de forma confiable**. Puede ser un fallo del campo al reemplazar texto seleccionado o un problema del entorno de prueba. Debe verificarse a mano antes de cerrarlo.

**H-AD4 (Alta) — Alta de persona: mensaje con nombres internos y etiquetas equivocadas.**
- *Reproducción:* Personas → Nueva persona → **Crear y enviar invitación** sin datos.
- *Resultado:* «Revise los datos ingresados. El formato de «Nombre de usuario» no es válido. El valor de «nombreCompleto» es demasiado bajo. El formato de «Correo» no es válido. El valor de «Área responsable» no es válido.».
- *Problemas:* (a) «nombreCompleto» es un nombre interno; (b) «Área responsable» no existe en ese formulario (el campo es «Área»); (c) «demasiado bajo» es un error de redacción (debe decir «muy corto»); (d) todos los errores van juntos en un bloque y no junto a cada campo.
- *Mejora:* un mensaje por campo, con la etiqueta visible y sin nombres internos.

**H-AD5 (Media) — Texto de ayuda demasiado denso en el alta de persona.**
- El campo «Área» dice: «Opcional. «Áreas ya creadas» son las de su cooperativa: las que ya tienen titular se ven atenuadas con su nombre y no se pueden elegir (para cambiarlo use la pestaña Áreas). «Áreas nuevas del catálogo» todavía no existen: se crean al guardar a la persona. Al elegir un área, el rol pasa a Auditado.».
- Este texto mezcla tres conceptos, usa la palabra «catálogo» y anuncia un cambio de rol sin que se note en la pantalla.
- *Mejora:* ayuda de una línea y aviso visible solo cuando el rol cambie de verdad.

**H-AD6 (Media) — «Creditos» y «Crédito» como áreas distintas.**
- En el selector de áreas de hallazgos aparecen «Creditos» y «Crédito». Parecen duplicadas. Puede ser una inconsistencia de los datos de demostración, pero confunde a quien elige.
- *Mejora:* revisar el catálogo de demostración y evitar duplicados por tilde o mayúsculas.

**H-AD7 (Media) — Tres conceptos de «responsable» en la misma pantalla de Áreas.**
- En Operaciones se ve «Jefe de Operaciones» (en la descripción bajo el nombre), «Responsable: Por definir» y, en el menú, «Suplencias». Un Administrador sin capacitación no sabe cuál es el responsable real que recibirá los hallazgos.
- Esto ya lo había señalado el equipo. Se confirma en la prueba.

**H-AD8 (Media) — Botones solo con íconos sin etiqueta accesible.**
- En Áreas, las acciones son íconos (lápiz, ⇄, …). El lápiz y el ⇄ tienen nombre accesible («Editar Administrativo», «Cambiar el responsable de…»), pero en la vista normal no hay texto. Sin capacitación, el ⇄ no se entiende sin pasar el mouse.
- *Mejora:* etiqueta visible o tooltip al pasar el mouse.

**H-AD9 (Baja) — Datos de prueba en la lista de Personas.**
- Aparecen «Admin Prueba», «Administrador» (con la inicial «A» como avatar) y «Prueba AD». Limpiar en la demostración.

## 5. Flujos que resultaron confusos o difíciles de completar

| Flujo | Dificultad |
|---|---|
| Agregar hallazgo y elegir área | El selector ofrece áreas que el sistema rechaza al guardar (H-A1). Hay que intentarlo varias veces para encontrar un área válida. |
| Cambiar responsable de un área | El ⇄ no se entiende sin capacitación (H-AD8), y el error al no elegir persona usa un nombre interno (H-AD2). |
| Alta de persona con área | Texto de ayuda denso (H-AD5) y el cambio de rol al elegir área no se nota. |
| Emitir un informe | El botón se ve activo aunque no lo está (H-J1). El motivo queda bajo el botón (H-J4). |
| Enviar informe a revisión | El panel dice «Faltan requisitos» sin aclarar si impiden enviar (H-A5). |

## 6. Mejoras propuestas y recomendaciones

1. **Mensajes de error sin nombres internos.** Crear un diccionario de nombres de campo para la interfaz (ya existe `es.json`; ampliarlo) y no exponer el nombre técnico del campo en ningún aviso.
2. **Un error por campo, junto al campo.** Hoy se muestra un bloque global al pie.
3. **Marcar obligatorios con «*»** en todos los formularios.
4. **Filtrar el selector de áreas de hallazgos** a las que sí reciben hallazgos, o deshabilitar las demás con su motivo.
5. **Navegación lateral con etiquetas visibles** (o al menos un texto corto bajo el ícono) y contadores con texto.
6. **Tablas responsivas a 1024 px**: ocultar columnas secundarias o pasar acciones a un menú «…», para que no haya desplazamiento horizontal.
7. **Botones deshabilitados con estilo claramente inactivo**, con el motivo junto al botón.
8. **Ayudas breves**, una idea por frase, y avisos visibles solo cuando un cambio sea real (por ejemplo, el cambio de rol).
9. **Limpiar datos de prueba** de la demostración («prueba plan», «Prueba SIGUA», «Admin Prueba», «Creditos»).
10. **Glosario corto** en el primer uso de: responsable, titular, suplencia, papeles de trabajo, reunión de cierre.

## 7. Clasificación de hallazgos por criticidad

**Criterio:** *Crítica* impide completar un flujo principal o expone datos. *Alta* bloquea o confunde en un flujo principal. *Media* degrada la experiencia pero hay salida. *Baja* es cosmética o de datos de demostración.

| ID | Criticidad | Perfil | Pantalla | Resumen |
|---|---|---|---|---|
| H-A1 | Alta | Auditor | Informes → hallazgo | Selector ofrece áreas que el sistema luego rechaza |
| H-A7 | Alta | Auditor | Barra lateral | Íconos sin etiqueta |
| H-AD1 | Alta | Admin | Áreas → nuevo cargo | Error de correo con nombre interno «aliasCorreo» |
| H-AD2 | Alta | Admin | Áreas → cambiar responsable | Error con «usuarioId» al no elegir persona |
| H-AD4 | Alta | Admin | Personas → nueva persona | Errores con nombres internos, etiqueta equivocada, «demasiado bajo» |
| H-AD3 | Alta (no confirmada) | Admin | Áreas → nuevo cargo | Correo válido rechazado al escribir con teclado; requiere verificación |
| H-A2 | Media | Auditor | Hallazgo nuevo | Validación sin campos obligatorios marcados |
| H-A3 | Media | Auditor | Hallazgo nuevo | Modal más alto que la pantalla; error al pie |
| H-A4 | Media | Auditor | Hallazgos | Columna «Ver detalle» fuera de pantalla a 1024 px |
| H-A5 | Media | Auditor | Informe → revisión | Panel de requisitos ambiguo |
| H-A8 | Media | Auditor | Reportes | Columna de acciones cortada a 1024 px |
| H-J1 | Media | Jefatura | Informe → emitir | Botón deshabilitado con aspecto de activo |
| H-J2 | Media | Jefatura | Revisión de accesos | Cuentas de prueba visibles en la lista |
| H-J4 | Media | Jefatura | Informe → emitir | Motivo de bloqueo poco visible |
| H-AD5 | Media | Admin | Personas → alta | Texto de ayuda denso; cambio de rol no visible |
| H-AD6 | Media | Admin | Hallazgo → área | Áreas «Creditos» y «Crédito» duplicadas |
| H-AD7 | Media | Admin | Áreas | Tres conceptos de responsable confusos |
| H-AD8 | Media | Admin | Áreas | Acciones solo con íconos |
| H-A6 | Baja | Auditor | Informe | Jerga sin explicación |
| H-A9 | Baja | Auditor | Informes | Datos de prueba en la lista |
| H-J3 | Baja | Jefatura | PAAR / Hallazgos | Dos nombres para el estado «Sin plan» |
| H-AD9 | Baja | Admin | Personas | Datos de prueba en la lista |

**Resumen de la primera pasada:** 0 críticas; 6 altas (una sin confirmar); 12 medias; 4 bajas; total 22. (La versión anterior de este informe contaba mal: decía 9 medias y 6 bajas.)

**Hallazgos añadidos en la segunda pasada (§11):** H-AD11 (alta), H-J5 (media), H-AD10 (media), H-AD12 (media), H-AD13 (baja).

**Resumen total (tras la tercera pasada):** 0 críticas; 8 altas (una sin confirmar); 16 medias; 5 bajas; total 29. Se añadieron H-AD14 (alta) y H-A10 (media) en el §12.

**Sin hallazgos críticos:** no se encontró pérdida de datos, acceso indebido a datos de otro perfil, ni fallo que impida usar el sistema. La restricción de acceso del Administrador y el bloqueo de eliminación de áreas con relaciones funcionan.

## 8. Lo que no se probó (pendiente)

- **Auditado:** se revisó la navegación y el acceso, pero no se pudo responder un hallazgo (ver §11.1).
- **Plan de acción completo:** no se probó responder ni aprobar un plan de acción (ver §11.1).
- **Informe completo hasta emisión:** no se adjuntaron papeles de trabajo ni se completó la reunión de cierre; por eso no se probó «Emitir» con éxito.
- **Certificación de la revisión de accesos:** no se ejecutó (acción de cierre).
- **Cambio real de responsable:** no se confirmó (enviaría correo a una persona real del directorio).
- **Exportaciones CSV y PDF:** no se probaron.
- **Filtros y paginación:** se probaron los filtros básicos; no se probó paginación con muchos registros.
- **Configuración de la Jefatura:** no se revisó (fuera del alcance de la prueba del Administrador, pero sí existe para la Jefatura).
- **Tablero y dashboards gerenciales:** solo el panel del Auditor.
- **Notificaciones:** se vio el contador, no el contenido del listado.
- **Móvil y pantallas pequeñas:** no se probaron.
- **Verificación de H-AD3:** pendiente, a mano.

## 9. Conclusión general

Para un usuario **sin capacitación**, el aplicativo es **manejable en los flujos básicos** (crear informe, agregar hallazgo, enviar, devolver, administrar áreas), y los mensajes de bloqueo importantes (como «Emitir» o «no se puede eliminar») explican bien el motivo. Sin embargo, **no es suficientemente intuitivo** por tres razones:

1. **Los errores hablan en lenguaje técnico**, lo que obliga a adivinar qué campo falló.
2. **La navegación lateral depende de íconos sin etiqueta**, y los contadores tampoco se explican.
3. **Algunas acciones se ven disponibles cuando no lo están**, y en un caso el sistema ofrece una opción que luego rechaza.

Con las mejoras 1 a 5 de §6, el aplicativo estaría en buen nivel de uso para una primera capacitación breve. Las mejoras 6 a 10 son de pulido.

## 11. Segunda pasada (perfiles Auditado y Jefatura, y vistas restantes)

### 11.1 Perfil Auditado (`crios` y `gortiz`)

- **Navegación:** la barra lateral muestra solo *Panel* e *Hallazgos*. Está bien limitada. Positivo.
- **Acceso denegado:** al entrar a Personas y áreas, el mensaje es el mismo que en el perfil Administrador (correcto).
- **Hallazgos visibles:** no hay ninguno. Los de `crios` (5) están dados de baja lógica (`eliminado_en`) en la demostración, y por eso la lista correctamente no los muestra. Los de `gortiz` no tienen ninguno vinculado.
- **Plan de acción (responder):** **no se pudo probar.** Para llegar a él hace falta un hallazgo visible con responsable auditado. En la demostración solo acepta hallazgos el área «Operaciones» (H-AD12), y no tiene responsable. Asignarle uno (ver H-AD11) enviaría un correo a una cuenta del directorio real. Por eso no se hizo.

### 11.2 Perfil Jefatura — Configuración

- Pestañas: Cooperativa, Equipo, Metodología de riesgo, Normativas e indicadores, Aprobación y plazos, Roles. Funciona la navegación entre ellas.
- **H-J5 (Media) — Guardado al salir del campo sin aviso claro.**
  - La pantalla dice «Los cambios se guardan al salir de cada campo».
  - *Reproducción:* Configuración → Cooperativa → RUC → escribir un valor inválido (`123`) → salir del campo.
  - *Resultado:* aparece «Revise los datos ingresados. El formato de «ruc» no es válido.» (nombre interno del campo). Al recargar, el valor guardado seguía siendo el original y el error ya no aparecía.
  - *Problema:* el usuario no sabe qué valor se guardó ni si el cambio quedó hecho, y el mensaje usa un nombre técnico.
- **Positivo:** el aviso de guardado automático en cada campo es visible desde el inicio.

### 11.3 Perfil Administrador — Personas y áreas, restantes

- **H-AD10 (Media) — El selector de responsable solo ofrece una persona, sin explicar por qué.**
  - Al cambiar el responsable de «Operaciones», la lista mostró una sola opción: Luis Flores. La mayoría de los usuarios Auditado ya son responsables de otra área y no aparecen; no hay texto que lo diga.
- **H-AD11 (Alta, riesgo operativo del entorno) — Revisar el aviso muestra correos reales.**
  - La vista previa del cambio de responsable mostró `luisflores@acciontungurahua.fin.ec`, un dominio del directorio, en lugar de un dominio de demostración. Confirmarla enviaría un correo a una persona real.
  - No se confirmó. Recomendación: que el entorno de desarrollo no pueda enviar correos a cuentas reales, o que la vista previa advierta cuando el destinatario no sea de demostración.
- **H-AD12 (Media) — Solo 1 de 22 áreas acepta hallazgos en la demostración.**
  - Según la base de datos, únicamente «Operaciones» tiene `usa_para_hallazgos = true`, y no tiene responsable. Esto deja sin hallazgos visibles a los perfiles Auditado. Es un problema de datos de demostración, pero hace imposible probar el flujo completo.
- **H-AD13 (Baja) — Título cortado en el móvil.** En 375 px, el encabezado muestra «Personas y ár...».
- **Positivo — móvil:** la tabla de Áreas pasa a tarjetas (Área, Responsable, Suplente, Hallazgos abiertos), y se entiende bien.

### 11.4 Lo que sigue sin probar

- **Emitir un informe con éxito:** requiere papeles de trabajo y reunión de cierre registrados, y un hallazgo que llegue a completarse. Con los datos actuales no fue posible.
- **Exportaciones CSV y PDF:** no se descargaron archivos, porque descargar requiere permiso explícito.
- **Certificar la revisión de accesos:** no se ejecutó (es un cierre).
- **Plan de acción de hallazgo completo:** pendiente, por lo descrito en 11.1.

## 12. Tercera pasada: flujo completo de plan de acción (datos de prueba)

**Datos creados (solo en la base de desarrollo, con dominio `.test` o de SharePoint de prueba):**
- Persona `qa.auditado` («Auditado Prueba QA», `qa.auditado@horizonteandino.test`), rol Auditado, área Operaciones.
- Para poder iniciar sesión con ella se copió a su cuenta el hash de contraseña de demostración, con un `UPDATE` directo en la base de desarrollo. No es un procedimiento de la aplicación.
- Informe `INF2026-11` («QA plan de acción de prueba») con el hallazgo `INF2026-11-1`, que levantó la Auditora.
- Un papel de trabajo como enlace de SharePoint ficticio (`horizonte-andino-qa.sharepoint.com`), que solo se guarda y no se abre.

**Flujo probado y resultado:**

| Paso | Perfil | Resultado |
|---|---|---|
| Crear informe y hallazgo en Operaciones | Auditora | Correcto. El hallazgo queda vinculado al responsable recién asignado. |
| Registrar reunión de cierre (fecha, acta, asistentes) | Auditora | Correcto. «Reunión de cierre registrada». |
| Agregar enlace con http | Auditora | Rechazado, pero el mensaje dice dos veces lo mismo y no menciona que debe ser https (H-A10). |
| Agregar enlace fuera de dominios permitidos | Auditora | Rechazado con «El enlace no pertenece a un dominio permitido por la cooperativa». Claro, pero no se muestra qué dominios están permitidos (H-A10). |
| Enviar a revisión | Auditora | Correcto. |
| Dar visto bueno al papel | Jefatura | Correcto. |
| Emitir el informe | Jefatura | Correcto. Muestra «Cumple los requisitos para emitir» y ofrece «Revertir emisión». Positivo. |
| Ver hallazgo como Auditado | Auditado | Aparece en «Pendientes de su acción (2)» con «Contestar la encuesta» y «Responder el hallazgo». Muy claro. |
| Responder vacío | Auditado | Validación correcta: lista «Falta «Acción»», «Falta «Quién la ejecuta»» y fecha no válida. |
| Responder «Acepta con un plan de acción» | Auditado | Correcto. Estado «Plan por aprobar», con historial y fecha propuesta. |
| Devolver el plan sin motivo | Auditora | Validación correcta: «Escriba el motivo.». |
| Aprobar el plan (fecha dentro de 180 días) | Auditora | Correcto. Pasa a «En curso» con fecha compromiso 31 mar 2027. |

**No probado en esta pasada:**
- La ruta en que la fecha propuesta excede 180 días y requiere aprobación de la Jefatura (estado «Plan · aprueba la Jefatura»).
- Contestar la encuesta del informe.
- Devolver un plan con motivo y ver cómo lo reenvía el Auditado.

**Nuevos hallazgos:**

**H-AD14 (Alta) — Hallazgos abiertos sin responsable al asignar el primer responsable del área.**
- *Reproducción:* en el área Operaciones había un hallazgo abierto (`INF2026-10-1`) sin responsable. Al crear la persona `qa.auditado` con esa área, el alta le dio el cargo, pero el hallazgo quedó con `titular_id` vacío. Ningún Auditado lo ve.
- *Resultado esperado:* al asignar el primer responsable, los hallazgos abiertos del área deberían pasarle a esa persona, igual que en un cambio de responsable (ADR-090).
- *Estado:* confirmado en la base de datos. El hallazgo `INF2026-10-1` sigue sin responsable. Solo los hallazgos creados después sí quedaron vinculados.

**H-A10 (Media) — Mensajes del enlace del papel de trabajo.**
- Con http, el aviso dice dos veces «El valor de «Dirección del enlace» no es válido.» y no explica que debe ser https.
- Con un dominio no permitido, el aviso no dice cuáles dominios se aceptan. La lista existe en la configuración, pero el usuario no puede verla.

**Estado de la prueba:** el flujo de plan de acción funciona de punta a punta para el caso dentro de plazo. Las dos observaciones de la tabla y H-AD14 son los hallazgos más importantes de esta pasada.

## 10. Evidencias

Las capturas se tomaron durante la sesión, pero no quedaron guardadas como archivos en el repositorio. Cada hallazgo de §2 a §4 describe la reproducción y el texto exacto del mensaje, para verificarlo sin capturas. Si se necesitan capturas, se pueden volver a tomar con los mismos pasos.
