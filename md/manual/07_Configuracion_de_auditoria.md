# Capítulo 7 · Configuración de auditoría

> **Para quién es:** Auditoría Interna (**Jefatura**). El Auditor y los demás roles no ven esta sección.
> **Qué aprenderá:** a ajustar los datos de la cooperativa, el equipo de auditoría, la metodología de riesgo, el catálogo de actividades normativas, los indicadores, los plazos y los roles.

> ⚠️ **Esta pantalla define las reglas con las que trabaja todo el sistema.** Nada de esto está fijo en el programa: cada cooperativa ajusta sus propios nombres, plazos, metas y escalas. Antes de cambiar algo, piense en qué pantallas lo van a mostrar.

---

## 7.1 Cómo funciona esta pantalla

Entre a **Configuración** en el menú. Hay seis secciones (pestañas): **Cooperativa · Equipo · Metodología de riesgo · Normativas e indicadores · Aprobación y plazos · Roles**.

![Configuración: datos de la cooperativa](img/07-01-cooperativa.webp)

> ℹ️ **Se guarda solo.** En la mayoría de los campos *«Los cambios se guardan al salir de cada campo»*: escriba, y al pasar al siguiente verá brevemente **«Guardando…»** y luego **«Guardado»**. **Excepciones:** la *Metodología de riesgo* se guarda toda junta con su botón (ver 7.4) y los formularios en ventana tienen su propio botón **Guardar**.

---

## 7.2 Pestaña «Cooperativa»

Los datos que aparecen en los reportes, en el PAAR y en la barra lateral.

| Campo | Qué poner |
|---|---|
| **Nombre** | El nombre legal completo de la cooperativa |
| **Nombre corto** | Se muestra en la barra lateral (por ejemplo «Horizonte Andino») |
| **RUC** | 13 dígitos, sin guiones |
| **Ciudad** | La ciudad sede |
| **Segmento** | El segmento de la cooperativa según el ente de control |
| **Sigla del ente de control** / **Nombre del ente de control** | Por ejemplo «SEPS» y su nombre completo. Aparecen en los reportes y avisos |

### Cifras de referencia

![Cifras de referencia y logo](img/07-02-cooperativa-cifras.webp)

**Activos, Cartera, Morosidad, Socios y Agencias.** Aparecen en el **contexto del PAAR** y de los informes. *Escríbalas como quiere verlas*, por ejemplo «USD 58,4 millones» o «6,4 %».

### Logo

| Botón | Qué hace |
|---|---|
| **Subir logo** / **Cambiar logo** | Sube una imagen **PNG, JPG o SVG de hasta 400 KB** |
| **Quitar logo** | La barra lateral y los reportes dejan de mostrarlo (se puede subir otro después) |

---

## 7.3 Pestaña «Equipo»

Las personas del equipo de auditoría **a las que se les asignan horas** en el plan.

![Equipo de auditoría](img/07-03-equipo.webp)

| Columna | Significado |
|---|---|
| **Código** | Identificador corto (A1, A2, A3…; AI para la Jefatura de Auditoría). **Lo asigna el sistema solo** y es el encabezado de su columna de horas en las actividades, en la carga por persona y en la plantilla CSV |
| **Nombre** | La persona |
| **Cargo** | Su puesto (por ejemplo «Auditora 1») |
| **Especialidad** | Su área de experiencia |
| **Estado** | Activo / Inactivo |
| **Acciones** | Editar, Activar o Desactivar, Quitar |

### Agregar un integrante

1. Pulse **Agregar integrante**.

![Nuevo integrante](img/07-04-equipo-agregar.webp)

2. Escriba **Código** (letras y números, hasta 10; **no se puede cambiar después**), **Nombre**, **Cargo** y **Especialidad**.
3. Pulse **Guardar**. Con el código «A3», por ejemplo, aparece una columna *A3* en las horas de cada actividad.

### Quitar o desactivar

- **Desactivar:** deja de aparecer para **nuevas** asignaciones y conserva su historia. Úselo cuando alguien deja el equipo.
- **Quitar:** elimina al integrante. **No se puede quitar** a quien tenga **horas asignadas** en actividades o en el plan (*«Con horas asignadas»*): desactívelo. Si lo quita, las actividades normativas que tenía a su cargo quedan sin responsable.

> 💡 Para que un integrante reciba los **avisos de trabajos asignados**, su fila debe estar vinculada a su usuario (lo hace el Administrador al crear la cuenta).

---

## 7.4 Pestaña «Metodología de riesgo»

