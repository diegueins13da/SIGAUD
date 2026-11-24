# Capítulo 8 · Administración del sistema

> **Para quién es:** el **Administrador** (normalmente de Tecnología). Es el único rol que ve estas opciones; **no ve informes, hallazgos ni el PAAR**.
> **Qué aprenderá:** a dar de alta cargos y personas, configurar el correo, el almacenamiento, la autenticación, las alertas y los respaldos, y a revisar la bitácora y el estado del sistema.

> ⚠️ **Acciones sensibles.** Cambiar el correo, el almacenamiento, la autenticación o los respaldos, o restablecer el doble factor de otra persona, le pedirá **«Confirmar su identidad»** (su contraseña o un código del doble factor). La confirmación vale unos 10 minutos. Ver el capítulo 1, sección 1.10.

Su menú tiene ocho opciones. Al ingresar, SIGAUD lo lleva a la primera: **Personas y áreas**.

> ℹ️ **Una sola pantalla, dos pestañas.** *Personas y áreas* reúne en un solo lugar a las **personas** (cuentas y roles) y a las **áreas** (cargos y titulares), porque son dos caras de lo mismo: una persona representa un área. Los enlaces viejos de «Usuarios y roles» y «Cargos y titulares» siguen funcionando.
>
> | Pestaña | Qué hace |
> |---|---|
> | **Personas** | **Toda la información de la persona:** nombre, usuario, correo, rol, doble factor y el área. Aquí se crean, editan y dan de baja (sección 8.2) |
> | **Áreas** | Solo **relaciona**: crea las áreas y elige, de la lista de personas, su titular, su suplente y su jefe (sección 8.1) |

---

## 8.1 Áreas: cargos y titulares

**Dónde:** *Personas y áreas* → pestaña **Áreas**.

Los **hallazgos se asignan a un cargo (un área), no a una persona**. Así, cuando cambia la persona, los hallazgos siguen en el cargo y el nuevo titular responde por ellos.

![Cargos y titulares](img/08-01-cargos.webp)

> ℹ️ **Aquí solo se relaciona; las personas se escriben en la pestaña Personas.** El nombre, el correo y el rol de una persona se piden **una sola vez**, en *Personas* (8.2). En *Áreas* el titular, el suplente y el jefe **se eligen de la lista**, sin volver a escribir nada: así la persona queda vinculada y ve los hallazgos de su área al ingresar. Si la persona que busca no aparece, **créela primero en la pestaña Personas**. Si después cambia su nombre o su correo, el área se actualiza sola.

| Columna | Significado |
|---|---|
| **Área** | El nombre del área o cargo (por ejemplo «Jefatura de TI») |
| **Titular** | La persona que hoy responde por el cargo, y **desde cuándo** |
| **Confirmación** | *Recibido* o *Falta confirmar* (ver «Cambiar el titular») |
| **Suplente** | Quien lo suple ahora, o próximamente (con fechas) |
| **Acciones** | Editar · Cambiar el titular · Suplencias · Eliminar |

### Crear un cargo

1. Pulse **Nuevo cargo**.

