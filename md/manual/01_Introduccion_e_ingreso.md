# Capítulo 1 · Introducción, ingreso y pantalla general

> **Para quién es:** todas las personas que usan SIGAUD, sea cual sea su rol.
> **Qué aprenderá:** qué es SIGAUD, quién puede hacer qué, cómo ingresar y salir, cómo recuperar su contraseña y cómo se organiza la pantalla.

---

## 1.1 Qué es SIGAUD

**SIGAUD** (Sistema de Seguimiento de Auditoría) es la aplicación web donde la cooperativa lleva, en un solo lugar y sin hojas de Excel sueltas:

| Módulo | Para qué sirve |
|---|---|
| **PAAR** (Plan Anual de Auditoría basado en Riesgos) | Planificar qué se audita en el año, cuándo y con cuántas horas |
| **Informes** | Preparar, revisar y emitir los informes de auditoría con sus papeles de trabajo |
| **Hallazgos** | Dar seguimiento a cada hallazgo: respuesta del área, plan de acción, evidencias, fechas y cierre |
| **Dashboard y reportes** | Ver de un vistazo cómo va todo y entregar reportes a la Gerencia y al órgano aprobador |
| **Notificaciones** | Avisar por correo y dentro de la aplicación lo que usted debe hacer o lo que cambió |
| **Configuración y administración** | Ajustar la cooperativa, el equipo, los usuarios, el correo, los respaldos y más |

Todo lo que se hace queda registrado: quién lo hizo, cuándo y qué cambió. Nadie aprueba su propio trabajo.

> **Nota sobre los ejemplos.** Las pantallas de este manual son de la **cooperativa ficticia «COAC Horizonte Andino Ltda.»** y las personas que aparecen son inventadas. Los datos de su cooperativa serán distintos, pero las pantallas y los pasos son los mismos.

## 1.2 Roles: quién ve y hace qué

Cada persona tiene **un solo rol**. El rol decide qué opciones aparecen en el menú de la izquierda y qué botones puede pulsar. Los nombres de los roles pueden ser distintos en su cooperativa (se pueden renombrar en *Configuración → Roles*); aquí se usan los nombres por defecto.

| Rol | Qué hace | Qué ve |
|---|---|---|
| **Auditor** | Prepara informes, carga papeles de trabajo y hallazgos, revisa los planes de acción y las evidencias de lo que levantó | Todo el contenido de auditoría; solo modifica lo suyo |
| **Auditoría Interna (Jefatura)** | Aprueba el PAAR, revisa y emite informes, aprueba programas, cierres de riesgo alto y reprogramaciones; configura la auditoría | Todo el contenido de auditoría |
| **Auditado** (área auditada) | Responde los hallazgos de su área, presenta su plan de acción, sube evidencias y avisa avances | Solo los hallazgos de los cargos de los que es titular o suplente, de informes ya emitidos |
| **Gerencia General** | Consulta lo emitido, da acuse de recibo y decide si la cooperativa asume un riesgo | Todo lo emitido, en modo consulta |
| **Consejo de Vigilancia** (órgano aprobador) | Consulta lo emitido y el PAAR aprobado, da acuse y registra el acta en que conoció el informe trimestral | Todo lo emitido y el PAAR aprobado, en modo consulta |
| **Administrador** | Crea usuarios, cargos, configura correo, almacenamiento, autenticación, alertas y respaldos | Solo la administración; **no ve** informes, hallazgos ni el PAAR |

> ⚠️ **Por qué el Administrador no ve los informes.** Es una medida de seguridad (segregación de funciones): quien administra el sistema no debe poder leer ni cambiar lo que audita.

## 1.3 Glosario rápido

| Término | Significado |
|---|---|
| **PAAR** | Plan Anual de Auditoría basado en Riesgos. Cada año hay uno |
| **Actividad o trabajo** | Una auditoría o tarea del PAAR (por ejemplo, «Auditoría de crédito») |
| **Informe** | El documento con el resultado de una auditoría. Nace en *Borrador* y termina *Emitido* |
| **Hallazgo** | Una observación del auditor que el área responsable debe atender |
| **Plan de acción** | La respuesta del área: qué hará, quién lo hará y en qué fecha |
| **Fecha compromiso** | La fecha oficial en que el área cumplirá; nace cuando el auditor aprueba el plan |
| **Reprogramación** | Mover la fecha compromiso. Cuenta cuántas veces se movió y cada una pasa por aprobación |
| **Riesgo asumido** | Cuando la Gerencia decide aceptar un riesgo en vez de corregirlo |
| **Cargo / área responsable** | El puesto que recibe los hallazgos. Lo ocupa un titular y, a veces, un suplente |
| **Bitácora** | El registro permanente de todo lo que pasa en el sistema; nadie puede borrarlo |

