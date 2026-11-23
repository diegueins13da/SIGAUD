# Capítulo 3 · El PAAR (Plan Anual de Auditoría basado en Riesgos)

> **Para quién es:** Auditoría Interna (Jefatura) y Auditores. Gerencia y Consejo lo consultan una vez aprobado.
> **Qué aprenderá:** a crear el plan del año, armar la matriz de riesgos, programar actividades y horas, aprobarlo, pedir cambios, ejecutar los trabajos y registrar su envío al ente de control.

> **Sobre las capturas.** Para mostrar un plan que todavía se puede editar se creó, solo para este manual, el **plan 2028 como copia del 2027**; por eso en algunas pantallas aparece «PAAR 2028».

---

## 3.1 La idea general

El PAAR dice **qué se va a auditar este año, cuándo y con cuántas horas**. Se arma en este orden:

1. **Matriz de riesgos:** se califica cada *unidad auditable* (un proceso o área) con impacto × probabilidad. El resultado es su *nivel de riesgo*.
2. **Actividades:** los trabajos del año (auditorías, actividades normativas, continuas…), con sus meses y las horas de cada persona.
3. **Recursos:** se comprueba que las horas planificadas caben en las horas disponibles del equipo.
4. **Aprobación:** la Jefatura registra el **número de acta** del órgano aprobador. Desde ese momento el plan **queda bloqueado**.
5. **Envío:** se registra la fecha en que se envió el plan al ente de control.

Un plan pasa por tres estados, que se ven en la franja de pasos de la parte superior:

```
Borrador  ──(aprobar con acta)──▶  Aprobado  ──(registrar envío)──▶  Enviado al ente de control
   ▲                                  │
   └────────(anular la aprobación)────┘
```

| Estado | Qué se puede hacer |
|---|---|
| **Borrador** | Todo se edita libremente. Se puede eliminar |
| **Aprobado** | No se edita directamente: los cambios se piden con una **solicitud** que aprueba la Jefatura (ver 3.9). Se ejecutan los trabajos |
| **Enviado** | Igual que Aprobado; además queda la fecha de envío |

> ⚠️ **Regla de oro:** un plan aprobado **nunca se modifica directamente**. Todo cambio —nueva actividad, cambio de fechas, cancelación— entra como solicitud y queda en el historial con su motivo.

---

## 3.2 La lista de planes

Entre a **PAAR** en el menú. Verá un renglón por año.

![Lista de planes anuales](img/03-01-lista-de-planes.webp)

| Columna | Qué muestra |
|---|---|
| **Año** | El año del plan. Pulse el número para abrirlo |
| **Estado** | Borrador, Aprobado o Enviado al ente de control |
| **Acta** | El número de acta con que se aprobó |
| **Enviado el** | La fecha en que se envió al ente de control |
| **Abrir** | Abre el plan |
| **Eliminar** | Solo aparece en los **borradores**, para quien puede eliminarlos (Auditor y Jefatura) |

Encima de la tabla está **«Pendientes de su acción»** (capítulo 2): las solicitudes de cambio y programas que esperan su decisión.

> ℹ️ Gerencia y el Consejo de Vigilancia **solo ven los planes aprobados y enviados**; un borrador es trabajo interno de Auditoría.

---

## 3.3 Crear un plan nuevo

1. En la lista, pulse **Nuevo plan**.

