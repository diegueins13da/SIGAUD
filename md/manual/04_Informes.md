# Capítulo 4 · Informes de auditoría

> **Para quién es:** Auditores y Jefatura (elaboran y revisan); Gerencia y Consejo (reciben y dan acuse). El Auditado ve de los informes solo los hallazgos de su área.
> **Qué aprenderá:** a crear un informe, cargar papeles de trabajo, registrar la reunión de cierre, enviarlo a revisión, devolverlo o emitirlo, y dar acuse de recibo.

> **Sobre las capturas.** Para tener un informe propio y editable se creó, solo para este manual, el informe «Ejemplo del manual: auditoría de captaciones». Se eliminó al terminar.

---

## 4.1 El ciclo de vida de un informe

```
 Borrador ──(enviar a revisión)──▶ En revisión ──(emitir)──▶ Emitido
    ▲   ▲                              │  │
    │   └────(retirar el envío)────────┘  │
    └──────────(devolver)─────────────────┘   (queda «Devuelto» hasta que se corrija y se envíe de nuevo)
```

| Estado | Qué significa | Quién actúa |
|---|---|---|
| **Borrador** | El auditor lo prepara: carga papeles, hallazgos y la reunión de cierre | Auditor dueño |
| **En revisión** | La Jefatura revisa los papeles y decide. **No se puede editar** | Jefatura |
| **Devuelto** | La Jefatura lo devolvió con una observación | Auditor dueño |
| **Emitido** | Se distribuyó; los responsables ya deben presentar su plan | — |

**Reglas importantes:**

- El **dueño** de un informe es quien lo creó. Un Auditor **ve** todos los informes pero **solo modifica los suyos**.
- Un informe elaborado por un **Auditor** debe pasar por revisión de la Jefatura. Si lo elabora la **Jefatura**, pasa directo a emisión, pero **lo emite otra persona** de la Jefatura: nadie emite su propio informe.
- Hay dos **tipos de auditoría**: *Auditoría Informática* (códigos `INF…`) y *Auditoría Interna* (`INT…`).

---

## 4.2 La lista de informes

Entre a **Informes** en el menú.

![Lista de informes](img/04-01-lista.webp)

| Elemento | Qué hace |
|---|---|
| **Pendientes de su acción** | Lo que espera su decisión (capítulo 2) |
| **Filtros Estado y Tipo de auditoría** | Muestran solo los informes que coinciden. *Todos* quita el filtro |
| **Código** | Lo genera el sistema con el patrón de la cooperativa (por ejemplo `INT2026-5`) |
| **Asunto** | De qué trata el informe |
| **Estado** | Borrador, En revisión, Devuelto o Emitido |
| **Emitido** | La fecha de emisión |
| **Abrir** | Abre el informe |
| **Anterior / Siguiente** | Cambian de página cuando hay muchos |
| **Nuevo informe** | Crea un informe (solo Auditor y Jefatura) |

---

## 4.3 Crear un informe

1. Pulse **Nuevo informe**.

