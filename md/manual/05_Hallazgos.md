# Capítulo 5 · Hallazgos y plan de acción

> **Para quién es:** el **Área auditada** (responde y cumple), el **Auditor** dueño del hallazgo (revisa), la **Jefatura**, la **Gerencia** y el **Consejo** (decisiones puntuales).
> **Qué aprenderá:** el recorrido completo de un hallazgo —desde que se emite el informe hasta su cierre y su verificación posterior— y qué hace cada persona en cada paso.

---

## 5.1 El recorrido de un hallazgo

Un **hallazgo** se crea dentro de un informe (capítulo 4). Cuando el informe se **emite**, el hallazgo llega al área responsable y empieza el seguimiento:

```
 1. El área responde ───────────────────────────────┐
    ├─ Acepta con un plan de acción ─▶ 2. El auditor revisa el plan
    │                                    ├─ Aprueba ─▶ (si la fecha excede el plazo: también la Jefatura) ─▶ EN CURSO
    │                                    └─ Devuelve ─▶ el área corrige y vuelve a enviar
    ├─ Discrepa ─────────────────────▶ El auditor decide
    │                                    ├─ Mantiene el hallazgo ─▶ el área debe presentar un plan
    │                                    └─ Acepta el descargo ──▶ DESESTIMADO
    └─ Propone asumir el riesgo ────▶ La Gerencia decide
                                         ├─ Aprueba ─▶ RIESGO ASUMIDO ─▶ el Consejo toma conocimiento (acta)
                                         └─ Rechaza ─▶ el área debe presentar un plan

 3. En curso: el área avanza, sube evidencias y, si hace falta, pide reprogramar
 4. El área envía las evidencias ─▶ el auditor valida ─▶ (riesgo alto: la Jefatura aprueba el cierre) ─▶ COMPLETADO
 5. Verificación posterior: el auditor comprueba que la corrección se mantiene (o crea un hallazgo de reincidencia)
```

### Los estados de un hallazgo

| Estado (como se ve) | Qué significa | A quién le toca |
|---|---|---|
| **Sin plan · responder** | Informe emitido; el área aún no responde | Área |
| **Plan por aprobar** | El área envió su plan | Auditor dueño |
| **Plan · aprueba la Jefatura** | La fecha excede el plazo máximo; falta la Jefatura | Jefatura |
| **Plan devuelto** | El auditor o la Jefatura pidieron correcciones | Área |
| **Discrepa** | El área no está de acuerdo con el hallazgo | Auditor dueño |
| **Riesgo por aprobar** | El área propone asumir el riesgo | Gerencia |
| **En curso** | Plan aprobado, con fecha compromiso | Área |
| **Por validar** | El área envió sus evidencias | Auditor dueño |
| **Aprobación de la Jefatura** | Hallazgo de riesgo alto: falta aprobar el cierre | Jefatura |
| **Completado** | Cerrado con evidencias aprobadas | — |
| **Riesgo asumido** | La Gerencia aceptó el riesgo | — |
| **Desestimado** | Se aceptó el descargo del área | — |

### Las alertas de plazo

Además del estado, cada hallazgo con fecha compromiso muestra una **alerta**, calculada con la fecha de hoy:

| Alerta | Significa |
|---|---|
| **Sin plan** | Aún no hay plan de acción |
| **En plazo** | Falta más de 15 días (configurable) |
| **Por vencer** | Faltan 15 días o menos |
| **Vencido** | Pasó la fecha compromiso |
| **Cerrado** | Ya no corre plazo |

---

## 5.2 La lista de hallazgos

Entre a **Hallazgos** (o **Mis hallazgos**, si es del área auditada).

![Lista de hallazgos de un área](img/05-01-lista-del-area.webp)

**Parte superior (personal):** *Mis compromisos* (los plazos de sus hallazgos o compromisos en curso) y *Mi cumplimiento* (de los compromisos exigibles, el porcentaje cumplido a tiempo). Para Auditores y Jefatura aparece además *Mis hallazgos*: los que usted levantó y siguen abiertos, por estado.