Define **cómo se califica el riesgo** de cada unidad auditable: la escala, el significado de cada punto y los niveles.

![Metodología de riesgo](img/07-05-metodologia.webp)

### Tamaño de la escala

Elija **3 × 3**, **4 × 4** o **5 × 5**. Cambia los puntos de impacto y de probabilidad (por ejemplo, de 1 a 5).

> ⚠️ **Cambiar el tamaño tiene consecuencias.** *«Pasar de 5 × 5 a 4 × 4 cambia el mapa de calor. Si la escala baja, el impacto y la probabilidad de las unidades de los PAAR en borrador se limitarán al nuevo máximo; los planes aprobados no se modifican.»* El sistema le pide confirmar con **Cambiar tamaño**.

### Impacto y probabilidad

Para cada **punto** de cada eje defina:

| Campo | Qué poner |
|---|---|
| **Nombre** | Por ejemplo «Insignificante», «Moderado», «Catastrófico» |
| **Criterio** | Qué significa en la práctica (por ejemplo «Pérdida mayor al 1 % del patrimonio técnico»). **Un buen criterio evita discusiones al calificar** |

### Niveles de riesgo

![Niveles de riesgo](img/07-06-metodologia-niveles.webp)

*«El puntaje es impacto × probabilidad. Cada nivel empieza en el puntaje "Desde" y llega hasta antes del siguiente.»*

| Campo | Qué poner |
|---|---|
| **Nombre** | Bajo, Medio, Alto, Crítico… |
| **Desde (puntaje)** | El puntaje mínimo del nivel |
| **Color** | Verde, Amarillo, Naranja, Rojo, Morado o Azul |
| **Frecuencia de auditoría** | Cada cuánto se debe auditar una unidad de ese nivel (por ejemplo «Anual», «Cada 2 años») |

Use **Agregar nivel** o **Quitar el nivel …** para ajustar la cantidad.

### Vista previa y guardado

![Vista previa del mapa de calor](img/07-07-metodologia-vista-previa.webp)

La **vista previa** muestra el mapa de calor con los niveles que está definiendo, **antes de guardar**. Cuando esté conforme pulse **Guardar metodología**; para abandonar los cambios, **Descartar cambios**. El sistema valida (por ejemplo, que los niveles cubran todos los puntajes) y avisa si algo no es coherente. Si se ajustaron puntajes de unidades en borradores, lo dirá: *«Metodología guardada. Se ajustaron n puntajes de unidades en borradores.»*

---

## 7.5 Pestaña «Normativas e indicadores»

### Catálogo de actividades normativas

Son los **trabajos que exige el ente de control cada año**. Desde el PAAR se pueden agregar al plan con un clic (capítulo 3, sección 3.6).

![Catálogo de actividades normativas](img/07-08-normativas.webp)

| Columna | Significado |
|---|---|
| **Actividad** | El nombre del trabajo |
| **Periodicidad** | Anual, Semestral, Trimestral… |
| **Horas sugeridas** | Las horas por persona con que entra al plan |
| **Responsable** | El integrante a cargo (o *Sin responsable*) |
| **Estado** | Activa / Inactiva |

**Agregar actividad:**

![Nueva actividad normativa](img/07-09-normativas-agregar.webp)

Escriba el nombre, la periodicidad (*«Por ejemplo: Anual, Semestral, Trimestral»*), los meses, las horas sugeridas y el responsable. **Guardar.** Editar o eliminar una actividad del catálogo **no cambia** las que ya se agregaron a un PAAR.

### Indicadores del PAAR

![Indicadores del PAAR](img/07-10-indicadores.webp)

*«Los automáticos se calculan solos; puede cambiarles el nombre, el criterio y la meta, o desactivarlos. Los manuales los registra la Jefatura.»*

| Columna | Significado |
|---|---|
| **Indicador** | El nombre |
| **Criterio** | Cómo se mide |
| **Meta** | El valor objetivo (porcentaje de 0 a 100) |
| **Tipo** | Automático o Manual |
| **Estado** | Activo / Inactivo |

**Agregar indicador manual:**

![Nuevo indicador manual](img/07-11-indicador-manual.webp)

| Campo | Qué poner |
|---|---|
| **Nombre** y **Criterio** | Qué se mide y cómo |
| **Se cumple cuando el resultado es** | *mayor o igual a la meta* (por ejemplo, cumplimiento) o *menor o igual a la meta* (por ejemplo, desviación) |
| **Meta** | Porcentaje de 0 a 100 |

