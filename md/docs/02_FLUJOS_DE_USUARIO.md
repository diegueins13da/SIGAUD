# 02 · Flujos de usuario, roles y permisos

Los nombres de los roles son **configurables** (RF-96). En el código se usan las claves fijas: `usuario`, `auditor`, `jefatura_auditoria`, `auditado`, `gerencia`, `organo_aprobador` y `administrador`. Los roles adicionales heredan los permisos de una clave base.

## 1. Roles

| Clave | Nombre por defecto | Alcance de datos |
|---|---|---|
| `auditor` | Auditor | Rol general de todos los integrantes del equipo que están bajo la Jefatura (Auditor 1, Auditor 2, Auditor informático…). Ve todo el contenido de auditoría (informes y hallazgos INF e INT) y el PAAR completo. Crea y edita solo lo que le pertenece: los informes que creó y los hallazgos que levantó (**dueño**) |
| `jefatura_auditoria` | Auditoría Interna (Jefatura) | Todo el contenido de auditoría (informes INF e INT y PAAR) y la configuración de auditoría. No administra personas ni áreas (ADR-101): no ve Personas y áreas ni asigna responsables o suplentes, que hace el Administrador. También puede ser dueña de sus propios informes y hallazgos |
| `usuario` | Usuario | Sin permisos de auditoría y **sin ingreso al sistema**: no puede iniciar sesión (el ingreso responde como credencial incorrecta). Es el rol de toda persona que no responde por un área; sirve para que aparezca en el listado de personas. Pasa a Auditado al ser responsable de un área o suplente (ADR-099). |
| `auditado` | Auditado | Solo los hallazgos de los cargos de los que es titular o suplente vigente, y solo de informes **emitidos** |
| `gerencia` | Gerencia General | Todo lo emitido, en modo consulta, más sus aprobaciones |
| `organo_aprobador` | Consejo de Vigilancia | Todo lo emitido y el PAAR, en modo consulta, más sus registros de acta |
| `administrador` | Administrador | Usuarios, áreas (crear, editar, eliminar), correo, almacenamiento, autenticación, alertas y bitácora del sistema. Asigna responsables y suplentes de áreas (ADR-096) y administra las personas. **Sin acceso** a informes, hallazgos ni PAAR |

Cada usuario tiene **un solo rol** (segregación de funciones).

### Alcance por fila (T-207)

Además del permiso, cada consulta filtra **qué filas** ve la persona. Lo aplican los repositorios, que reciben el `Actor` (`AlcanceDatosServicio`); una fila fuera del alcance responde `404`, igual que una que no existe.

| Rol | Hallazgos | Informes | PAAR |
|---|---|---|---|
| `auditor`, `jefatura_auditoria` | Todos | Todos | Todos |
| `gerencia`, `organo_aprobador` | Los de informes **emitidos** | Los emitidos | Solo los **aprobados y enviados**: un borrador es trabajo interno de Auditoría (Q-11) |
| `auditado` | Los de los cargos de los que es titular o suplente **vigente**, y solo de informes emitidos | Los emitidos que tienen hallazgos de sus cargos | Ninguno |
| `administrador` | Ninguno (SoD-2) | Ninguno | Ninguno |

- Una fila eliminada lógicamente (`eliminado_en`) no la ve nadie, ni la Jefatura.
- La titularidad y la suplencia se evalúan con la fecha de hoy en la zona horaria de la cooperativa: al terminar una suplencia o cambiar el titular, la persona pierde el acceso de inmediato.
- Un auditor ve todo el contenido de auditoría, pero solo **modifica** lo que le pertenece (Q-09, Q-10); eso lo aplica el caso de uso con `dominio/propiedad.ts`.

## 2. Matriz de permisos

✓ = permitido · (n) = con condición, ver la nota n · — = no permitido. Los permisos `tablero.ver`, `informe.ver` y `hallazgo.ver` son de consulta; el alcance por fila (por ejemplo, el auditado solo ve sus cargos y los informes emitidos) lo aplica el servicio. La fuente de verdad en el código es `packages/shared/src/permisos.ts`.