## 1.4 Ingresar a SIGAUD

1. Abra su navegador (Chrome, Edge o Firefox actualizados) y escriba la dirección que le dio el Administrador, por ejemplo `https://auditoria.cooperativa.local`.
2. Aparece la pantalla de ingreso.

![Pantalla de ingreso](img/01-01-ingreso.webp)

3. En **Usuario** escriba el nombre de usuario que le entregó el Administrador (por ejemplo `amolina`). No distingue mayúsculas de minúsculas.
4. En **Contraseña** escriba su contraseña.
5. Pulse **Ingresar** (o la tecla Enter).

Si su cooperativa activó el ingreso con Microsoft, verá además el botón **Ingresar con Microsoft**: úselo con su cuenta de trabajo y no escriba contraseña en SIGAUD.

### Si algo sale mal

![Mensaje de usuario o contraseña incorrectos](img/01-02-ingreso-error.webp)

| Mensaje | Qué significa | Qué hacer |
|---|---|---|
| *El usuario o la contraseña no son correctos.* | Hay un error al escribir | Revise mayúsculas y el bloqueo de mayúsculas; intente de nuevo |
| *Su cuenta está bloqueada temporalmente por intentos fallidos.* | Hubo varios intentos seguidos | Espere unos minutos o pida al Administrador que la desbloquee |
| *Hizo demasiados intentos. Espere un momento…* | Límite de intentos por minuto | Espere un minuto |
| *Su sesión terminó. Ingrese de nuevo para continuar.* | La sesión venció por inactividad | Vuelva a ingresar |
| *No se pudo conectar con el servidor.* | Sin red o el servicio está apagado | Revise su conexión; si sigue, avise a TI |

> ⚠️ **Seguridad.** Nunca comparta su contraseña. Todo lo que se haga con su usuario queda a su nombre en la bitácora.

### Verificación en dos pasos (si su rol la exige)

Algunos roles (por ejemplo la Jefatura y el Administrador) deben usar un **segundo factor**. La primera vez:

1. Después de la contraseña aparece **Active la verificación en dos pasos**.
2. En su teléfono abra una aplicación autenticadora (Microsoft Authenticator, Google Authenticator u otra) y **escanee el código QR**. Si no puede escanear, escriba la clave que se muestra debajo del QR.
3. Escriba el **código de 6 dígitos** que muestra la aplicación y pulse **Activar**.
4. Aparecen sus **códigos de recuperación**. Cada uno sirve **una sola vez** si pierde el teléfono. **Anótelos o guárdelos en un lugar seguro** y pulse **Ya los guardé**.

Las veces siguientes, después de la contraseña escribirá el código de 6 dígitos y pulsará **Verificar**. Si perdió el teléfono, use un código de recuperación; si ya no los tiene, pida al Administrador que restablezca su doble factor.

> ℹ️ En su instalación de demostración, estos pasos pueden no aparecer porque la política de doble factor depende de la configuración de la cooperativa (*Administración → Autenticación*).

## 1.5 Olvidé mi contraseña

1. En la pantalla de ingreso pulse **¿Olvidó su contraseña?**
2. Escriba su **usuario o su correo** y pulse **Enviar el enlace**.

![Recuperar la contraseña](img/01-03-olvido-contrasena.webp)

3. El mensaje será siempre el mismo —*«Si existe una cuenta con esos datos, le enviamos un enlace…»*— exista o no la cuenta. Es a propósito, para que nadie pueda averiguar qué usuarios existen.
4. Abra el correo y pulse el botón del mensaje. El enlace **sirve 30 minutos**.
5. Escriba la **contraseña nueva** dos veces y pulse **Guardar la contraseña**. Use una **frase larga** que solo usted conozca; SIGAUD rechaza contraseñas comunes o muy cortas.
6. Pulse **Ir al ingreso** e ingrese con la contraseña nueva.

> 💡 **Primera vez.** Cuando el Administrador crea su cuenta, usted recibe un correo con un enlace parecido para **definir su contraseña**. Funciona igual.
> Si su cuenta es de **Microsoft o del directorio de la cooperativa**, la contraseña no se cambia aquí: se cambia donde usted la gestiona normalmente.

## 1.6 La pantalla principal