**Filtros:**

![Filtros de la lista](img/05-16-lista-filtros.webp)

| Filtro | Opciones |
|---|---|
| **Estado** | Cualquiera de los estados de 5.1 |
| **Riesgo** | Alto, Medio, Bajo |
| **Tipo de auditoría** | Auditoría Informática o Auditoría Interna |
| **Alerta** | Sin plan, En plazo, Por vencer, Vencido, Cerrado |

**Columnas:** Código · Hallazgo (título y su informe) · Riesgo · Área responsable · Estado · Alerta · Fecha compromiso · Avance (%).

**Botones:**

| Botón | Qué hace |
|---|---|
| **Ver detalle** | Abre un **panel lateral** con la ficha del hallazgo sin salir de la lista |
| **Abrir en pantalla completa** | (dentro del panel) abre el hallazgo en su propia pantalla |
| **Exportar a Excel** | Descarga la lista con los filtros aplicados |
| **Anterior / Siguiente** | Cambian de página |

![Panel lateral con la ficha del hallazgo](img/05-02-panel-lateral.webp)

> ℹ️ **Qué ve cada rol.** El Auditor y la Jefatura ven todos los hallazgos; la Gerencia y el Consejo, los de informes **emitidos**; el Auditado, **solo los de las áreas de las que es titular o suplente**.

---

## 5.3 La ficha del hallazgo

![Ficha de un hallazgo: datos, descripción y respuesta](img/05-17-revisar-plan.webp)

**Arriba a la derecha:** el nivel de riesgo y **los botones de acción** que su rol puede usar en ese momento (por ejemplo *Aprobar el plan* y *Devolver el plan*). Si no ve botones, esa decisión no le corresponde ahora.

| Tarjeta | Qué muestra |
|---|---|
| **Datos del hallazgo** | Estado · informe · área responsable · quién lo levantó · fecha compromiso · fecha compromiso original · avance · y *la fecha más lejana que se puede proponer* |
| **Descripción** | Condición (qué se encontró) · criterio (qué se esperaba) · causa raíz · recomendación · entregable esperado |
| **Respuesta de la administración** | Lo que respondió el área: postura, acción, quién la ejecuta y fecha propuesta, con el estado del plan |
| **Avance y evidencias** | Se explica en 5.7 |
| **Reprogramaciones** | Se explica en 5.8 |
| **Verificación posterior** | Se explica en 5.10 |
| **Historial del hallazgo** | Cada movimiento, con quién y cuándo (no se puede borrar) |
| **Accesos a las evidencias** | Quién abrió las evidencias |

**Las tres fechas, explicadas:**

| Fecha | Qué es |
|---|---|
| **Fecha propuesta** | La que escribe el área en su plan de acción. Es una *propuesta* |
| **Fecha compromiso** | La fecha oficial. **Nace cuando el auditor aprueba el plan**: la propuesta se convierte en compromiso. De ella dependen las alertas |
| **Fecha compromiso original** | La primera compromiso; **nunca cambia**. Sirve para ver cuánto se movió el hallazgo tras las reprogramaciones |

La **fecha más lejana que se puede proponer** es el plazo máximo según el riesgo del hallazgo (por defecto 90 días para riesgo alto, 180 para medio y 365 para bajo, configurable) contado desde hoy. Si el área propone una fecha posterior, **además del auditor debe aprobar la Jefatura**.

---

## 5.4 Si usted es del área auditada: responder un hallazgo

Cuando se emite un informe con hallazgos para su área, usted recibe un **aviso** (correo y campana) y el hallazgo aparece como **«Sin plan · responder»** en «Pendientes de su acción» y en *Mi panel → Esperan su respuesta*.

1. Abra el hallazgo (desde Mi panel, Mis hallazgos o el aviso).

![Hallazgo sin plan, listo para responder](img/05-03-detalle-sin-plan.webp)