| Permiso | auditor | jefatura_auditoria | auditee | management | board | admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `tablero.ver` | ✓ | ✓ | — | ✓ | ✓ | — |
| `tablero.ver_mi_area` (panel de su área) | — | — | ✓ (alcance) | — | — | — |
| `informe.ver` | ✓ | ✓ | — | ✓ | ✓ | — |
| `hallazgo.ver` | ✓ | ✓ | ✓ (alcance) | ✓ | ✓ | — |
| `plan.ver` | ✓ | ✓ | — | ✓ | ✓ | — |
| `plan.crear` (Nuevo plan) | ✓ | ✓ | — | — | — | — |
| `plan.editar_borrador` (actividades, cronograma, importar) | ✓ | ✓ | — | — | — | — |
| `plan.editar_matriz` (calificar unidades, supuestos) | — | ✓ | — | — | — | — |
| `plan.eliminar_borrador` | ✓ | ✓ | — | — | — | — |
| `plan.aprobar` (registrar acta) / `plan.anular_aprobacion` | — | ✓ | — | — | — | — |
| `plan.registrar_envio` (envío al ente de control) | — | ✓ | — | — | — | — |
| `plan.solicitar_cambio` (plan aprobado) | ✓ | ✓ (1) | — | — | — | — |
| `plan.resolver_cambio` | — | ✓ | — | — | — | — |
| `actividad.iniciar` / `actividad.cerrar` | ✓ (2) | ✓ (2) | — | — | — | — |
| `actividad.aprobar_programa` | — | ✓ | — | — | — | — |
| `informe.crear` / `informe.editar_borrador` / `informe.eliminar_borrador` | ✓ (6) | ✓ (6) | — | — | — | — |
| `informe.enviar_revision` / `informe.retirar` | ✓ (6) | — | — | — | — | — |
| `informe.emitir` / `informe.devolver` / `informe.revertir_emision` | — | ✓ (3) | — | — | — | — |
| `informe.registrar_reunion_cierre` | ✓ (6) | ✓ (6) | — | — | — | — |
| `informe.dar_acuse` (acuse) | — | — | — | ✓ | ✓ | — |
| `papel_trabajo.subir` / `papel_trabajo.quitar` (sin visto bueno) | ✓ (6) | ✓ | — | — | — | — |
| `papel_trabajo.revisar` (visto bueno) | — | ✓ | — | — | — | — |
| `hallazgo.crear` / `hallazgo.editar` / `hallazgo.eliminar` | ✓ (6) | ✓ (6) | — | — | — | — |
| `hallazgo.responder` (plan, discrepancia o riesgo) | — | — | ✓ | — | — | — |
| `plan_accion.aprobar` (1.er nivel) | ✓ (4) | ✓ (4) | — | — | — | — |
| `plan_accion.aprobar_fuera_de_plazo` (2.º nivel) | — | ✓ | — | — | — | — |
| `riesgo_asumido.aprobar` | — | — | — | ✓ | — | — |
| `riesgo_asumido.tomar_conocimiento` (acta) | — | — | — | — | ✓ | — |
| `avance.actualizar` / `evidencia.subir` / `evidencia.enviar` | — | — | ✓ | — | — | — |
| `evidencia.validar` (1.er nivel) | ✓ (4) | ✓ (4) | — | — | — | — |
| `evidencia.aprobar_cierre` (2.º nivel, riesgo alto) | — | ✓ | — | — | — | — |
| `reprogramacion.solicitar` | — | — | ✓ | — | — | — |
| `reprogramacion.aprobar` | ✓ (5) | ✓ (5) | — | ✓ (5) | — | — |
| `verificacion.registrar` | ✓ (4) | ✓ (4) | — | — | — | — |
| `hallazgo.reabrir` | ✓ (4) | ✓ (4) | — | — | — | — |
| `trimestral.enviar` | — | ✓ | — | — | — | — |
| `trimestral.tomar_conocimiento` | — | — | — | — | ✓ | — |
| `encuesta.responder` | — | — | ✓ | — | — | — |
| `revision_acceso.certificar` | — | ✓ | — | — | — | — |
| `configuracion_auditoria.administrar` (Configuración de auditoría) | — | ✓ | — | — | — | — |
| `sistema.administrar` (usuarios, cargos, SMTP, NAS, autenticación, alertas) | — | — | — | — | — | ✓ |
| `bitacora_sistema.ver` | — | ✓ | — | — | — | ✓ |

