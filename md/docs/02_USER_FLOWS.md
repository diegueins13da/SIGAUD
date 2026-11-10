# 02 · Flujos de usuario, roles y permisos

Los nombres de los roles son **configurables** (RF-96). En el código se usan las claves fijas: `auditor`, `chief_auditor`, `auditee`, `management`, `board` y `admin`. Los roles adicionales heredan los permisos de una clave base.

## 1. Roles

| Clave | Nombre por defecto | Alcance de datos |
|---|---|---|
| `auditor` | Auditor | Rol general de todos los integrantes del equipo que están bajo la Jefatura (Auditor 1, Auditor 2, Auditor informático…). Ve todo el contenido de auditoría (informes y hallazgos INF e INT) y el PAAR completo. Crea y edita solo lo que le pertenece: los informes que creó y los hallazgos que levantó (**dueño**) |
| `chief_auditor` | Auditoría Interna (Jefatura) | Todo el contenido de auditoría (informes INF e INT y PAAR) y la configuración de auditoría. También puede ser dueña de sus propios informes y hallazgos |
| `auditee` | Auditado | Solo los hallazgos de los cargos de los que es titular o suplente vigente, y solo de informes **emitidos** |
| `management` | Gerencia General | Todo lo emitido, en modo consulta, más sus aprobaciones |
| `board` | Consejo de Vigilancia | Todo lo emitido y el PAAR, en modo consulta, más sus registros de acta |
| `admin` | Administrador | Usuarios, cargos, correo, almacenamiento, autenticación, alertas y bitácora del sistema. **Sin acceso** a informes, hallazgos ni PAAR |

Cada usuario tiene **un solo rol** (segregación de funciones).

## 2. Matriz de permisos

✓ = permitido · (n) = con condición, ver la nota n · — = no permitido. Los permisos `dashboard.view`, `report.view` y `finding.view` son de consulta; el alcance por fila (por ejemplo, el auditado solo ve sus cargos y los informes emitidos) lo aplica el servicio. La fuente de verdad en el código es `packages/shared/src/permissions.ts`.