2. Lea con atención la **condición**, el **criterio**, la **causa raíz**, la **recomendación** y el **entregable esperado** (lo que debe presentar como evidencia).
3. Pulse **Responder al hallazgo**.

![Ventana «Responder al hallazgo»](img/05-04-responder.webp)

4. En **¿Cómo responde el área?** elija una de tres opciones:

### Opción A · Acepta con un plan de acción

![Responder: acepta con un plan](img/05-05-responder-acepta.webp)

| Campo | Qué poner |
|---|---|
| **Acción que se tomará** | Qué hará concretamente el área para corregir (sea específico y medible) |
| **Quién la ejecuta** | El responsable (cargo o persona) |
| **Fecha propuesta de cumplimiento** | La fecha en que quedará corregido. La ventana indica el **plazo máximo** para este riesgo |

> ⚠️ **Plazo.** Si la fecha supera el plazo máximo, verá *«La fecha propuesta supera el plazo máximo: la aprobará también la Jefatura»*. Puede enviarla, pero tardará más en aprobarse. Lo recomendable es proponer una fecha realista dentro del plazo.

Pulse **Enviar respuesta**. El hallazgo pasa a **«Plan por aprobar»** y el auditor dueño recibe el aviso.

### Opción B · Discrepa

![Responder: discrepa](img/05-06-responder-discrepa.webp)

Escriba el **Argumento de la discrepancia** (*«Se incluye en el informe»*): por qué el área no está de acuerdo (por ejemplo, ya existe el control o la información era incompleta). El auditor decidirá si **mantiene el hallazgo** o **acepta el descargo**.

### Opción C · Propone asumir el riesgo

![Responder: propone asumir el riesgo](img/05-07-responder-asume-riesgo.webp)

Escriba la **Justificación para asumir el riesgo** (*«La Gerencia General decide y el órgano aprobador toma conocimiento»*): por qué conviene aceptar el riesgo y no corregirlo (por ejemplo, el costo de corregirlo supera el riesgo).

> ⚠️ **Una sola respuesta a la vez.** Mientras el auditor, la Jefatura o la Gerencia decide, no puede volver a responder.

### Si el plan es devuelto

El hallazgo pasa a **«Plan devuelto»** y la ficha muestra la **Observación del revisor**. Recibe un aviso. Corrija y pulse **Responder al hallazgo** otra vez: su nuevo plan **reemplaza** al anterior.

### Seguimiento de su plan

![Plan enviado, por aprobar por el auditor](img/05-13-plan-por-aprobar-area.webp)

Mientras espera, la tarjeta *Respuesta de la administración* muestra el estado: **Por aprobar por el auditor** o **Por aprobar por la Jefatura**.

---

## 5.5 Si usted es el auditor dueño: revisar la respuesta del área

Los hallazgos que usted levantó aparecen en «Pendientes de su acción» como **«Revisar el plan de acción»** o **«Decidir ante la discrepancia del área»**. Solo el **auditor que levantó el hallazgo** decide; otro auditor lo ve pero no puede aprobar.

![Hallazgo con plan por aprobar: botones Aprobar el plan y Devolver el plan](img/05-17-revisar-plan.webp)

### Aprobar el plan

1. Revise la acción, el ejecutor y la fecha propuesta.
2. Pulse **Aprobar el plan**.

![Aprobar el plan de acción](img/05-18-aprobar-plan.webp)

3. *«Con el plan aprobado, la fecha propuesta pasa a ser la fecha compromiso del hallazgo.»* Pulse **Aprobar**.

El hallazgo pasa a **En curso**, el área recibe el aviso con la fecha compromiso y comienzan a correr las alertas. Si la fecha excedía el plazo máximo, el hallazgo pasa antes a *«Plan · aprueba la Jefatura»*.

### Devolver el plan

1. Pulse **Devolver el plan**.

![Devolver el plan](img/05-19-devolver-plan.webp)

2. Escriba la **Observación** (*«Indique qué debe corregir el área; verá su observación al abrir el hallazgo»*). Sea concreto: qué falta y cómo debe quedar.
3. Pulse **Devolver**. El área recibe el aviso.