**Notas**

1. Si la Jefatura registra un cambio, queda aprobado por ella en el mismo acto (RF-18).
2. Solo en actividades donde la persona tiene horas asignadas, o la Jefatura en cualquier actividad.
3. Solo si se cumplen los requisitos de emisión (RF-34). La reversión solo procede si ningún responsable actuó (RF-36).
4. Solo el **dueño** del hallazgo, es decir, quien lo levantó (un `auditor` o la Jefatura). Si el dueño es la Jefatura, ver SoD-5.
5. Según el nivel: 1.ª reprogramación, el auditor dueño; 2.ª, la Jefatura; 3.ª o más, la Gerencia.
6. Solo el **dueño**: quien creó el informe o levantó el hallazgo. El **origen** (INF o INT) no restringe quién puede crear: es el tipo de auditoría del informe (Informática o Interna) y se elige al crearlo (Q-09).

## 3. Reglas de segregación de funciones (se validan en el backend)

| Código | Regla |
|---|---|
| SoD-1 | Un usuario tiene un único rol. No se permite crear un usuario con el mismo nombre de una persona que ya tiene otro rol. Excepción (ADR-085): una sola persona puede ser Jefatura de Auditoría y auditora a la vez; sus permisos se suman, pero sigue aplicando SoD-5. |
| SoD-2 | El Administrador no accede a informes, hallazgos, PAAR ni evidencias. |
| SoD-3 | El plan de acción lo aprueba el auditor que levantó el hallazgo. Si excede el plazo máximo, además lo aprueba la Jefatura. |
| SoD-4 | El cierre de un hallazgo de riesgo alto requiere dos personas distintas: el auditor dueño y la Jefatura. |
| SoD-5 | Nadie aprueba su propio trabajo. Si la Jefatura es dueña de un informe o de un hallazgo, no hay un revisor superior en el equipo: ella lo emite o lo cierra, y el órgano aprobador toma conocimiento (aviso en el trimestral). |
| SoD-6 | La revisión de accesos la certifica la Jefatura, no el Administrador. |
| SoD-7 | El riesgo asumido lo aprueba la Gerencia y lo conoce el órgano aprobador. Ningún auditor puede aprobarlo. |
| SoD-8 | Quien solicita un cambio al PAAR no lo aprueba, salvo la Jefatura sobre sus propios cambios. En ese caso el registro dice "registrado y aprobado por la Jefatura". |

## 4. Máquinas de estado

### 4.1 PAAR

```
Borrador ──(aprobar con acta)──▶ Aprobado ──(registrar envío)──▶ Enviado al ente de control
   ▲                                │
   └──────(anular aprobación)───────┘   (registra motivo en el historial)
```

- **Borrador:** todo editable y eliminable.
- **Aprobado** y **Enviado:** bloqueado; los cambios van por solicitud (F-03).

### 4.2 Actividad del PAAR

```
Planificado ──(iniciar)──▶ [Inicio por aprobar] ──(aprobar programa)──▶ En ejecución ──(cerrar)──▶ Ejecutado
     │                          │ (devolver programa → Planificado)          │ (revertir inicio)       │ (reabrir)
     ├──(reprogramar, aprobado)──▶ Reprogramado ...                          ▼                         ▼
     └──(cancelar, aprobado)──▶ Cancelado
```

El estado "Inicio por aprobar" solo existe si el trabajo lo inicia el Auditor.

### 4.3 Informe

```
Informe de un Auditor:
Borrador ──(enviar a revisión)──▶ En revisión ──(emitir*)──▶ Emitido
   ▲  ◀──(retirar envío)──────────────────┤                          │
   └──────────(devolver con observación)──┘   (revertir emisión, si nadie actuó)
Informe de la Jefatura (INF o INT): Borrador ──(emitir*)──▶ Emitido
* Emitir requiere todos los papeles con visto bueno y la reunión de cierre registrada.
El flujo depende de **quién es el dueño**, no del origen (INF o INT).
"Devuelto" es un estado propio: el informe vuelve al auditor con la observación visible y, al corregirlo, se envía de nuevo (Q-07).
Revertir la emisión devuelve el informe a Borrador y deshace la distribución y las encuestas.
```