![Nuevo cargo](img/08-02-cargo-nuevo.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Área** | Elija una de las **áreas habituales de una cooperativa** (Tesorería, Contabilidad, Cumplimiento, Riesgos, Crédito, Cobranzas, Talento Humano…). Al elegirla, la lista le explica qué cubre y se rellena el **puesto** que suele encabezarla. Las áreas que **ya tienen cargo no aparecen** |
| **Otra área (escribir el nombre)** | Última opción de la lista: para un área propia de su cooperativa que no está en el catálogo. Aparece el campo **Nombre del área** |
| **Denominación del puesto** | El nombre del puesto (viene sugerido; puede cambiarlo) |
| **Correo del área** | Opcional. Si existe, los avisos del área llegan **también** a este correo |
| **Jefe del área** | Quién dirige el área. Se elige de la lista de cuentas (de **cualquier rol**: una jefatura, la Gerencia…), o *Sin jefe indicado*. Recibe copia de los traspasos del área |
| **Persona titular** | Elija a la persona **de la lista de cuentas** (solo aparecen las cuentas **activas con el rol Auditado**), o *Sin titular por ahora*. No se escribe nada más: su nombre y su correo salen de su cuenta |
| **Titular desde** | La fecha desde la que asume |

3. Pulse **Guardar**.

> 💡 **Área, titular y usuario son cosas distintas, pero van unidas.** El *área* es el cargo; el *titular* es quien responde por ella; el *usuario* es la cuenta con la que ingresa. Como el titular siempre se elige de las cuentas, las tres cosas quedan unidas desde el primer momento. Por eso **no existe «escribir una persona a mano»**: quien deba ser titular necesita su cuenta con el rol Auditado.
>
> ℹ️ **El catálogo es una sugerencia, no una lista de cargos creados.** Crear un cargo es siempre una decisión suya: así no quedan áreas vacías recibiendo hallazgos sin nadie a quien avisar.

### Cambiar el titular de un cargo

Úselo cuando una persona deja el puesto y llega otra.

1. En la fila del cargo, pulse **Cambiar el titular de…**

![Cambiar el titular](img/08-03-cargo-cambiar-titular.webp)

2. En **Nuevo titular** elija a la persona de la lista de cuentas y complete **Es titular desde** (la fecha desde la que asume). Si la persona ya es titular de otra área, la lista se lo recuerda debajo.
3. Pulse **Revisar el aviso**: verá **exactamente lo que se enviará** (*Para*, *Con copia*) y la lista de **hallazgos abiertos que se traspasan** (o *«El cargo no tiene hallazgos abiertos: el nuevo titular empieza sin pendientes»*).
4. Si está bien, pulse **Confirmar el cambio** (o **Volver** para corregir). Aparece *«Titular cambiado. Se avisó a …»*.

**Qué pasa:** los hallazgos abiertos pasan al nuevo titular, que recibe un **correo con la lista y un enlace**. Debe **confirmar** que recibió el traspaso: mientras no lo haga, el cargo muestra **«Falta confirmar»**; cuando lo haga, **«Recibido»**.

> ℹ️ **Lo que ve el nuevo titular.** El enlace del correo abre la página **«Traspaso de hallazgos»**: *«Desde el … usted es titular del cargo …»*, la lista de **hallazgos abiertos que ahora son suyos** y el botón **Confirmo que recibí el traspaso**. El enlace tiene vencimiento (*«Este enlace sirve hasta el …»*); si venció, pida que lo reenvíen.

### Suplencias

Una **suplencia** permite que otra persona reciba los avisos y **actúe sobre los hallazgos** del cargo durante un periodo, **sin cambiar al titular** (vacaciones, licencias).

1. Pulse **Suplencias de…**

![Suplencias](img/08-04-cargo-suplencias.webp)

2. Elija al **Suplente** de la lista de cuentas y complete las fechas **Desde** y **Hasta**.
3. Pulse **Agregar suplencia**: *«Suplencia registrada»*.

Las suplencias aparecen como **Vigente** o **Próxima**. Para terminar una antes de tiempo, pulse **Terminar la suplencia de…**. Al llegar la fecha final, la persona **pierde el acceso** automáticamente.

### Eliminar un cargo

![Eliminar un cargo](img/08-05-cargo-eliminar.webp)

*«El cargo deja de aparecer, pero queda constancia en la bitácora. **Solo se puede eliminar si nunca tuvo hallazgos.**»* Escriba el **Motivo** y pulse **Eliminar el cargo**.

---

## 8.2 Personas: usuarios y roles

**Dónde:** *Personas y áreas* → pestaña **Personas** (es la que se abre primero).

*«Una cuenta por persona y un solo rol por cuenta. Nadie puede aprobar su propio trabajo.»*

Esta pestaña es **el único lugar donde se escribe la información de una persona**. Todo lo demás (áreas, titulares, suplentes, jefes) la toma de aquí.

![Usuarios y roles](img/08-06-usuarios.webp)

- **Buscar por nombre, usuario o rol:** escriba y la lista se filtra.
- Cada persona muestra su **rol**, el **área** (si es titular de alguna), su **estado** (*Activo*, *Desactivado*, *Bloqueado*, *Invitación pendiente*), su **doble factor** (*Activo*, *Falta registrarlo*, *No exigido*) y cuándo ingresó por última vez (*«Nunca ingresó»*).

### Crear una persona

1. Pulse **Nueva persona**.

![Nueva persona](img/08-07-usuario-nuevo.webp)

2. Complete:

| Campo | Qué poner |
|---|---|
| **Nombre completo** | El nombre de la persona |
| **Usuario** | Con él ingresa. Use letras, números, punto, guion o guion bajo (de 3 a 50 caracteres) |
| **Correo** | Donde recibirá las invitaciones y los avisos |
| **Rol** | *Define lo que la persona puede ver y hacer. Solo puede tener uno.* |
| **Área** | **Se ve siempre y es aquí donde se carga el área.** Opcional: elija el área de la que será titular y verá sus hallazgos desde el primer ingreso. La lista tiene dos grupos: **«Áreas ya creadas»** son las de su cooperativa; las que **ya tienen titular se ven atenuadas** y dicen quién es (por ejemplo *«Jefatura de TI · Jefe de Tecnología — titular: Carolina Ríos»*), así sabe que existen y por qué no se pueden elegir; **«Áreas nuevas del catálogo (se crean al guardar)»** son las habituales de una cooperativa que todavía no existen: al guardar a la persona, el área se crea en ese momento y ella queda como titular. Un área que ya existe con otro nombre no se repite en el catálogo. **Al elegir un área, el rol pasa solo a Auditado**; si después elige otro rol, el área se descarta. Para reemplazar a un titular que ya existe use **Cambiar el titular** en la pestaña Áreas (8.1), que avisa y traspasa los hallazgos abiertos |
| **Tipo de cuenta** | **Cuenta de SIGAUD** (contraseña propia), **Directorio activo** (la contraseña del dominio) o **Microsoft Entra ID** (cuenta de Microsoft). Con las dos últimas, SIGAUD **nunca** conoce la contraseña |
| **Exigir doble factor** | Además de lo que pida la política general, a esta persona se le exigirá siempre |

3. Pulse **Crear y enviar invitación**. *«Persona creada. Se envió la invitación a …»*. Con una cuenta de SIGAUD le llega un correo con un enlace para **definir su propia contraseña**: usted nunca la conoce.

> ⚠️ **Para que la invitación llegue**, el correo saliente (8.3) debe estar configurado. Si no lo está, la invitación espera en la bandeja de salida.

### Acciones sobre una persona

- **Editar:** pulse el **lápiz** al final de la fila. Se abre una ventana, igual que en Cargos.
- **Ver el detalle y las demás acciones:** pulse el **nombre** de la persona. Se abre un **panel** flotante con sus datos (rol, área, correo, origen, último ingreso) y cada acción con su explicación.

![Panel de una persona](img/08-08-usuario-panel.webp)

| Acción | Qué hace |
|---|---|
| **Editar datos y rol** | Nombre, correo, rol y si se le exige el doble factor. A un Auditado se le puede **sumar otra área** que aún no tenga titular (la ventana indica *«Área actual: …»*). *Al cambiar el rol se cierran sus sesiones abiertas* |
| **Reenviar la invitación** | Si la persona aún no definió su contraseña |
| **Enviar enlace de contraseña** | Le llega un enlace de **72 horas** y de **un solo uso**; los anteriores dejan de servir. No aplica a cuentas de directorio |
| **Cerrar sus sesiones** | La saca de todos sus dispositivos |
| **Restablecer el doble factor** | Para quien perdió su teléfono y sus códigos. **Pide confirmar su identidad.** Antes de hacerlo, confirme que es realmente esa persona |
| **Desactivar la cuenta** | Deja de ingresar, pero **su historial se conserva**. Se puede **reactivar**. Si la persona es titular de un área, primero hay que decir **quién la reemplaza** (ver abajo) |
| **Eliminar la cuenta** | **Solo** si nunca ingresó ni dejó registros; si no, desactívela. También exige reemplazo si es titular de un área |

### Dar de baja a una persona que es titular de un área

Los hallazgos pertenecen al **área**, no a la persona. Por eso, cuando alguien que representa un área se va, **otra persona debe quedar a cargo de los hallazgos** antes de desactivar o eliminar su cuenta.

1. En el panel de la persona pulse **Desactivar la cuenta** (o **Eliminar la cuenta**).

![Baja con reemplazo](img/08-09-usuario-baja.webp)

2. La ventana muestra **«Áreas a su cargo»**, con los hallazgos abiertos de cada una. Para cada área elija el **reemplazo**:

| Situación del área | Qué hacer |
|---|---|
| **Con hallazgos abiertos** | El reemplazo es **obligatorio**. Elija una cuenta activa con rol Auditado |
| **Sin hallazgos abiertos** | El reemplazo es **opcional**: puede elegir a alguien o dejar el área sin titular |

3. Escriba el **Motivo** y confirme.

**Qué pasa al confirmar (todo junto, o nada):** cada área pasa a su reemplazo, que recibe el **correo de traspaso** con los hallazgos y debe confirmar que los recibió (igual que en «Cambiar el titular de…»); cada hallazgo deja constancia del cambio; las **suplencias** de la persona, si tenía, **se terminan**; y la cuenta se desactiva. Si algo falla, no queda nada a medias.

> ⚠️ **Si no hay otra cuenta de Auditado** que pueda recibir los hallazgos, el sistema no permite la baja y lo explica. Cree primero la cuenta de quien reemplazará a la persona.

**Protecciones del sistema:**

- No puede **desactivarse a sí mismo** ni cambiarse el rol: se quedaría sin acceso.
- **Siempre debe quedar al menos un Administrador activo.**
- Una persona con **historial** no se elimina: se desactiva.
- A un titular **no se le da de baja sin decidir antes quién lo reemplaza** en las áreas con hallazgos abiertos.

---

## 8.3 Correo saliente

SIGAUD envía los avisos por correo a través del servidor SMTP de la cooperativa. *«Mientras no esté configurado, los correos esperan en la bandeja de salida.»* Salen en cuanto lo guarde.

![Correo saliente](img/08-10-correo.webp)

| Campo | Qué poner |
|---|---|
| **Servidor** | Por ejemplo `smtp.cooperativa.fin.ec` |
| **Puerto** | 587 (lo más común) o 465 |
| **Conexión cifrada desde el inicio (TLS)** | Actívela con el **puerto 465**. Con el **587** déjela apagada (la conexión se cifra después) |
| **Usuario** / **Contraseña** | Déjelos vacíos si el servidor no pide autenticación. Si ya hay una contraseña guardada, *«déjelo vacío para conservarla»*. **Nunca se vuelve a mostrar** |
| **Remitente** | Quién aparece como emisor, por ejemplo `SIGAUD <avisos@cooperativa.fin.ec>` |
| **Enviar una prueba a** | Opcional. Sin dirección solo se verifica la conexión |

**Botones:**

| Botón | Qué hace |
|---|---|
| **Probar la conexión** | Verifica la conexión con los datos de la pantalla, **sin guardar** |
| **Enviar correo de prueba** | Envía un mensaje real a la dirección indicada |
| **Guardar** | Guarda (pide confirmar identidad) |

> 💡 **Recomendación.** Pruebe siempre **antes** de guardar. Si el mensaje de prueba no llega, revise el puerto, el TLS y el usuario.

---

## 8.4 Almacenamiento

Dónde guarda SIGAUD **los informes firmados, los papeles de trabajo y las evidencias**.

![Almacenamiento](img/08-11-almacenamiento.webp)

| Campo | Qué poner |
|---|---|
| **Ruta de la carpeta** | Ruta completa, por ejemplo `\\NAS01\Auditoria` o `/mnt/auditoria`. **El servicio de SIGAUD debe poder escribir en ella** |
| **Tamaño máximo por archivo (MB)** | El límite para cada archivo que suban |
| **Tipos de archivo permitidos** | Extensiones separadas por coma. Vacío usa la lista por defecto |
| **Dominios permitidos para enlaces de SharePoint** | Separados por coma, por ejemplo `sharepoint.com`. Solo se aceptan enlaces https de esos dominios |

**Probar la carpeta** crea, lee y borra un archivo de prueba para comprobar que SIGAUD puede escribir. Después pulse **Guardar**.

> ⚠️ **Sin carpeta configurada nadie puede subir papeles de trabajo ni evidencias.** Es lo primero que debe verificar si alguien reporta que «no sube archivos».

---

## 8.5 Respaldos

Las **copias de seguridad de la base de datos**: cuándo se hacen, cuántas se conservan y si están completas.

![Respaldos](img/08-12-respaldos.webp)

### Configuración

| Campo | Qué poner |
|---|---|
| **Hacer el respaldo automático cada día** | Márquelo (recomendado) |
| **Hora del respaldo** | Por ejemplo 01:00. *Si el servidor está apagado a esa hora, el respaldo se hace en cuanto vuelva* |
| **Días recientes que se conservan** | Por defecto 30: se conserva el último respaldo de cada uno de esos días |
| **Meses anteriores que se conservan** | Por defecto 12: además, el último respaldo de cada mes |
| **Carpeta de los respaldos** | Ruta completa. Vacío usa la carpeta por defecto que se muestra debajo. **Conviene una unidad distinta de la del servidor** |
| **Cifrar los respaldos** | Los cifra con AES-256 y una frase |
| **Frase de paso** | Mínimo 12 caracteres |

> ⚠️ **La frase de paso no se puede recuperar.** *«Sin ella no se pueden restaurar.»* Guárdela **aparte** (en la caja fuerte de la cooperativa, no en el mismo servidor).
> Si los respaldos **no están cifrados**, la pantalla lo advierte: quien tenga acceso a la carpeta puede leer todos los datos.
> Si falta `pg_dump` en el servidor, verá *«No se encontró pg_dump en el servidor»* y el botón **Hacer un respaldo ahora** estará desactivado: pida a TI que instale las herramientas cliente de PostgreSQL.

### Hacer un respaldo ahora y verificarlo

![Historial de respaldos](img/08-13-respaldos-historial.webp)

- **Hacer un respaldo ahora:** lo hace al momento (puede tardar según el tamaño de la base).
- El **Historial** muestra cada respaldo: **Fecha · Estado** (*Correcto*, *Fallido*, *En curso*) **· Origen** (*Automático* o la persona que lo pidió) **· Tamaño · Huella SHA-256**. Si falló, en vez de la huella verá el **motivo**.
- **Verificar:** comprueba que el archivo siga igual (la huella coincide) y que se pueda leer, **sin restaurar nada**.
- Los respaldos que la retención ya borró dicen **«Retirado por antigüedad»**.

**Si falla el respaldo automático**, el sistema reintenta hasta 3 veces en el día y, si no lo logra, **avisa por correo a los Administradores**.

### Restaurar

Restaurar **no se hace desde la aplicación** (para que nadie sobrescriba la base en uso por error). Lo hace TI desde el servidor con una herramienta de línea de comandos que restaura **en una base nueva**, sin tocar la actual. Los pasos están en la guía de despliegue (`10_DESPLIEGUE.md`, sección «Respaldos y recuperación»).

> 💡 **Recomendación.** Haga una **prueba de restauración cada trimestre**: un respaldo que nunca se probó no es una garantía.

---

## 8.6 Autenticación

Cómo ingresan las personas y qué tan segura debe ser la sesión.

![Autenticación](img/08-14-autenticacion.webp)

### Métodos de ingreso

| Método | Qué es |
|---|---|
| **Cuentas de SIGAUD** | Usuario y contraseña propios del sistema |
| **Directorio activo (LDAP)** | Ingreso con la cuenta del dominio de la cooperativa |
| **Microsoft Entra ID** | Ingreso con la cuenta de Microsoft 365 de la cooperativa |

> ⚠️ **Debe quedar al menos un método habilitado**, o nadie podría ingresar.

**Directorio activo — campos:**

| Campo | Qué poner |
|---|---|
| **Servidor** | `ldaps://dc.cooperativa.local:636` (cifrado desde el inicio) o `ldap://dc.cooperativa.local:389` con StartTLS |
| **Base de búsqueda** | Por ejemplo `DC=cooperativa,DC=local` |
| **Filtro de búsqueda** | `{usuario}` se reemplaza por lo que escribe la persona. En Active Directory: `(sAMAccountName={usuario})` |
| **Cuenta de servicio (DN)** y **Contraseña** | Una cuenta **de solo lectura** con la que SIGAUD busca a las personas |
| **Verificar el certificado del servidor** | **Déjelo activado.** Desactívelo solo en una prueba |
| **Buscar a esta persona** | Opcional: comprueba el filtro sin pedir su contraseña |

**Microsoft Entra ID — campos:** *Inquilino (tenant)*, *Id. de aplicación (cliente)* y *Secreto del cliente*. Solo ingresan cuentas de ese inquilino. **El rol lo asigna siempre SIGAUD**: cree la cuenta en *Usuarios y roles* con el tipo «Microsoft Entra ID» y el **mismo correo** que usa en Microsoft.

Use **Probar la conexión** / **Probar el inquilino** antes de guardar.

### Seguridad de la sesión

![Seguridad de la sesión](img/08-15-autenticacion-seguridad.webp)

| Campo | Qué controla |
|---|---|
| **Quién debe usar el doble factor** | *Auditoría y Administrador* (recomendado) · *Todas las personas* · *Solo quien lo pida* |
| **Minutos sin actividad antes de cerrar la sesión** | De 5 a 480. Una sesión inactiva se cierra sola |

> ⚠️ Cambiar la autenticación pide confirmar su identidad y **queda en la bitácora**. Las contraseñas y secretos **nunca se muestran** después de guardados.

---

## 8.7 Reglas de alerta

*«Cuándo avisa SIGAUD por correo, a quién copia y qué dice el mensaje.»*

![Reglas de alerta](img/08-16-reglas-alerta.webp)

Hay **una tarjeta por regla**. Cada una tiene:

| Elemento | Qué hace |
|---|---|
| **Activa / Apagada** | El estado actual |
| **Enviar este aviso** | Casilla para encender o apagar la regla |
| **Días** | Cuándo se dispara (según la regla) |
| **Con copia a** | Los roles que reciben copia del aviso |
| **Asunto** y **Mensaje** | El texto del correo. Puede usar `{codigo}` (código del hallazgo o informe) y `{dias}` |
| **Guardar la regla** | Guarda los cambios |

**Las ocho reglas:**

| Regla | Cuándo avisa |
|---|---|
| **Informe emitido** | Al emitir un informe, a cada área con hallazgos |
| **Sin plan de acción** | Pasados los días indicados desde la emisión sin plan |
| **Por vencer** | Los días indicados antes de la fecha compromiso |
| **Vencido** | El día en que vence sin cumplirse |
| **Escalamiento** | Cuando el vencimiento supera los días indicados: se informa a Gerencia y a Auditoría |
| **Cambio de titular** | Al cambiar el titular de un cargo con hallazgos |
| **Solicitud de aprobación** | Cuando una decisión espera a alguien |
| **Resumen semanal** | Cada semana, lo pendiente de cada persona |

> ℹ️ Además de estas ocho reglas, SIGAUD envía **avisos fijos** (por ejemplo, plan aprobado o devuelto, programa aprobado, informe devuelto). Esos no se editan aquí. La lista completa está en el capítulo 9.

---

## 8.8 Bitácora del sistema

*«Quién hizo qué y cuándo. Solo se lee: nada de lo que se registra se puede cambiar ni borrar.»*

![Bitácora del sistema](img/08-17-bitacora.webp)

Cada fila es una acción: **cuándo**, **quién** (o *El sistema* para las acciones automáticas), **qué acción** (por ejemplo `informe.emitido`, `plan.aprobado`, `usuario.creado`) y sobre qué.

**Filtros:** **Acción** (*por ejemplo: informe., hallazgo.emitido*), **Persona**, **Desde** y **Hasta**.

| Botón | Qué hace |
|---|---|
| **Ver el detalle / Ocultar** | Muestra el contenido **Antes** y **Después** de un cambio (los secretos aparecen ocultos) |
| **Exportar a CSV** | Descarga los registros filtrados |
| **Verificar la cadena** | Comprueba que **ningún registro fue alterado** |

![Verificar la cadena de registros](img/08-18-bitacora-verificar.webp)

**Verificar la cadena:** cada registro está encadenado con el anterior mediante una huella. Si todo está bien: *«La cadena de registros está íntegra: se revisaron n registros y ninguno fue alterado.»* Si alguien modificó la base de datos directamente: *«La cadena de registros no coincide a partir del registro n… Avise al responsable de seguridad.»*

> 💡 **Recomendación.** Verifique la cadena periódicamente (por ejemplo, cada mes) y deje constancia.

---

## 8.9 Estado del sistema

*«Un vistazo a lo que necesita un Administrador para detectar un problema a tiempo.»*

![Estado del sistema](img/08-19-sistema.webp)

| Tarjeta | Qué muestra | Cuándo preocuparse |
|---|---|---|
| **Aplicación** | La versión y la zona horaria | — |
| **Base de datos** | *En línea* y cuántas migraciones aplicó | Si no dice «En línea» |
| **Sesiones abiertas** | Personas con sesión vigente ahora | Un número muy alto sin razón |
| **Doble factor** | La política vigente | Si no es la que se acordó |
| **Correo saliente** | *Sin configurar*, *Con fallos* o *Funcionando*, y las cifras: *n por enviar · n fallidos · n enviados en 24 horas* | **Con fallos** o muchos *por enviar* |
| **Archivos** | *Sin carpeta*, *Sin acceso* o *Escribiendo bien*, y el espacio libre | **Sin acceso** o poco espacio libre |

- **Reintentar los fallidos:** devuelve a la cola los correos que fallaron (*«Se devolvieron n correos a la cola»*). Úselo después de corregir la configuración del correo.

> 💡 **Rutina sugerida.** Cada semana: revisar *Estado del sistema*, confirmar que el último respaldo es **Correcto** y que el espacio libre no baja de lo razonable.

---

**Capítulo anterior:** [7 · Configuración de auditoría](07_Configuracion_de_auditoria.md) · **Siguiente:** [9 · Notificaciones](09_Notificaciones.md)