![Ventana «Nuevo plan anual»](img/03-02-nuevo-plan.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Año del plan** | El año que se planifica (por ejemplo, 2028). No puede haber dos planes vigentes del mismo año |
| **Cómo empezar** | **En blanco:** conserva la matriz de riesgos del último plan. **Copiar un plan anterior:** copia la matriz, los trabajos y las horas (elija luego *Plan que se copia*). **Importar desde Excel:** lee el libro del PAAR (ver 3.11) |

3. Pulse **Crear plan** (o **Elegir el archivo**, si importa). El plan nace en **Borrador**.

> 💡 **Recomendación.** Copiar el plan anterior es lo más rápido: después solo ajusta lo que cambió. Revise siempre las fechas y las horas copiadas.

---

## 3.4 La pantalla del plan

Al abrir un plan verá, de arriba abajo:

![Detalle del plan: acciones, pasos y pestañas](img/03-03-plan-resumen.webp)

**Botones de arriba** (según su rol y el estado del plan):

| Botón | Qué hace |
|---|---|
| **Volver** | Regresa a la lista |
| **Exportar a Excel** | Descarga el plan completo en un libro de Excel (lo puede volver a importar) |
| **Resumen en PDF** | Descarga un resumen para imprimir o entregar |
| **Aprobar plan anual** | Solo Jefatura y solo en borrador (ver 3.8) |
| **Eliminar plan** | Solo en borrador (ver 3.12) |
| **Anular aprobación** | Solo Jefatura, en un plan aprobado (ver 3.10) |
| **Registrar envío al ente de control** | Solo Jefatura, en un plan aprobado (ver 3.10) |

**Franja de pasos:** *Borrador → Aprobado → Enviado*. El paso actual está marcado.

**Pestañas:** Resumen · Matriz de riesgos · Cronograma · Actividades · Recursos · Indicadores · Cambios.

### Pestaña «Resumen»

Muestra el **estado**, el **acta de aprobación**, las fechas de aprobación y de envío, la **fecha límite de envío** (por ejemplo «15/12 del año anterior», configurable), el **origen** del plan (en blanco, copia o importado), y cuántas unidades y actividades tiene.

![Resumen: contexto de la cooperativa](img/03-04-plan-resumen-contexto.webp)

Más abajo: el **contexto de la cooperativa** (segmento, activos, cartera, morosidad, socios, tecnología, gobierno, equipo, marco normativo y aprobación), los **objetivos del plan** y las **brechas y riesgo aceptado**.

- En un borrador, el contexto, los objetivos y las brechas se **editan**; los objetivos y brechas se escriben **uno por línea**.
- Las **brechas** son lo que el plan no alcanza a cubrir y se acepta.

---

## 3.5 Pestaña «Matriz de riesgos»

Cada **unidad auditable** (un proceso o área, por ejemplo «Crédito: otorgamiento y desembolso») se califica con **impacto × probabilidad**. El **nivel** sale de la metodología de la cooperativa (*Configuración → Metodología*).

![Matriz de riesgos](img/03-05-matriz-de-riesgos.webp)

| Columna | Significado |
|---|---|
| **Código** | Identificador corto (U1, U2…) |
| **Unidad auditable** | Nombre del proceso |
| **Dueño del proceso** | Quién responde por él |
| **Impacto** / **Probabilidad** | Calificaciones de la escala |
| **Puntaje** | Impacto × probabilidad |
| **Nivel** | Crítico, Alto, Medio, Bajo… (con color) |
| **Última auditoría** | Fecha, «Nunca» o «Según calendario» |
| **Acciones** | Editar y Eliminar la unidad |

> ℹ️ La matriz la califica la **Jefatura**; los Auditores la consultan.

### Mapa de calor

![Mapa de calor y ranking](img/03-06-matriz-mapa-calor.webp)

El **mapa de calor** ubica cada unidad según su impacto (vertical) y su probabilidad (horizontal). Sirve para ver de un vistazo dónde se concentra el riesgo. Debajo hay un **ranking de mayor a menor riesgo**.

### Prioridad por riesgo

![Prioridad por riesgo](img/03-07-matriz-prioridad.webp)

Las unidades de los niveles **obligatorios** (por ejemplo Crítico y Alto) **deben tener un trabajo en el plan**. Si una queda fuera, el plan solo se aprueba con una **justificación escrita** («Por qué no se audita este año»), que se guarda al salir del campo y queda en el historial. La etiqueta **Falta justificar** pasa a **Justificada** cuando la escribe.

También verá **Orden sugerido**: una advertencia cuando una unidad de menor riesgo empieza antes que otra de mayor riesgo. **Es solo una advertencia**: puede dejar el orden como está.

### Agregar o editar una unidad

Pulse **Agregar unidad** (o el lápiz de una fila).

![Ventana «Nueva unidad auditable»](img/03-08-matriz-agregar-unidad.webp)

| Campo | Qué poner |
|---|---|
| **Código** | Empieza con una letra; hasta 10 caracteres. **No se puede cambiar después** |
| **Nombre** | El proceso o área |
| **Dueño del proceso** | La persona o cargo responsable |
| **Normativa aplicable** | La norma que lo regula |
| **Impacto** y **Probabilidad** | Se eligen de la escala; el puntaje y el nivel se calculan solos |
| **Última auditoría** | Una fecha, «Nunca» o «Según calendario» |
| **Es una actividad exigida por el ente de control** | Márquelo si es normativa |
| **Por qué se calificó así** | El sustento de la calificación. **No lo omita**: es lo primero que preguntará un revisor |

Pulse **Guardar**. Para quitar una unidad use el cesto y confirme: *«Se quitará de la matriz de riesgos de este plan»*.

---

## 3.6 Pestañas «Cronograma» y «Actividades»

### Actividades

Cada **trabajo** del año: de qué unidad nace, cuándo se hace y cuántas horas tiene cada persona.

![Actividades del plan](img/03-12-actividades.webp)

| Columna | Significado |
|---|---|
| **Código** | Lo asigna el sistema (por tipo: R1, N1, C1…). **No se vuelve a usar** aunque se elimine |
| **Actividad** | El nombre del trabajo |
| **Tipo** | Basada en riesgo · Normativa · Continua · Solicitud de la dirección |
| **Unidad** | La unidad auditable de la que nace |
| **Periodo** | Los meses en que se hace |
| **Horas** | Total de horas planificadas |

**Los cuatro tipos de trabajo:**

| Tipo | Para qué |
|---|---|
| **Basada en riesgo** | Auditorías que nacen de la matriz de riesgos. **Exige una unidad auditable** |
| **Normativa** | Lo que exige el ente de control cada año (informes, evaluaciones…) |
| **Continua** | Trabajos que se hacen todo el año (seguimiento, monitoreo) |
| **Solicitud de la dirección** | Pedidos de la Gerencia o del Consejo. Se indica quién lo pidió y cuándo |

### Agregar una actividad

1. Pulse **Agregar actividad**.

![Ventana «Nueva actividad»](img/03-13-actividad-nueva.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Nombre de la actividad** | Un nombre claro, por ejemplo «Auditoría de crédito» |
| **Objetivo** | Qué se quiere comprobar |
| **Tipo de trabajo** | Uno de los cuatro tipos |
| **Unidad auditable** | Obligatoria si es *basada en riesgo*; opcional en los demás |
| **Meses en que se hace** | Marque los meses (Ene–Dic). **Son los meses los que cuentan** para el cronograma y las alertas |
| **Periodo (texto)** | Como se escribe en el plan, por ejemplo «Mar–may» o «Según calendario». El botón **Tomar los meses del texto** marca los meses a partir del texto |
| **Quién la solicitó** / **Fecha de la solicitud** | Solo en «Solicitud de la dirección» |
| **Horas por persona** | Las horas de cada integrante del equipo. **Deje en blanco** a quien no participe. Abajo se muestra el **Total** |

3. Pulse **Guardar**.

> ⚠️ **Sobre las horas.** Las horas por persona alimentan la pestaña *Recursos*: si planifica más horas de las disponibles, verá **Sobrecarga**. También sirven para avisar a cada auditor de los trabajos que le tocan cuando se aprueba el plan.

### Agregar desde el catálogo normativo

Las actividades que **exige el ente de control cada año** están en un catálogo que define la Jefatura. Pulse **Agregar desde el catálogo normativo**, marque las que quiere y pulse **Agregar al plan** (o *Agregar n al plan*). Cada una entra con sus **meses** y las **horas sugeridas** para cada persona. Las que ya están en el plan dicen *«Ya está en el plan»* y no se repiten.

![Catálogo de actividades normativas](img/03-14-actividad-catalogo.webp)

### Importar actividades desde Excel o CSV

Pulse **Importar desde Excel o CSV** para cargar varios trabajos de una vez (ver 3.11).

![Importar actividades](img/03-15-actividad-importar.webp)

### Editar o eliminar

- **Lápiz:** edita la actividad (mismos campos).
- **Cesto:** la elimina. Escriba un **motivo** (opcional) y confirme. *Saldrá del plan, quedará en el historial y su código no se vuelve a usar.*

### Cronograma

![Cronograma del año](img/03-11-cronograma.webp)

Es un diagrama de barras: una fila por actividad y una columna por mes.

- **Un clic en un mes** lo marca o lo desmarca (solo en borrador).
- **Un clic en el nombre** abre la actividad para editarla.
- El **color de la barra** es el nivel de riesgo de la unidad.
- Las actividades con un cambio sin resolver dicen **«Pendiente de aprobación»** o **«Cambio por aprobar»**.

---

## 3.7 Pestañas «Recursos» e «Indicadores»

### Recursos: ¿alcanzan las horas?

![Recursos: supuestos de capacidad](img/03-09-recursos.webp)

**Supuestos de capacidad** (se guardan solos al salir de cada campo mientras el plan es borrador):

| Campo | Significado |
|---|---|
| **Auditores (personas)** | Cuántas personas tiene el equipo |
| **Días laborables al año** | Normalmente alrededor de 240 |
| **Horas por día** | Horas efectivas de trabajo |
| **Capacitación por persona (h)** | Horas de formación al año |
| **% administración y reuniones** | Parte del tiempo que no es de auditoría |
| **% reserva para imprevistos** | Colchón para lo no planificado |

Con eso el sistema calcula las **horas disponibles**: capacidad bruta − capacitación − administración − reserva. (La administración y la reserva se redondean a la decena, igual que en el Excel de la cooperativa.)

![Uso de las horas y carga por persona](img/03-10-recursos-uso-carga.webp)

- **Uso de las horas:** cuántas horas van a cada destino (auditorías basadas en riesgo, normativas, continuas, solicitudes de la dirección, seguimiento de recomendaciones e informes) y qué porcentaje del disponible representan. La **diferencia contra lo disponible debe tender a 0**.
- **Carga por persona:** capacidad de cada integrante frente a sus horas asignadas. Dice **«En capacidad»** o **«Sobrecarga»**. *Seguimiento* e *informes* se editan aquí; las auditorías y lo normativo vienen de las actividades.

### Indicadores

![Indicadores del plan](img/03-16-indicadores.webp)

Muestra los indicadores del plan con su **meta**, su **valor** y su **estado** (*Cumple la meta*, *No cumple*, *Sin dato*).

- Los **automáticos** se calculan con las actividades del plan (cumplimiento, cobertura del nivel de riesgo más alto, actividades normativas a tiempo…).
- Los **manuales** («Registrado a mano») los registra la Jefatura con **Registrar valor**.
- Si dice *«Todavía no hay nada que medir»* o *«Se calculará con los informes…»*, aún no hay datos suficientes.

---

## 3.8 Aprobar el plan (Jefatura)

1. Revise que el plan esté completo: matriz calificada, actividades con meses y horas, recursos sin sobrecarga.
2. Pulse **Aprobar plan anual**.

![Ventana «Aprobar el plan anual»](img/03-17-aprobar-plan.webp)

3. Escriba el **Número de acta del órgano aprobador** (por ejemplo `CV-052-2027`). *El sistema registra el acta; no reemplaza la sesión del órgano.*
4. Si falta algo, la ventana lo dice en **«Antes de aprobar falta resolver»**:
   - *El plan no tiene actividades.*
   - *«U1 · Crédito… (Crítico, 20 puntos) no tiene trabajo ni justificación».* Agregue un trabajo para esa unidad o escriba la justificación en *Matriz de riesgos → Prioridad por riesgo*.
5. Pulse **Aprobar plan**.

**Qué pasa al aprobar:**

- El plan queda **bloqueado**.
- Las justificaciones de unidades sin trabajo quedan en el historial.
- Se **avisa** (correo y campana) a Auditores, Jefatura, Gerencia y Consejo, y a **cada auditor** se le envía la lista de trabajos y horas que le tocan.

> ⚠️ **Advertencia.** Aprobar no se puede deshacer editando. Si se equivocó, la Jefatura puede **anular la aprobación** (ver 3.10) y volver a Borrador.

---

## 3.9 Cambiar un plan aprobado: solicitudes de cambio

Con el plan aprobado, los botones de edición desaparecen. En la pestaña **Actividades** aparecen en su lugar:

![Actividades de un plan aprobado: ejecución y cambios](img/03-21-actividades-ejecucion.webp)

| Botón | Qué solicita |
|---|---|
| **Solicitar nueva actividad** | Agregar un trabajo que no estaba |
| **Solicitar cambio en** *(cada actividad)* | Modificar datos, **reprogramar** (mover de mes) o **cancelar** |

### Si usted es Auditor

1. Pulse **Solicitar nueva actividad** o **Solicitar cambio en…**

![Solicitar un cambio](img/03-23-solicitar-cambio.webp)

2. Complete los datos y el **Motivo del cambio** (**obligatorio**; queda en el historial del plan).
3. Pulse **Enviar solicitud**. Aparece *«Solicitud enviada a la Jefatura»*. La actividad queda marcada «Pendiente de aprobación» y la Jefatura recibe el aviso.

![Solicitar un cambio en una actividad](img/03-24-solicitar-cambio-actividad.webp)

**Reprogramar:** elija el **Nuevo mes de inicio**; los demás meses conservan su separación (no puede pasarse de diciembre).
**Cancelar:** una actividad aprobada **no se elimina**: queda *Cancelada*, deja de contar en las horas y se conserva en el historial.

### Si usted es Jefatura

- **Cambios propios:** como Jefatura, el cambio **se aplica de inmediato** (botón **Aplicar el cambio**) y queda en el historial con su motivo.
- **Solicitudes de Auditores:** aparecen en «Pendientes de su acción» (capítulo 2). Pulse **Revisar** y elija **Aprobar** (el cambio se aplica) o **Rechazar** (escriba el **motivo del rechazo**; la actividad queda como estaba y quien lo pidió lo verá).

> ℹ️ Quien pidió el cambio recibe un aviso cuando se aprueba o se rechaza. Si la aprobación del plan se anula mientras hay solicitudes pendientes, esas solicitudes se rechazan automáticamente y sus autores reciben un aviso.

---

## 3.10 Anular la aprobación y registrar el envío (Jefatura)

### Anular la aprobación

Úsela si el órgano pidió ajustes después de aprobar.

1. En el plan aprobado, pulse **Anular aprobación**.
2. Escriba el **Motivo** (obligatorio; queda en el historial) y pulse **Anular aprobación**.
3. El plan **vuelve a Borrador** y se puede editar. Las solicitudes pendientes se rechazan.
4. Se avisa a quienes siguen el plan.

### Registrar el envío al ente de control

1. En un plan **aprobado**, pulse **Registrar envío al ente de control**.
2. Elija la **Fecha de envío**. La ventana recuerda la fecha límite: *«La fecha límite configurada es el 15/12 del año anterior al plan»*.
3. Pulse **Registrar envío**.
4. Si el envío fue posterior a la fecha límite, aparece *«Envío registrado, pero fuera de la fecha límite configurada»*: **se registra igual**, solo se advierte.

![Plan enviado al ente de control](img/03-19-plan-enviado.webp)

> 💡 **Alertas.** Cuando se acerca la fecha límite de envío (o ya pasó) y el plan no se envió, la Jefatura recibe un aviso por correo.

---

## 3.11 Importar y exportar con Excel

### Exportar

Pulse **Exportar a Excel** para bajar el plan (matriz, trabajos, cronograma y recursos) o **Resumen en PDF** para un documento imprimible. Cualquier persona que ve el plan puede exportarlo.

### Importar un plan completo

1. **Nuevo plan → Cómo empezar → Importar desde Excel (el libro del PAAR) → Elegir el archivo.**
2. Elija el archivo `.xlsx` (o `.csv`). El sistema reconoce las tablas **por sus encabezados** («Código», «Unidad auditable», «Trabajo», «Periodo», una columna «JA (h)» por persona y los meses Ene–Dic), **no** por el lugar donde estén.
3. Pulse **Ver qué traería**. Todavía **no se guarda nada**: verá el número de unidades, trabajos y horas, las filas que no se importan y los avisos.
4. Revise y pulse **Importar**. Se crea el plan en borrador con los supuestos, el contexto y los objetivos del libro.

### Importar trabajos a un plan existente

1. En la pestaña **Actividades**, pulse **Importar desde Excel o CSV**.
2. Puede **Descargar la plantilla CSV** para ver el formato: columnas *Código de la unidad, Trabajo, Objetivo, Periodo* y una columna de horas por persona (por ejemplo «JA (h)»).
3. **Ver qué traería** → revise → **Importar**.
4. Si algún trabajo ya está en el plan (misma unidad, tipo y nombre), elija: **Dejar el que ya está (omitir los repetidos)** o **Agregarlos de todos modos**.

> ⚠️ Los textos de periodo como «Mar–may» o «Semestral» se convierten en meses. Si alguno no se entiende, verá **«Sin meses»**: edítelo después a mano.

---

## 3.12 Eliminar un plan en borrador

Solo se elimina un **borrador** (un plan aprobado nunca se elimina). Hay dos lugares:

- En la **lista de planes**, el botón **Eliminar** de la fila.
- Dentro del plan, el botón **Eliminar plan**.

![Confirmar la eliminación](img/03-18-eliminar-plan.webp)

1. Aparece *«Se eliminará el borrador con su matriz y sus actividades. Podrá crear otro plan para el mismo año.»*
2. Pulse **Eliminar plan** para confirmar, o **Cancelar** para salir sin cambios.

> ℹ️ No se borra de verdad: queda como eliminado en la bitácora y el año queda libre para crear otro plan.

---

## 3.13 Ejecutar los trabajos del plan aprobado

Con el plan aprobado, cada trabajo avanza por estos estados:

```
Planificada ─(iniciar)─▶ Programa por aprobar ─(Jefatura aprueba)─▶ En ejecución ─(cerrar)─▶ Ejecutada
                              │ (devuelve)                                │ 
                              └──────▶ Planificada                        └─(reabrir)─▶ En ejecución
```

### Iniciar un trabajo

1. En la pestaña **Actividades**, pulse **Iniciar** en la fila del trabajo.

![Iniciar un trabajo](img/03-22-iniciar-trabajo.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Programa de auditoría** | El nombre del archivo o el enlace donde está el programa |
| **Área a la que se notifica** | El área auditada; recibirá un aviso de que el trabajo empieza |
| **Declaración de independencia** | *«Declaro que no tengo ningún conflicto de interés con esta área»* o *«Tengo un posible conflicto de interés»* |

3. Pulse **Iniciar**.

> ⚠️ **Independencia.** Si elige «Tengo un posible conflicto de interés», **no puede iniciar** el trabajo: avise a la Jefatura para que lo asigne a otra persona.

- **Si usted es Auditor:** el trabajo queda en **«Programa por aprobar»** y la Jefatura recibe el aviso.
- **Si usted es Jefatura:** el trabajo **empieza de inmediato** y el área auditada recibe el aviso.

### Aprobar o devolver el programa (Jefatura)

En «Pendientes de su acción» o en la fila del trabajo:

- **Aprobar el programa de…** → el trabajo pasa a **En ejecución**; el auditor y el área reciben el aviso.
- **Devolver el programa de…** → escriba una **Nota para quien lo inició**; el trabajo vuelve a *Planificada* y el auditor ve la nota para corregir.

> ℹ️ La persona que declaró la independencia **no** aprueba su propio programa.

### Cerrar un trabajo

1. Pulse **Cerrar trabajo** en la fila.
2. Registre las **Horas reales** (número entero, 0 o más; la ventana recuerda las planificadas) y, si quiere, los **Días de trabajo de campo**.
3. Pulse el botón de confirmar. El trabajo queda **Ejecutada** y la Jefatura recibe el aviso. Las horas reales alimentan el indicador de **desviación de horas**.

### Corregir un error

| Botón | Para qué | Efecto |
|---|---|---|
| **Revertir el inicio de…** | Se inició por error | Vuelve a *Planificada* y se borra el programa registrado |
| **Reabrir** | Se cerró antes de tiempo | Vuelve a *En ejecución* y se borran las horas reales |

Ambos piden un **motivo** (opcional) y dejan constancia en el historial.

---

## 3.14 Historial de cambios

La pestaña **Cambios** muestra el **historial**: un registro permanente de todo lo que se hizo en el plan —**quién, cuándo, qué cambió, de qué a qué y por qué**—. **No se puede editar ni borrar.**

![Historial de cambios del plan](img/03-20-cambios-historial.webp)

- **Mostrar:** *Todo el historial*, *Solo desde la aprobación* o *Solo mientras era borrador*.
- **Descargar CSV:** baja el historial para analizarlo en Excel.
- Se pagina de a varias filas (**Anterior / Siguiente**).

---

## 3.15 Resumen de quién puede hacer qué en el PAAR

| Acción | Auditor | Jefatura | Gerencia / Consejo |
|---|:-:|:-:|:-:|
| Ver el plan | ✓ | ✓ | ✓ (solo aprobados y enviados) |
| Crear plan, editar actividades en borrador, importar | ✓ | ✓ | — |
| Calificar la matriz de riesgos y los supuestos | — | ✓ | — |
| Eliminar un borrador | ✓ | ✓ | — |
| Aprobar, anular la aprobación, registrar el envío | — | ✓ | — |
| Solicitar un cambio al plan aprobado | ✓ | ✓ (se aplica de inmediato) | — |
| Aprobar o rechazar solicitudes | — | ✓ | — |
| Iniciar un trabajo | ✓ (queda por aprobar) | ✓ (empieza ya) | — |
| Aprobar o devolver el programa | — | ✓ | — |
| Cerrar o reabrir un trabajo | ✓ | ✓ | — |
| Registrar un indicador manual | — | ✓ | — |

---

**Capítulo anterior:** [2 · Pendientes y paneles](02_Pendientes_y_paneles.md) · **Siguiente:** [4 · Informes de auditoría](04_Informes.md)