### 4.4 Hallazgo

| Estado interno | Etiqueta visible | Se llega por |
|---|---|---|
| `esperando_respuesta` | Sin plan / Responder | Informe emitido |
| `plan_por_aprobar_auditor` | Plan por aprobar | El auditado envía su plan |
| `plan_por_aprobar_jefatura` | Plan · aprueba la Jefatura | El auditor aprueba un plan fuera del plazo máximo |
| `plan_devuelto` | Plan devuelto | Devolución con observación |
| `discrepancia` | Discrepa | El auditado discrepa |
| `riesgo_por_aprobar_gerencia` | Riesgo por aprobar | El auditado propone asumir el riesgo |
| `en_curso` | En plazo / Por vencer / Vencido (calculado) | Plan aprobado con fecha compromiso |
| `evidencia_por_validar_auditor` | Por validar | El auditado envía las evidencias |
| `evidencia_por_aprobar_jefatura` | Aprobación de la Jefatura | El auditor valida un hallazgo de riesgo alto |
| `completado` | Completado | Cierre aprobado |
| `riesgo_asumido` | Riesgo asumido | La Gerencia aprueba |
| `desestimado` | Desestimado | El auditor acepta el descargo |

Transiciones adicionales:

- `completado` → `en_curso`: reabrir.
- `riesgo_por_aprobar_gerencia` → `plan_devuelto`: la Gerencia rechaza.
- `discrepancia` → `plan_devuelto`: el auditor mantiene el hallazgo.
- `evidencia_por_*` → `en_curso`: devolución de evidencias o retiro del envío.

Una reprogramación pendiente es un subestado. Se guarda en `reprogramaciones` y no cambia el estado principal.

## 5. Flujos principales

### F-01 · Crear y aprobar el PAAR

1. El Auditor o la Jefatura pulsa **"Nuevo plan"** y elige el año y el origen (en blanco, Excel o copia). Se crea en **Borrador**.
2. **Matriz de riesgos:** la Jefatura califica impacto y probabilidad, y el sistema calcula el nivel con la metodología configurada. Con ella queda definido qué unidades son de programación obligatoria (los niveles más altos, RF-24).
3. **Actividades:** se cargan manualmente, desde Excel o CSV (con vista previa) o desde el catálogo normativo. Además de los trabajos basados en riesgo se registran los normativos, los continuos y las **solicitudes de la dirección** (con quién las pidió).
4. **Cronograma:** se ajusta con clic en los meses. El panel de prioridad muestra las unidades de mayor a menor riesgo, cuándo empieza cada una y avisa si algo de menor riesgo está antes que algo de mayor riesgo (RF-26).
5. **Recursos:** se revisa la carga por persona frente a la capacidad.
6. El Auditor pulsa "Avisar que está listo" y la Jefatura recibe la notificación.
7. La Jefatura revisa y pulsa **"Aprobar plan anual"**, ingresando el número de acta del órgano aprobador. Validaciones: el plan debe tener al menos una actividad (`PLAN_VACIO`) y toda unidad de los niveles obligatorios debe tener una actividad o una justificación escrita (`COBERTURA_RIESGO_INCOMPLETA`, con la lista de las que faltan, RF-25).
8. La Jefatura registra el envío al ente de control antes de la fecha límite configurada.

Todo queda en el historial del PAAR (`historial_cambios_plan`).

### F-02 · Ejecutar una actividad

1. El responsable pulsa **Iniciar** e ingresa:
   - el programa de auditoría;
   - el área a la que se notifica;
   - la declaración de independencia (obligatoria; con "posible conflicto" no se puede iniciar).
2. Si lo inicia el Auditor, la Jefatura aprueba o devuelve el programa. Al aprobarse, se envía el memorando de inicio al área.
3. Al terminar, el responsable pulsa **Cerrar trabajo** con las horas reales y el informe vinculado. Se actualizan los indicadores.

### F-03 · Cambiar un plan aprobado