| Permiso | auditor | chief_auditor | auditee | management | board | admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `dashboard.view` | ✓ | ✓ | — | ✓ | ✓ | — |
| `report.view` | ✓ | ✓ | — | ✓ | ✓ | — |
| `finding.view` | ✓ | ✓ | ✓ (alcance) | ✓ | ✓ | — |
| `plan.view` | ✓ | ✓ | — | ✓ | ✓ | — |
| `plan.create` (Nuevo plan) | ✓ | ✓ | — | — | — | — |
| `plan.edit_draft` (actividades, cronograma, importar) | ✓ | ✓ | — | — | — | — |
| `plan.edit_matrix` (calificar unidades, supuestos) | — | ✓ | — | — | — | — |
| `plan.delete_draft` | ✓ | ✓ | — | — | — | — |
| `plan.approve` (registrar acta) / `plan.unapprove` | — | ✓ | — | — | — | — |
| `plan.register_submission` (envío al ente de control) | — | ✓ | — | — | — | — |
| `plan.request_change` (plan aprobado) | ✓ | ✓ (1) | — | — | — | — |
| `plan.resolve_change` | — | ✓ | — | — | — | — |
| `activity.start` / `activity.close` | ✓ (2) | ✓ (2) | — | — | — | — |
| `activity.approve_program` | — | ✓ | — | — | — | — |
| `report.create` / `report.edit_draft` / `report.delete_draft` | ✓ (6) | ✓ (6) | — | — | — | — |
| `report.submit_review` / `report.retract` | ✓ (6) | — | — | — | — | — |
| `report.issue` / `report.return` / `report.revert_issue` | — | ✓ (3) | — | — | — | — |
| `report.register_closing_meeting` | ✓ (6) | ✓ (6) | — | — | — | — |
| `report.acknowledge` (acuse) | — | — | — | ✓ | ✓ | — |
| `workpaper.upload` / `workpaper.remove` (sin visto bueno) | ✓ (6) | ✓ | — | — | — | — |
| `workpaper.review` (visto bueno) | — | ✓ | — | — | — | — |
| `finding.create` / `finding.edit` / `finding.delete` | ✓ (6) | ✓ (6) | — | — | — | — |
| `finding.respond` (plan, discrepancia o riesgo) | — | — | ✓ | — | — | — |
| `action_plan.approve` (1.er nivel) | ✓ (4) | ✓ (4) | — | — | — | — |
| `action_plan.approve_out_of_term` (2.º nivel) | — | ✓ | — | — | — | — |
| `risk_acceptance.approve` | — | — | — | ✓ | — | — |
| `risk_acceptance.acknowledge` (acta) | — | — | — | — | ✓ | — |
| `progress.update` / `evidence.upload` / `evidence.submit` | — | — | ✓ | — | — | — |
| `evidence.validate` (1.er nivel) | ✓ (4) | ✓ (4) | — | — | — | — |
| `evidence.approve_closure` (2.º nivel, riesgo alto) | — | ✓ | — | — | — | — |
| `reschedule.request` | — | — | ✓ | — | — | — |
| `reschedule.approve` | ✓ (5) | ✓ (5) | — | ✓ (5) | — | — |
| `follow_up.register` | ✓ (4) | ✓ (4) | — | — | — | — |
| `finding.reopen` | ✓ (4) | ✓ (4) | — | — | — | — |
| `quarterly.send` | — | ✓ | — | — | — | — |
| `quarterly.acknowledge` | — | — | — | — | ✓ | — |
| `survey.answer` | — | — | ✓ | — | — | — |
| `access_review.certify` | — | ✓ | — | — | — | — |
| `audit_config.manage` (Configuración de auditoría) | — | ✓ | — | — | — | — |
| `system.manage` (usuarios, cargos, SMTP, NAS, autenticación, alertas) | — | — | — | — | — | ✓ |
| `system_log.view` | — | ✓ | — | — | — | ✓ |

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
| SoD-1 | Un usuario tiene un único rol. No se permite crear un usuario con el mismo nombre de una persona que ya tiene otro rol. |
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
```

### 4.4 Hallazgo

| Estado interno | Etiqueta visible | Se llega por |
|---|---|---|
| `awaiting_response` | Sin plan / Responder | Informe emitido |
| `plan_pending_auditor` | Plan por aprobar | El auditado envía su plan |
| `plan_pending_chief` | Plan · aprueba la Jefatura | El auditor aprueba un plan fuera del plazo máximo |
| `plan_returned` | Plan devuelto | Devolución con observación |
| `disputed` | Discrepa | El auditado discrepa |
| `risk_pending_management` | Riesgo por aprobar | El auditado propone asumir el riesgo |
| `in_progress` | En plazo / Por vencer / Vencido (calculado) | Plan aprobado con fecha compromiso |
| `evidence_pending_auditor` | Por validar | El auditado envía las evidencias |
| `evidence_pending_chief` | Aprobación de la Jefatura | El auditor valida un hallazgo de riesgo alto |
| `completed` | Completado | Cierre aprobado |
| `risk_accepted` | Riesgo asumido | La Gerencia aprueba |
| `dismissed` | Desestimado | El auditor acepta el descargo |

Transiciones adicionales:

- `completed` → `in_progress`: reabrir.
- `risk_pending_management` → `plan_returned`: la Gerencia rechaza.
- `disputed` → `plan_returned`: el auditor mantiene el hallazgo.
- `evidence_pending_*` → `in_progress`: devolución de evidencias o retiro del envío.

Una reprogramación pendiente es un subestado. Se guarda en `reschedules` y no cambia el estado principal.

## 5. Flujos principales

### F-01 · Crear y aprobar el PAAR

1. El Auditor o la Jefatura pulsa **"Nuevo plan"** y elige el año y el origen (en blanco, Excel o copia). Se crea en **Borrador**.
2. **Matriz de riesgos:** la Jefatura califica impacto y probabilidad, y el sistema calcula el nivel con la metodología configurada.
3. **Actividades:** se cargan manualmente, desde Excel o CSV (con vista previa) o desde el catálogo normativo.
4. **Cronograma:** se ajusta con clic en los meses.
5. **Recursos:** se revisa la carga por persona frente a la capacidad.
6. El Auditor pulsa "Avisar que está listo" y la Jefatura recibe la notificación.
7. La Jefatura revisa y pulsa **"Aprobar plan anual"**, ingresando el número de acta del órgano aprobador. Validación: el plan debe tener al menos una actividad.
8. La Jefatura registra el envío al ente de control antes de la fecha límite configurada.

Todo queda en el historial del PAAR (`plan_changes`).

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
3. Según la opción, el hallazgo pasa a `plan_pending_auditor`, `disputed` o `risk_pending_management`.
4. El auditor dueño aprueba el plan, o lo devuelve con observación. Si la fecha excede el plazo máximo, después aprueba la Jefatura. Con el plan aprobado, la fecha propuesta se convierte en la fecha compromiso.
5. Ante una discrepancia, el auditor:
   - **mantiene** el hallazgo: pasa a `plan_returned`;
   - **acepta el descargo**: pasa a `dismissed` y se informa en el trimestral.
6. Ante un riesgo asumido:
   - la Gerencia **aprueba** (`risk_accepted`) o rechaza (`plan_returned`, con motivo);
   - después, el órgano aprobador registra el acta de conocimiento.

### F-06 · Avance, evidencias y cierre

1. El titular registra el % de avance y sube las evidencias: archivos al NAS (con SHA-256 y versiones) o enlaces de SharePoint.
2. Envía las evidencias a revisión. Puede retirar el envío mientras no se revise.
3. El auditor dueño las **valida** o las **devuelve** con observación.
4. Si es un hallazgo de riesgo alto, la Jefatura **aprueba el cierre**. Si el dueño del hallazgo es la propia Jefatura, ella lo valida y lo cierra, y el órgano aprobador lo conoce en el trimestral (SoD-5).
5. El hallazgo pasa a `completed` y se programa la **verificación posterior** a los N días si es de riesgo alto.

### F-07 · Reprogramación

1. El titular solicita una nueva fecha con justificación. El sistema muestra quién aprobará según el número de reprogramaciones previas.
2. El aprobador del nivel correspondiente aprueba o rechaza. Desde la 3.ª reprogramación, el trimestral la informa al órgano aprobador.
3. La fecha original se conserva siempre.

### F-08 · Verificación posterior y reincidencia

Cuando vence la fecha de verificación, el auditor dueño registra una de dos opciones:

- **"Sigue implementado"**;
- **"Reincidente"**, con lo encontrado. Se crea un nuevo hallazgo de riesgo alto con el código `<original>-R`, vinculado al original, y se notifica al responsable.

### F-09 · Cambio de titular de un cargo

1. El Administrador pulsa "Cambiar titular" en el cargo, ingresa la nueva persona, su correo y la fecha desde la que asume, y revisa el correo de traspaso.
2. Al confirmar:
   - los hallazgos abiertos pasan a la nueva persona;
   - se envía el correo con la lista y un enlace de confirmación de recepción;
   - el auditor recibe copia;
   - cada hallazgo registra el traspaso.
3. Si la nueva persona no confirma en N días, se recuerda y luego se escala a su jefe.

### F-10 · Suplencia

El Administrador asigna un suplente con su periodo. Durante ese periodo, las alertas del cargo van al suplente con copia al titular. La suplencia termina sola al vencer el periodo, o antes si se quita manualmente.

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

### F-14 · Instalación

Ver `10_DEPLOYMENT.md` §3.

## 6. Bandeja "Por aprobar" (por rol)

| Rol | Qué aparece |
|---|---|
| auditor | Planes de acción, discrepancias, evidencias por validar, reprogramaciones de 1.er nivel, verificaciones posteriores próximas y reuniones de cierre pendientes |
| chief_auditor | Planes fuera de plazo, cierres de riesgo alto, reprogramaciones de 2.º nivel, informes por emitir, papeles sin visto bueno, programas de auditoría, solicitudes de cambio al PAAR, informe trimestral y revisión de accesos |
| auditee | Hallazgos por responder o devueltos, y encuestas |
| management | Riesgos por aprobar, reprogramaciones de 3.er nivel y acuses de recibo |
| board | Riesgos asumidos por conocer, informes trimestrales por conocer y acuses de recibo |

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

Las eliminaciones siempre piden confirmación y son lógicas (ver `12_DECISIONS.md`, ADR-011).