![Ventana «Nuevo informe»](img/04-02-nuevo-informe.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Asunto** | El nombre del informe, por ejemplo «Auditoría de captaciones y atención al socio» |
| **Tipo de auditoría** | Auditoría Informática o Auditoría Interna |
| **Código (opcional)** | Déjelo vacío: el sistema lo genera con el patrón configurado |
| **Actividad del PAAR** | Vincule el informe al trabajo del plan del que nace. Si no corresponde, elija *Sin vincular* |

3. Pulse **Registrar informe**. Aparece *«Informe … registrado»*.

Al crearlo, **usted queda como dueño** y se crea **su carpeta** en el almacenamiento de archivos (por ejemplo `2026/INT2026-5`).

> 💡 **Recomendación.** Vincule siempre el informe a su actividad del PAAR: así el trabajo se da por ejecutado y los indicadores del plan se calculan bien.

---

## 4.4 La pantalla del informe

![Detalle de un informe en borrador](img/04-03-detalle-borrador.webp)

**Datos del informe:** tipo de auditoría, dueño, actividad del PAAR, número de hallazgos, fecha de emisión y carpeta de archivos.

**Control del informe:** una lista de requisitos para poder emitirlo. Cada uno dice **Cumplido** o **Pendiente**:

| Requisito | Qué significa |
|---|---|
| **Papeles de trabajo con visto bueno: n de m** | Cada papel debe tener el visto bueno de la Jefatura |
| **Reunión de cierre registrada** | Debe haberse registrado la reunión con el área |

Mientras falte algo, el botón de emitir no se activa y se lee *«Aún no se puede emitir: no hay papeles de trabajo; falta registrar la reunión de cierre»*.

**Botones de arriba** (según su rol y el estado):

| Botón | Qué hace | Quién |
|---|---|---|
| **Editar** | Cambia el asunto y la actividad del PAAR | Dueño, en borrador o devuelto |
| **Eliminar borrador** | Elimina un borrador (pide un motivo) | Dueño, en borrador |
| **Enviar a revisión** | Pasa a la Jefatura | Auditor dueño |
| **Retirar envío** | Vuelve a borrador para seguir editando | Auditor dueño, mientras está en revisión |
| **Devolver** | Regresa al auditor con una observación | Jefatura |
| **Emitir informe** | Lo emite y distribuye | Jefatura |
| **Revertir emisión** | Deshace la emisión | Jefatura |
| **Confirmar recepción** | Acuse de recibo | Gerencia y Consejo |

### Editar el informe

![Editar el informe](img/04-08-editar-informe.webp)

Cambie el **Asunto** o la **Actividad del PAAR** y pulse **Guardar cambios**.

---

## 4.5 Papeles de trabajo

Los **papeles de trabajo** son la evidencia del auditor: hojas de cálculo, actas, capturas, correos. Se guardan **en el almacenamiento de archivos de la cooperativa** (una carpeta de red) o como **enlaces seguros** (por ejemplo, a SharePoint).

![Papeles de trabajo, hallazgos y reunión de cierre](img/04-04-detalle-papeles.webp)

### Subir archivos

1. Pulse **Subir archivos** y elija uno o varios archivos de su equipo.
2. Mientras sube verá *«Subiendo…»* y luego *«Papeles de trabajo cargados»*.

| Mensaje | Qué hacer |
|---|---|
| *Ese tipo de archivo no está permitido como papel de trabajo.* | Use un formato permitido (los define el Administrador en *Almacenamiento*: PDF, Office, imágenes…) |
| *El archivo pesa más de lo permitido.* | Comprímalo o divídalo; el tamaño máximo también lo fija el Administrador |

> ⚠️ **Requisito.** Subir archivos exige que el Administrador haya configurado la carpeta de **Almacenamiento**. Si el botón falla, avise al Administrador (capítulo 8).

### Agregar un enlace

1. Pulse **Agregar enlace**.

![Ventana «Agregar un enlace»](img/04-05-agregar-enlace.webp)

2. Escriba el **Nombre del papel** y la **Dirección del enlace**.
3. Pulse **Agregar**.

*Solo se guarda la dirección; el contenido no se descarga.* Debe ser un enlace **seguro (https)** de un **dominio permitido** por el Administrador.

### La tabla de papeles

| Columna | Significado |
|---|---|
| **Papel** | El nombre |
| **Dónde está** | *Archivo* (en el almacenamiento) o *Enlace* |
| **Subido por** | La persona y el tamaño |
| **Visto bueno** | *Pendiente*, o quién lo dio y cuándo |
| **Descargar** / **Abrir enlace** | Abre el papel |
| **Dar visto bueno** | Solo la Jefatura, mientras el informe no esté emitido (normalmente al revisarlo) |
| **Quitar** | Deja de verse en el informe (el archivo se conserva en el almacenamiento) |

> ℹ️ Cada descarga de un papel queda registrada en la bitácora.

---

## 4.6 Hallazgos del informe

En la tarjeta **«Hallazgos del informe»** se cargan los hallazgos mientras el informe está en **borrador o devuelto**. El detalle de cada campo está en el capítulo 5; aquí solo lo esencial:

1. Pulse **Agregar hallazgo**.

![Ventana «Nuevo hallazgo»](img/04-07-hallazgo-nuevo.webp)

2. Complete título, condición, criterio, causa raíz, recomendación, nivel de riesgo, **área responsable** y **entregable esperado**.
3. Pulse **Agregar hallazgo**. El sistema le asigna el código (por ejemplo `INF2026-2-01`).

> ℹ️ El área **no ve** el hallazgo hasta que el informe se emite.

---

## 4.7 Reunión de cierre

Antes de emitir, el auditor dueño debe registrar la **reunión de cierre** con el área auditada.

1. En la tarjeta **«Reunión de cierre»** pulse **Registrar reunión** (o **Editar reunión**).

![Ventana «Reunión de cierre»](img/04-06-reunion-cierre.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Fecha de la reunión** | El día en que se hizo |
| **Número de acta** | El número del acta de la reunión |
| **Asistentes** | Quiénes participaron |
| **El área entregó respuesta escrita dentro del plazo** | *Sí* o *No* |

3. Guarde. Aparece *«Reunión de cierre registrada»* y el requisito pasa a **Cumplido**.

---

## 4.8 Enviar a revisión (Auditor)

Cuando el informe está listo:

1. Pulse **Enviar a revisión**.

![Confirmar el envío a revisión](img/04-09-enviar-revision.webp)

2. Lea el aviso: *«La Jefatura revisará los papeles de trabajo y emitirá el informe. Mientras esté en revisión no podrá editarlo.»* Pulse **Enviar**.

La Jefatura recibe el aviso. Si se arrepiente, pulse **Retirar envío** (*«El informe vuelve a borrador para que pueda seguir editándolo»*).

### Si lo devuelven

Un informe devuelto muestra arriba el recuadro **«Devuelto con una observación»** con lo que debe corregir.

![Informe devuelto](img/04-11-detalle-devuelto.webp)

Corrija, y vuelva a **Enviar a revisión**. Recibe también un aviso por correo y en la campana.

### Eliminar un borrador

![Eliminar un borrador](img/04-10-eliminar-borrador.webp)

Pulse **Eliminar borrador**, escriba el **Motivo** y confirme. *«El informe y sus hallazgos dejan de verse. Queda el registro del motivo en la bitácora.»* Solo se elimina un **borrador**.

---

## 4.9 Revisar y emitir (Jefatura)

### Revisar

Abra el informe **En revisión** (desde «Pendientes de su acción» o la lista).

![Informe en revisión](img/04-12-detalle-en-revision.webp)

1. Revise cada **papel de trabajo** y pulse **Dar visto bueno** en los que estén bien.
2. Revise los hallazgos y la reunión de cierre.
3. Decida:

**Devolver** — si hay algo que corregir:

![Devolver el informe](img/04-13-devolver-informe.webp)

Escriba la **Observación** (*«Indique qué debe corregir el auditor; verá su observación al abrir el informe»*) y pulse **Devolver**. El auditor recibe el aviso.

**Emitir informe** — cuando todos los requisitos estén **Cumplidos**:

1. Pulse **Emitir informe**.
2. La ventana explica qué pasará: *«Se distribuye a Gerencia y al órgano aprobador, que deberán confirmar su recepción, y se prepara la encuesta de satisfacción de las áreas auditadas. Los responsables de los hallazgos…»* Pulse **Emitir**.

**Qué pasa al emitir:**

- Cada **área con hallazgos** recibe el aviso para **presentar su plan de acción** (en plazo).
- **Gerencia** y el **Consejo** reciben el informe para **confirmar su recepción**.
- Se prepara la **encuesta de satisfacción** para las áreas auditadas.
- Los hallazgos pasan al módulo **Hallazgos** (capítulo 5).

> ⚠️ **Nadie emite su propio informe.** Si el informe es suyo, el botón no aparece o el sistema responde *«Usted no puede emitir este informe: lo emite otra persona de la Jefatura»*.

### Revertir la emisión

Si emitió por error, **Revertir emisión** devuelve el informe a borrador y deshace la distribución (*«Solo es posible si ningún responsable registró plan ni avance»*). Pide un **motivo**. Las áreas, la Gerencia y el Consejo reciben un aviso de que se retiró y por qué.

---

## 4.10 Informe emitido: distribución, acuse y encuesta

![Informe emitido](img/04-14-detalle-emitido.webp)

Al final de un informe emitido hay dos tarjetas:

![Distribución y encuesta](img/04-15-distribucion-encuesta.webp)

**Distribución.** Muestra a quién se envió (*Gerencia* y *Órgano aprobador*) y su **acuse de recibo** (*Pendiente* o fecha y persona).

**Confirmar recepción** (Gerencia y Consejo): pulse el botón y confirme. *«Queda registrado que recibió este informe. No significa aprobar su contenido.»* Mientras falte, aparece en sus «Pendientes de su acción».

**Encuesta de satisfacción.** Cada área auditada recibe una encuesta sobre el informe. La Jefatura y los Auditores ven el **resultado agregado y anónimo**:

| Pregunta | Escala |
|---|---|
| **Claridad del informe** | 1 · Muy mala … 5 · Muy buena |
| **Utilidad de las recomendaciones** | igual |
| **Trato y conducta del equipo auditor** | igual |

Se muestra el promedio («4,2 de 5»), cuántas encuestas se respondieron («Respondidas: 2 de 3») y los **comentarios**.

> ℹ️ **Anonimato.** Las respuestas son anónimas para el equipo auditor. En el Dashboard, con **menos de 3 respuestas** no se publica el promedio, para que no se pueda saber qué área contestó.

### Contestar la encuesta (Auditado)

Cuando se emite un informe con hallazgos de su área, en «Pendientes de su acción» aparece **«Contestar la encuesta del informe»**.

1. Pulse **Abrir**: se muestra la encuesta *(Área: su área)*.
2. Califique cada pregunta de **1 a 5** y, si quiere, escriba un **Comentario (opcional)**.
3. Pulse **Enviar respuestas**: *«Gracias, sus respuestas quedaron registradas.»*

Si ya la respondió, verá *«Esta encuesta ya fue respondida»*.

---

## 4.11 Resumen de quién puede hacer qué

| Acción | Auditor | Jefatura | Gerencia / Consejo | Auditado |
|---|:-:|:-:|:-:|:-:|
| Ver informes | ✓ (todos) | ✓ (todos) | ✓ (emitidos) | Solo los emitidos con hallazgos de su área |
| Crear y editar (los propios) | ✓ | ✓ | — | — |
| Subir papeles, registrar la reunión | ✓ (propios) | ✓ (propios) | — | — |
| Enviar a revisión / retirar | ✓ (propios) | — | — | — |
| Dar visto bueno a papeles | — | ✓ | — | — |
| Devolver | — | ✓ | — | — |
| Emitir / revertir emisión | — | ✓ (no el propio) | — | — |
| Confirmar recepción | — | — | ✓ | — |
| Contestar la encuesta | — | — | — | ✓ |

---

**Capítulo anterior:** [3 · El PAAR](03_PAAR.md) · **Siguiente:** [5 · Hallazgos y plan de acción](05_Hallazgos.md)