1. El Auditor solicita un cambio (agregar, modificar, reprogramar o cancelar) con motivo obligatorio.
2. La actividad muestra "Pendiente de aprobación" o "cambio por aprobar" y la solicitud llega a la bandeja de la Jefatura.
3. La Jefatura aprueba (se aplica el cambio) o rechaza (con motivo).
4. El historial registra el antes y el después, y el motivo con "solicitado por …".
5. Si el cambio lo hace la Jefatura, se aplica de inmediato con su motivo.

### F-04 · Informe: de borrador a emisión

1. El auditor registra el informe y se crea la carpeta en el NAS.
2. Carga los papeles de trabajo y los hallazgos.
3. Envía el informe a revisión (si lo preparó un Auditor; los informes de la Jefatura pasan directo a emisión).
4. La Jefatura da el visto bueno a cada papel de trabajo.
5. El auditor dueño registra la **reunión de cierre**: fecha, acta, asistentes y si hubo respuesta escrita.
6. La Jefatura emite el informe. Si falta algo, el sistema lo lista y no permite emitir.
7. Al emitirse:
   - se notifica a cada responsable para que presente su plan;
   - se distribuye a la Gerencia y al órgano aprobador, que deben confirmar la recepción;
   - se envía la encuesta al área auditada.

### F-05 · Respuesta de la administración

1. El titular abre el hallazgo y pulsa **"Responder al hallazgo"**.
2. Elige una opción:
   - **Acepta:** registra la acción, quién la ejecuta y la fecha propuesta. El sistema muestra el plazo máximo según el riesgo.
   - **Discrepa:** registra su argumento, que se incluye en el informe.
   - **Asume el riesgo:** registra su justificación.
3. Según la opción, el hallazgo pasa a `plan_por_aprobar_auditor`, `discrepancia` o `riesgo_por_aprobar_gerencia`.
4. El auditor dueño aprueba el plan, o lo devuelve con observación. Si la fecha excede el plazo máximo, después aprueba la Jefatura. Con el plan aprobado, la fecha propuesta se convierte en la fecha compromiso.
5. Ante una discrepancia, el auditor:
   - **mantiene** el hallazgo: pasa a `plan_devuelto`;
   - **acepta el descargo**: pasa a `desestimado` y se informa en el trimestral.
6. Ante un riesgo asumido:
   - la Gerencia **aprueba** (`riesgo_asumido`) o rechaza (`plan_devuelto`, con motivo);
   - después, el órgano aprobador registra el acta de conocimiento.

### F-06 · Avance, evidencias y cierre

1. El titular registra el % de avance y sube las evidencias: archivos al NAS (con SHA-256 y versiones) o enlaces de SharePoint.
2. Envía las evidencias a revisión. Puede retirar el envío mientras no se revise.
3. El auditor dueño las **valida** o las **devuelve** con observación.
4. Si es un hallazgo de riesgo alto, la Jefatura **aprueba el cierre**. Si el dueño del hallazgo es la propia Jefatura, ella lo valida y lo cierra, y el órgano aprobador lo conoce en el trimestral (SoD-5).
5. El hallazgo pasa a `completado` y se programa la **verificación posterior** a los N días si es de riesgo alto.

### F-07 · Reprogramación

1. El titular solicita una nueva fecha con justificación. El sistema muestra quién aprobará según el número de reprogramaciones previas.
2. El aprobador del nivel correspondiente aprueba o rechaza. Desde la 3.ª reprogramación, el trimestral la informa al órgano aprobador.
3. La fecha original se conserva siempre.

### F-08 · Verificación posterior y reincidencia

Cuando vence la fecha de verificación, el auditor dueño registra una de dos opciones:

- **"Sigue implementado"**;
- **"Reincidente"**, con lo encontrado. Se crea un nuevo hallazgo de riesgo alto con el código `<original>-R`, vinculado al original, y se notifica al responsable.

### F-09 · Cambio de titular de un cargo

1. El Administrador o la Jefatura abre **Responsable** en la fila del área o de la persona (ADR-096): es la misma ventana en ambos casos. Elige a la nueva persona de la lista de cuentas (sus datos no se vuelven a escribir) y la fecha desde la que asume, y revisa el aviso.
2. Al confirmar, en una sola transacción:
   - los hallazgos **abiertos** pasan a la nueva persona (cada uno registra el cambio);
   - los hallazgos **cerrados** se quedan con el responsable que los tenía, para la trazabilidad;
   - se envía el aviso por correo con la lista de hallazgos que se le asignan; el aviso es solo informativo;
   - el auditor recibe copia.