### Ante una discrepancia del área

![Hallazgo con discrepancia](img/05-20-discrepancia.webp)

| Botón | Qué hace |
|---|---|
| **Mantener el hallazgo** | El hallazgo sigue vigente. Escriba una **nota**; el área **debe presentar un plan** |
| **Aceptar el descargo** | El hallazgo se cierra como **Desestimado** y se informa en el informe trimestral |

![Mantener el hallazgo](img/05-21-mantener-hallazgo.webp)

![Aceptar el descargo](img/05-22-aceptar-descargo.webp)

El área recibe el aviso de su decisión en ambos casos.

---

## 5.6 Segunda aprobación: la Jefatura

La Jefatura interviene en dos casos:

**1. Plan con fecha fuera de plazo.** El hallazgo está en *«Plan · aprueba la Jefatura»*. Después de que el auditor aprobó, la Jefatura revisa y **aprueba o devuelve** el plan, igual que en 5.5.

![Plan que aprueba la Jefatura](img/05-28-plan-jefatura.webp)

**2. Cierre de un hallazgo de riesgo alto.** Ver 5.9.

> ℹ️ **Si el dueño del hallazgo es la Jefatura**, aprueba una sola vez (aun fuera de plazo): no se aprueba a sí misma dos veces.

---

## 5.7 Si usted es del área: avance y evidencias

Con el plan aprobado, el hallazgo está **En curso**. La tarjeta **«Avance y evidencias»** es su espacio de trabajo.

![Avance y evidencias](img/05-09-avance-evidencias.webp)

![Hallazgo en curso, pantalla completa](img/05-08-detalle-en-curso.webp)

### Registrar el avance

1. Escriba el porcentaje en **Avance (%)**, de 0 a 100.
2. Pulse **Guardar avance**. Aparece *«Avance actualizado»* y queda en el historial.

> 💡 Actualice el avance con regularidad: es lo que ven la Jefatura y el Dashboard.

### Subir evidencias

Las **evidencias** prueban que el área hizo lo que prometió y que corrigió el hallazgo. Debe presentar lo que dice el **entregable esperado**.

| Botón | Qué hace |
|---|---|
| **Subir archivos** | Sube uno o varios archivos desde su equipo al almacenamiento de la cooperativa |
| **Agregar enlace** | Guarda un enlace seguro (https) de un dominio permitido (por ejemplo, SharePoint). **Solo se guarda la dirección** |
| **Quitar** | La evidencia deja de verse en el entregable (el archivo se conserva) |
| **Enviar a revisión** | Cuando todo está listo |
| **Retirar el envío** | Mientras nadie las revise, vuelve a preparación para agregar o quitar archivos |

![Agregar un enlace como evidencia](img/05-10-evidencia-enlace.webp)

La tabla de evidencias muestra: **Evidencia · Versión · Huella SHA-256 · Subida**. La **huella SHA-256** es una "firma" única del archivo: si alguien lo cambia, la huella ya no coincide. Así se puede probar que la evidencia no fue alterada.

> ⚠️ **Muy importante.**
> - Una vez **aprobadas**, las evidencias **no se pueden modificar ni quitar**: se versionan.
> - Mientras están **en revisión** no puede agregar ni quitar archivos; si necesita cambiar algo, use **Retirar el envío**.
> - Si el sistema dice *«Ese tipo de archivo no está permitido como evidencia»* o *«El archivo pesa más de lo permitido»*, convierta o comprima el archivo; los límites los fija el Administrador.

**Estados del entregable:** *En preparación* → *Enviado a revisión* → (*Devuelto*) → *Por aprobar por la Jefatura* (riesgo alto) → *Aprobado*.

### Enviar a revisión

1. Pulse **Enviar a revisión** y confirme: *«El auditor revisará las evidencias. Mientras estén en revisión no podrá agregar ni quitar archivos, pero puede retirar el envío mientras nadie las revise.»*
2. El hallazgo pasa a **«Por validar»** y el auditor dueño recibe el aviso.