Cuando ingresa, SIGAUD lo lleva a la primera opción de su menú (por ejemplo, el *Dashboard* para el Auditor, o *Mi panel* para el Auditado).

![Pantalla general de SIGAUD](img/01-04-pantalla-general.webp)

| Zona | Qué es |
|---|---|
| **Menú lateral (izquierda)** | Las opciones que su rol puede usar. Un **círculo naranja con un número** indica cuántas cosas esperan su acción en esa opción |
| **Ruta de navegación (arriba a la izquierda)** | Dónde está: *Horizonte Andino › Dashboard*. Sirve para orientarse |
| **Campana** | Sus notificaciones (ver 1.7) |
| **Su nombre y rol** | Quién tiene la sesión abierta |
| **Salir** | Cierra la sesión |
| **Área central** | El contenido de la opción elegida |

### Plegar el menú

Pulse **Plegar el menú** (abajo, en el menú) para dejar solo los íconos y ganar espacio. Se recuerda su preferencia en ese navegador. Para volver a abrirlo pulse el ícono **»**. En pantallas pequeñas el menú se abre con el botón **Abrir el menú**.

![Menú plegado](img/01-06-menu-plegado.webp)

### Íconos de las acciones

Para reconocer las acciones de un vistazo, los botones llevan un ícono según lo que hacen: **Guardar** (disquete), **Cancelar** (equis), **Enviar** (avión de papel), **Aprobar** (marca de verificación), **Rechazar** (círculo con equis), **Eliminar** (papelera), **Editar** (lápiz), **Agregar o Nuevo** (más), **Descargar** (flecha hacia abajo) y **Revisar** (ojo).

### Colores y estados

| Color | Significado |
|---|---|
| **Rojo** | Vencido, error o acción peligrosa (eliminar) |
| **Amarillo / naranja** | Por vencer o requiere atención |
| **Verde** | Completado o cumple la meta |
| **Gris** | Sin dato o inactivo |

El color nunca es el único indicador: siempre va acompañado de un texto (por ejemplo, «Vencido»), de modo que se entiende también en blanco y negro o con daltonismo.

## 1.7 La campana de notificaciones

La campana, arriba a la derecha, muestra **cuántas notificaciones sin leer** tiene (el número rojo).

1. Pulse la **campana** para abrir la lista.

![Campana de notificaciones](img/01-05-campana.webp)

2. Cada notificación tiene un **título**, un **resumen** y la fecha. Las nuevas llevan la etiqueta **Nueva**.
3. Pulse una notificación para ir directo al hallazgo, informe o plan al que se refiere.
4. Pulse **Marcar todas como leídas** para limpiar el contador.

Las mismas notificaciones le llegan por **correo** (ver el capítulo 9). La lista se actualiza sola cada minuto.

## 1.8 Mensajes que puede encontrar

### «No tiene acceso a esta sección»

![Sin acceso](img/01-08-sin-acceso.webp)

Su rol no incluye esa pantalla (por ejemplo, un Auditado no puede abrir el PAAR). Use el menú. Si cree que es un error, avise al Administrador.

### «No encontramos esa página»

![Página no encontrada](img/01-07-pagina-inexistente.webp)

La dirección no existe o cambió. Use el menú para continuar.

### «Algo salió mal en esta pantalla»

Sus datos **no se perdieron**. Pulse **Reintentar** o cambie de sección; si el problema continúa, avise al Administrador.

### «Otra persona modificó este dato mientras usted lo editaba»

Dos personas editaron lo mismo a la vez. SIGAUD **recarga la información actual**: revísela y vuelva a hacer su cambio.

## 1.9 Cerrar la sesión

Pulse **Salir** (arriba a la derecha). Por seguridad la sesión también se cierra sola después de un tiempo sin actividad. **Siempre cierre la sesión** si usa un equipo compartido.

## 1.10 Confirmar su identidad en acciones sensibles

Algunas acciones del Administrador cambian la seguridad del sistema (cambiar el correo, el almacenamiento, los métodos de ingreso o los respaldos, o restablecer el doble factor de otra persona). Antes de hacerlas, SIGAUD pide **«Confirme su identidad»**:

1. Escriba su contraseña (o, si prefiere, pulse **Usar un código del doble factor** y escriba el código de su aplicación).
2. Pulse **Confirmar**. La confirmación vale unos 10 minutos.

---

**Siguiente capítulo:** [2 · Pendientes, Mi panel y Dashboard](02_Pendientes_y_paneles.md)