3. La nueva persona **no acepta ni confirma nada** (ADR-090). No hay recordatorios de aceptación ni escalamiento por falta de confirmación.
4. En la misma ventana, se designan o quitan **suplentes** con fecha de inicio y fin (F-10). Al vencer el periodo, el responsable principal sigue siendo el mismo: el suplente nunca lo reemplaza.

**Regla de áreas, responsables y roles (ADR-099).** Se audita el área, no a la persona. Por eso:
- Toda persona pertenece a un **área de pertenencia** (obligatoria al crearla y al activarla; no define permisos). En una cuenta del directorio, es su departamento.
- El **responsable** de un área (titular vigente) o su **suplente** (vigente o próximo) puede ser cualquier cuenta activa con correo, de cualquier rol.
- El rol **Auditado** no se elige: lo tiene quien responde por un área. Quien deja de responder por ella (por reemplazo, retiro, fin de suplencia o baja del área) vuelve a **Usuario**. Una persona con otro rol (Auditor, Jefatura, Gerencia, Consejo, Administrador) conserva ese rol.
- Al cambiar el rol por esta regla se cierran sus sesiones y se registra `usuario.rol_cambiado` en la bitácora.
- Quien responde por un área no cambia de rol a mano: primero se cambia el responsable en Áreas (`ROL_AUDITADO_DERIVADO`).
- Un área sin titular vigente no recibe hallazgos nuevos ni reasignados (`AREA_SIN_RESPONSABLE`). Los que ya tiene no cambian.
- Una persona sin área de pertenencia no se activa (`SIN_AREA_DE_PERTENENCIA`).

**Baja de una persona con responsabilidades (ADR-097).** Una persona con áreas a su cargo o con suplencias vigentes o próximas no se desactiva ni se elimina: el icono de desactivar aparece deshabilitado y la API responde `TIENE_RESPONSABILIDADES`. Antes, en Áreas, se cambia el responsable de cada área (paso 2 de este flujo, con su aviso) y se termina cada suplencia. Solo después se desactiva la cuenta, que cierra sus sesiones. Un Auditado siempre tiene un área (ADR-091), así que no se desactiva mientras no se le cambie el área.

### F-10 · Suplencia

El Administrador o la Jefatura asigna un suplente con su periodo, en la ventana **Responsable** (ADR-096). Durante ese periodo, las alertas del cargo van al suplente con copia al titular. La suplencia termina sola al vencer el periodo, o antes si se quita manualmente.

### F-11 · Informe trimestral al órgano aprobador

1. El primer día hábil después del cierre del trimestre, el sistema genera el borrador del informe, con:
   - el estado del PAAR, los cambios al plan e indicadores;
   - los hallazgos vencidos;
   - las reprogramaciones de 3.er nivel;
   - los riesgos asumidos y los descargos aceptados.
2. La Jefatura lo revisa y lo envía.
3. El órgano aprobador registra el acta en que lo conoció.

### F-12 · Revisión trimestral de accesos

La Jefatura revisa la lista de usuarios y roles, y marca cada uno como "Mantener" o "Revocar". Al certificar, los revocados se desactivan y queda el registro: fecha, responsable, cuántos se mantuvieron y cuántos se revocaron.

### F-13 · Configuración de auditoría

La Jefatura edita las siete secciones:

- cooperativa;
- equipo;
- metodología;
- actividades normativas;
- indicadores;
- aprobación y plazos;
- roles.

Cada cambio se guarda al salir del campo y deja registro con el valor anterior y el nuevo. Validaciones:

- los umbrales de los niveles de riesgo van en orden ascendente, sin repetirse y sin superar el máximo n², y el primero empieza en 1;
- no se puede quitar a un integrante con horas asignadas;
- debe haber al menos dos niveles de riesgo.

### F-15 · Sincronización con el directorio activo (ADR-082)