![Hallazgo con evidencias por validar](img/05-11-evidencias-por-validar.webp)

---

## 5.8 Reprogramar una fecha compromiso

Si no alcanza a cumplir a tiempo, **pida la reprogramación antes de que venza**. La fecha compromiso original **siempre se conserva** y cada reprogramación pasa por aprobación; **cuantas más veces se mueve, más arriba se aprueba**:

| Reprogramación | La aprueba |
|---|---|
| La 1.ª | El auditor dueño |
| La siguiente | La Jefatura |
| La siguiente | La Gerencia General |

### Solicitar (área)

1. En la tarjeta **«Reprogramaciones»** lea *«La próxima reprogramación la aprobará: …»*.
2. Pulse **Solicitar reprogramación**.

![Solicitar una reprogramación](img/05-12-reprogramacion-solicitar.webp)

3. Escriba la **Fecha compromiso nueva** y la **Justificación** (por qué necesita más tiempo; sea concreto).
4. Pulse **Enviar solicitud**.

La tabla de reprogramaciones muestra: **Fecha nueva** (y la anterior), **Justificación**, **Aprueba** (nivel) y **Estado** (*Pendiente*, *Aprobada* o *Rechazada*).

### Decidir (quien aprueba)

La solicitud aparece en «Pendientes de su acción» como **«Decidir la reprogramación»**.

![Aprobar la reprogramación](img/05-26-reprogramacion-decidir.webp)

- **Aprobar** → *«La fecha compromiso pasa a ser … La fecha original se conserva.»*
- **Rechazar** → escriba el motivo; la fecha no cambia y el área lo verá al abrir el hallazgo.

El área recibe el aviso de la decisión.

> ⚠️ Mientras haya una reprogramación pendiente no puede pedir otra.

---

## 5.9 Validar evidencias y cerrar el hallazgo

### Validar (auditor dueño)

Cuando el área envía sus evidencias, el hallazgo queda **«Por validar»**.

1. Abra el hallazgo y revise las evidencias (puede abrirlas; cada apertura queda en *Accesos a las evidencias*).
2. Decida:

![Validar las evidencias](img/05-23-validar-evidencias.webp)

**Validar las evidencias:** *«Si el hallazgo es de riesgo medio o bajo, queda completado. Si es de riesgo alto, pasa a la Jefatura para que apruebe el cierre.»*

![Devolver las evidencias](img/05-24-devolver-evidencias.webp)

**Devolver las evidencias:** escriba la **Observación** de lo que debe corregir. El área la ve al abrir el hallazgo, **corrige sus evidencias y las vuelve a enviar**, y recibe un aviso.

### Aprobar el cierre (Jefatura, riesgo alto)

El hallazgo está en **«Aprobación de la Jefatura»**.

![Aprobar el cierre del hallazgo](img/05-27-aprobar-cierre.webp)

- **Aprobar el cierre:** *«El hallazgo queda completado y se programa su verificación posterior.»*
- **Devolver el cierre:** con una observación; vuelve al área.

### Reabrir un hallazgo completado

Si se descubre un error, **quien levantó el hallazgo** (su dueño: un auditor o la Jefatura) puede pulsar **Reabrir el hallazgo** y escribir un **Motivo**. Solo se puede mientras el hallazgo esté *Completado* y todavía **no se haya registrado su verificación posterior**. *«El hallazgo vuelve al área para que complete sus evidencias. Se descarta la verificación posterior programada.»* Se avisa al área.

---

## 5.10 Verificación posterior y reincidencia

Después del cierre, el sistema **programa una verificación**: pasado el plazo configurado, el auditor debe comprobar que la corrección **se mantiene**. Aparece en «Pendientes de su acción» como **«Registrar la verificación posterior»**.

![Verificación posterior](img/05-25-verificacion-posterior.webp)

1. Pulse **Registrar la verificación**.
2. Elija el **Resultado**:
   - **Implementación confirmada:** la corrección se mantiene. La **Nota** es opcional.
   - **Reincidente:** el problema volvió. Escriba **Lo encontrado en la verificación**.