> ⚠️ **Eliminar** un indicador *«borra el indicador y sus resultados registrados»*. Si solo quiere dejar de usarlo, **desactívelo**.

> 💡 La **meta** que fije aquí es la que usan el Dashboard (semáforo verde / amarillo / rojo) y el informe trimestral.

---

## 7.6 Pestaña «Aprobación y plazos»

![Aprobación y plazos](img/07-12-aprobacion-plazos.webp)

### Aprobación del PAAR

| Campo | Qué poner |
|---|---|
| **Órgano aprobador** | El cuerpo que aprueba el plan, por ejemplo «Consejo de Vigilancia» |
| **Firma de quien elabora** / **Firma de quien aprueba** | Los cargos que firman el plan (aparecen en el PDF) |
| **Fecha límite de envío al ente de control** | Día y mes (`dd/mm`) **del año anterior** al plan, por ejemplo `15/12` |

### Plazos de los hallazgos

| Campo | Qué controla |
|---|---|
| **Plazo máximo, riesgo alto / medio / bajo (días)** | La fecha más lejana que el área puede proponer sin que además apruebe la Jefatura (por defecto 90 / 180 / 365) |
| **Días para marcar «por vencer»** | Con cuántos días de anticipación un hallazgo pasa a *Por vencer* y salen los avisos (por defecto 15) |
| **Días para la verificación posterior** | Cuánto después del cierre se programa la verificación |

### Códigos de informe y retención

![Códigos de informe y priorización](img/07-13-aprobacion-codigos.webp)

| Campo | Qué poner |
|---|---|
| **Patrón del código, Auditoría Informática / Interna** | Cómo se arman los códigos. Use `{aaaa}` para el año y `{n}` para el número (**obligatorio**). Ejemplo: `INF{aaaa}-{n}` genera `INF2026-1` |
| **Años de retención de la información** | Cuánto tiempo se conserva la información |
| **Niveles de riesgo de programación obligatoria** | Cuántos de los niveles más altos deben tener un trabajo en el PAAR. *Por ejemplo, con 2: Alto y Crítico.* Si una unidad de esos niveles queda sin trabajo, el plan **solo se aprueba con una justificación escrita** |

> ⚠️ **Cuidado con los patrones.** Cambiarlos afecta los códigos de los informes **nuevos**; los existentes no cambian.

---

## 7.7 Pestaña «Roles»

Cada persona tiene un rol. Aquí puede **renombrarlos** y **crear otros** con los permisos de un rol base.

![Roles de la cooperativa](img/07-14-roles.webp)

| Columna | Significado |
|---|---|
| **Nombre** | Como lo llama su cooperativa (por ejemplo «Auditoría Interna (Jefatura)» en vez de «Jefatura de Auditoría») |
| **Permisos** | Qué rol base lo define: *«Como Auditor»*, *«Como Auditado»*… |
| **Personas** | Cuántas personas lo tienen |
| **Acciones** | Editar, Eliminar |

> ℹ️ **El nombre solo cambia el texto.** Lo que cada rol puede hacer lo decide su **rol base**, y los **seis roles base** (Auditor, Jefatura, Auditado, Gerencia, órgano aprobador, Administrador) **no se pueden eliminar**: solo renombrar.

### Crear un rol nuevo

1. Pulse **Nuevo rol**.

![Nuevo rol](img/07-15-roles-nuevo.webp)

2. Escriba el **Nombre**, una **Descripción** y elija **Con los permisos de** (el rol base). *No se puede copiar el rol Administrador.*
3. Pulse **Guardar**. Después se lo asigna a las personas en *Administración → Personas y áreas*, pestaña Personas (capítulo 8).

Por ejemplo: un rol «Auditor informático» con los permisos de *Auditor*.

### Editar o eliminar

- **Editar:** solo cambia el nombre y la descripción; *los permisos no cambian*.
- **Eliminar:** *«El rol se elimina. Solo es posible si ninguna persona lo tiene.»* Si hay personas, verá *«No se puede eliminar: n personas tienen este rol. Cámbieles el rol primero en Usuarios»*. Tampoco se elimina un rol que se usa como copia en una regla de alerta.

> ⚠️ **Una persona, un rol.** Es una regla de seguridad (segregación de funciones): nadie puede tener a la vez permisos que le permitirían aprobar su propio trabajo.

---

**Capítulo anterior:** [6 · Reportes y trimestral](06_Reportes_y_trimestral.md) · **Siguiente:** [8 · Administración del sistema](08_Administracion.md)