Cuando el directorio activo está habilitado, SIGAUD trae a sus personas cada cierto tiempo (configurable, 5 minutos a una semana) y también a pedido, con el botón «Sincronizar desde AD» de Personas (Administrador).

1. Una persona nueva del directorio entra como cuenta `ldap` activa, con rol Usuario y con su área de pertenencia (el departamento del directorio). Si después se le asigna un área que responde, queda como Auditado (ADR-099). Se completan su correo, nombre y atributos (cargo, departamento, teléfono, oficina).
2. Una cuenta `ldap` que el directorio deshabilita, o que ya no aparece en la búsqueda, queda inactiva en SIGAUD y se cierran sus sesiones. Una cuenta que el directorio tiene activa queda activa; su rol Auditado sigue a sus responsabilidades de área (ADR-099).
3. Si la persona inactivada tenía hallazgos abiertos en su área o actividades normativas a su cargo, la Jefatura y quien levantó cada hallazgo reciben un aviso para cambiar el responsable. **No se reasigna nada automáticamente.**
4. Una cuenta local con el mismo nombre de usuario no se toca: aparece como conflicto para resolverla a mano.
5. Las cuentas `ldap` no se editan ni se eliminan en SIGAUD (se cambian en el directorio). Las cuentas `local` sí, y solo se eliminan si nunca ingresaron y no tienen hallazgos ni actividades a su nombre.
6. **Alta de una cuenta local (ADR-098).** Son obligatorios los mismos datos que trae el directorio: nombre completo, usuario, correo, rol, área de pertenencia, cargo, teléfono y oficina. Si falta alguno, la ventana lo dice con el nombre de cada campo faltante y no guarda; la API lo rechaza también (`400 ERROR_VALIDACION`). La edición de una cuenta local pide los mismos datos de cargo, teléfono y oficina.

### F-14 · Instalación

Ver `10_DESPLIEGUE.md` §3.

## 6. Pendientes por rol (antes, bandeja «Por aprobar»)

> Desde ADR-056 no hay una pantalla «Por aprobar»: cada pendiente aparece arriba de la pantalla de lo que se decide —**PAAR** (solicitudes de cambio y programas por aprobar), **Informes** (emitir, acuse, devueltos, reunión de cierre) y **Hallazgos** (planes, evidencias, reprogramaciones, riesgos y, para el área auditada, la encuesta)— y el menú lleva un contador por opción. Las reglas de abajo siguen igual.

| Rol | Qué aparece |
|---|---|
| auditor | Planes de acción, discrepancias, evidencias por validar, reprogramaciones de 1.er nivel, verificaciones posteriores próximas o vencidas, informes devueltos y reuniones de cierre pendientes. Son los casos de los que es **dueño** (los hallazgos que levantó y los informes que creó) |
| jefatura_auditoria | Lo mismo de sus propios casos, más por su rol: planes fuera de plazo, cierres de riesgo alto, reprogramaciones de 2.º nivel, informes en revisión por emitir (no los propios), solicitudes de cambio al PAAR (no las propias) y programas de auditoría por aprobar. Quedan para T-606 y T-607: el informe trimestral y la revisión de accesos |
| auditado | Hallazgos por responder, planes de acción devueltos, evidencias devueltas y encuestas por contestar, de los cargos que ocupa hoy como titular o suplente. Se llama «Mis pendientes» |
| gerencia | Riesgos asumidos por aprobar, reprogramaciones de 3.er nivel y acuses de recibo de informes |
| organo_aprobador | Riesgos asumidos por conocer (con acta) y acuses de recibo de informes. Los informes trimestrales por conocer llegan con T-606 |

La bandeja no guarda nada: cada consulta arma la lista con el estado actual de los casos, así que un pendiente desaparece en cuanto se resuelve. Se ordena de lo más urgente a lo menos y la barra lateral muestra cuántos hay.

### 6.1 Notificaciones: qué se avisa y a quién

Cada aviso sale por correo (bandeja de salida con reintentos) y se repite en la campana. Se escribe dentro de la misma transacción que el cambio: si el cambio se deshace, el aviso no sale. **Nunca llega a quien ejecutó la acción.** Las reglas de alerta del §RF-70 se pueden deshabilitar y sus textos se editan en Administración; los demás avisos tienen texto fijo.