3. Pulse **Registrar**.

**Si es reincidente**, el sistema crea automáticamente un **nuevo hallazgo de riesgo alto** con el código `<original>-R`, **vinculado** al original (*«Reincide del hallazgo…»*), y se avisa al responsable. La ficha del original muestra *«Hallazgo de reincidencia»*.

---

## 5.11 Gerencia y Consejo: riesgo asumido

Cuando el área propone **asumir el riesgo**, el hallazgo queda **«Riesgo por aprobar»** y la decisión es de la **Gerencia General**.

![Hallazgo con riesgo por aprobar](img/05-29-riesgo-asumido-gerencia.webp)

### Gerencia: aprobar o rechazar

![Aprobar el riesgo asumido](img/05-30-aprobar-riesgo.webp)

- **Aprobar el riesgo asumido:** *«El hallazgo se cierra como "riesgo asumido", distinto de "completado". El órgano aprobador tomará conocimiento con su número de acta.»*
- **Rechazar:** escriba el **Motivo**; *«El hallazgo vuelve al área para que presente un plan de acción»*.

El área y el auditor dueño reciben el aviso de la decisión.

### Consejo: tomar conocimiento

Cuando la Gerencia aprueba, el Consejo debe **tomar conocimiento** y dejar el **acta**. Aparece como **«Tomar conocimiento del riesgo asumido»** en sus pendientes.

![Registrar el conocimiento del riesgo asumido](img/05-31-acta-conocimiento.webp)

1. Pulse **Registrar acta de conocimiento**.
2. Escriba el **Número de acta** (*«Deje constancia de que el órgano aprobador conoció este riesgo asumido, con el número de acta»*) y pulse **Registrar**.

> ℹ️ El Dashboard muestra cuántos **riesgos asumidos faltan por conocer**.

---

## 5.12 Historial y trazabilidad

![Historial del hallazgo](img/05-14-historial-hallazgo.webp)

La tarjeta **Historial del hallazgo** lista, en orden, **cada movimiento**: *«Hallazgo creado»*, *«El área envió su plan de acción»*, *«Plan de acción devuelto»*, *«Plan de acción aprobado»*, *«El área solicitó una reprogramación»*, *«Evidencias validadas»*, *«Hallazgo completado»*, *«Se registró la verificación posterior»*, etc. Cada uno con **quién** y **cuándo**.

> ℹ️ El historial es de **solo inserción**: nadie puede editarlo ni borrarlo. Además, todo queda en la **bitácora** del sistema (capítulo 8).

---

## 5.13 Resumen de quién puede hacer qué

| Acción | Área | Auditor dueño | Jefatura | Gerencia | Consejo |
|---|:-:|:-:|:-:|:-:|:-:|
| Responder (acepta, discrepa, asume riesgo) | ✓ | — | — | — | — |
| Aprobar o devolver el plan | — | ✓ | ✓ (2.º nivel) | — | — |
| Mantener o aceptar el descargo | — | ✓ | — | — | — |
| Decidir el riesgo asumido | — | — | — | ✓ | — |
| Registrar el acta de conocimiento | — | — | — | — | ✓ |
| Registrar avance, subir evidencias, enviar | ✓ | — | — | — | — |
| Pedir reprogramación | ✓ | — | — | — | — |
| Aprobar reprogramaciones | — | ✓ (1.ª) | ✓ (2.ª) | ✓ (3.ª) | — |
| Validar o devolver evidencias | — | ✓ | — | — | — |
| Aprobar el cierre (riesgo alto) | — | — | ✓ | — | — |
| Reabrir (solo quien lo levantó) | — | ✓ | ✓ | — | — |
| Registrar la verificación posterior | — | ✓ | — | — | — |

---

**Capítulo anterior:** [4 · Informes](04_Informes.md) · **Siguiente:** [6 · Reportes y seguimiento trimestral](06_Reportes_y_trimestral.md)