| Evento | Quién recibe | Origen en el código |
|---|---|---|
| Plan de acción enviado, discrepancia o riesgo asumido propuesto | Auditor dueño (o Jefatura / Gerencia según el caso) | `AvisoAprobacionServicio` (regla `solicitud_aprobacion`) |
| Plan aprobado, devuelto; hallazgo mantenido; descargo aceptado; evidencias devueltas | El área responsable (titular y suplente) | `AvisoEventoHallazgoServicio` |
| Riesgo asumido aprobado o rechazado; reprogramación aprobada o rechazada; hallazgo reabierto o cerrado | El área y el auditor dueño | `AvisoEventoHallazgoServicio` |
| Hallazgo editado o eliminado con el informe emitido; verificación posterior | El área responsable | `AvisoResponsableServicio` |
| Informe enviado a revisión | Jefatura | regla `solicitud_aprobacion` |
| Informe devuelto | Auditor dueño | `InformesServicio` |
| Informe retirado de revisión | Jefatura | `InformesServicio` |
| Informe emitido | Cada área con hallazgos (regla `informe_emitido`); Gerencia y órgano aprobador (acuse de recibo) | `InformesServicio` |
| Emisión revertida | Áreas con hallazgos, Gerencia, órgano aprobador y auditor dueño | `InformesServicio` |
| PAAR aprobado | Auditores, Jefatura, Gerencia y órgano aprobador; y a cada persona del equipo, los trabajos y horas que le asignó | `AvisoPlanServicio` |
| Aprobación del PAAR anulada | Los mismos; y quienes tenían una solicitud de cambio pendiente (queda rechazada) | `AvisoPlanServicio` |
| PAAR enviado al ente de control | Auditores, Jefatura, Gerencia y órgano aprobador | `AvisoPlanServicio` |
| Solicitud de cambio al plan creada, aprobada o rechazada | Jefatura (al crear); quien la pidió (al resolver) | `SolicitudesCambioServicio` |
| Trabajo iniciado por un Auditor (programa por aprobar) | Jefatura | `AvisoPlanServicio` |
| Programa aprobado | Auditor que lo inició y el área auditada (inicio del trabajo) | `AvisoPlanServicio` |
| Programa devuelto | Auditor que lo inició, con la observación | `AvisoPlanServicio` |
| Trabajo cerrado | Jefatura | `AvisoPlanServicio` |
| Hallazgo sin plan a los N días, por vencer, vencido, escalado (alertas diarias 07:00) | El área; con copia a Auditoría (y a Gerencia al escalar) | `AlertasServicio` |
| Resumen semanal (lunes 07:30) | Cada área con hallazgos abiertos | `AlertasServicio` |
| Trabajo del PAAR por empezar, que debería estar en curso o atrasado | Quienes tienen horas asignadas y la Jefatura | `AlertasServicio.ejecutarPaar` |
| Envío del PAAR al ente de control por vencer o vencido | Jefatura | `AlertasServicio.ejecutarPaar` |
| Cambio de titular de un cargo | Nuevo titular, con la lista de hallazgos | regla `cambio_titular` |
| Informe trimestral, revisión de accesos, acuses | Ver F-11 y F-12 | `TrimestralServicio` |
| Respaldo fallido (tras 3 intentos) | Administradores | `RespaldosServicio` |

**Sin aviso a propósito:** avances de porcentaje y subida de evidencias sueltas (el área envía todas juntas y ahí se avisa al auditor), y las ediciones del plan en borrador (nadie depende de ellas todavía).

## 7. Corrección de errores (en lugar de "deshacer")

El prototipo tiene un botón genérico "Deshacer". En el sistema real **no existe un deshacer genérico**, porque rompería la trazabilidad. Cada error se corrige con una acción explícita que queda registrada:

- retirar un envío;
- revertir una emisión;
- anular una aprobación;
- reabrir un hallazgo;
- revertir el inicio de un trabajo;
- cancelar una actividad;
- quitar un documento no revisado;
- editar con motivo.

Las eliminaciones siempre piden confirmación y son lógicas (ver `12_DECISIONES.md`, ADR-011).
