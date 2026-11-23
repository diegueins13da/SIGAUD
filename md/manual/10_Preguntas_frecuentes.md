# Capítulo 10 · Preguntas frecuentes y solución de problemas

> Si algo no sale como espera, busque aquí primero. Está organizado por tema.

---

## 10.1 Ingreso y cuenta

**No puedo ingresar.**
1. Revise el usuario (sin espacios) y la contraseña (cuidado con el bloqueo de mayúsculas).
2. Si dice *«Su cuenta está bloqueada temporalmente»*, espere unos minutos.
3. Si olvidó la contraseña, use **¿Olvidó su contraseña?** (capítulo 1, 1.5).
4. Si nada funciona, pida al Administrador que revise que su cuenta esté **Activa**.

**Me pide un código de 6 dígitos y perdí mi teléfono.** Use uno de sus **códigos de recuperación** (cada uno sirve una vez). Si no los tiene, pida al Administrador **Restablecer el doble factor**.

**Me sacó de la sesión.** La sesión se cierra por inactividad (el tiempo lo define el Administrador). Ingrese de nuevo; lo que no había guardado puede perderse.

**Entro, pero me dice «No tiene acceso a esta sección».** Su rol no incluye esa pantalla. Es normal: por ejemplo, el Auditado no ve el PAAR.

**No veo un informe o un hallazgo que sé que existe.** Según su rol solo ve una parte: el Auditado, los hallazgos de **sus** áreas y de informes **emitidos**; Gerencia y Consejo, lo **emitido**. Si es titular de un cargo, verifique que su cuenta tenga el **mismo correo** que el titular registrado.

**Cambió mi rol y no veo lo nuevo.** Al cambiar el rol se cierran sus sesiones: salga e ingrese de nuevo.

---

## 10.2 Plan (PAAR)

**No puedo editar el plan.** Si está **Aprobado** o **Enviado**, no se edita directamente: pida un cambio con **Solicitar nueva actividad** o **Solicitar cambio en…** (capítulo 3, 3.9).

**No me deja aprobar el plan.** Lea *«Antes de aprobar falta resolver»*: falta alguna actividad o una **unidad de riesgo obligatorio** sin trabajo ni justificación.

**Veo «Sobrecarga» en Recursos.** Las horas planificadas de esa persona superan su capacidad. Reparta horas, reduzca actividades o ajuste los supuestos de capacidad.

**Importé un Excel y faltan meses o actividades.** Revise los avisos del paso **Ver qué traería** y las filas **Sin meses**. Los encabezados deben llamarse «Código», «Trabajo», «Periodo», etc. (capítulo 3, 3.11).

**El plan 2028 ya existe.** No puede haber dos planes vigentes del mismo año. Elimine el borrador anterior o elija otro año.

**No puedo iniciar un trabajo.** Probablemente declaró *«posible conflicto de interés»* (avise a la Jefatura) o el plan aún no está aprobado.

---

## 10.3 Informes

**El botón «Emitir informe» no está disponible.** El informe no cumple los requisitos: revise **Control del informe** (papeles con visto bueno y reunión de cierre). Si el informe es suyo, **lo emite otra persona** de la Jefatura.

**No puedo subir papeles de trabajo.** Puede ser que el Administrador no haya configurado el **Almacenamiento**, que el tipo de archivo no esté permitido o que pese más del máximo (capítulo 4, 4.5).

**No puedo editar el informe.** Solo se edita en **Borrador** o **Devuelto**, y solo el **dueño**. En **Revisión** no se edita: use **Retirar envío**.

**Me equivoqué al emitir.** La Jefatura puede **Revertir emisión** si ningún responsable registró plan ni avance (capítulo 4, 4.9).

---

## 10.4 Hallazgos

**No me aparece «Responder al hallazgo».** El hallazgo no está en «Sin plan · responder» (quizá ya respondió o está en revisión), o usted no es **titular ni suplente** del cargo.

**No puedo aprobar un plan.** Solo lo aprueba el **auditor que levantó el hallazgo** (o la Jefatura en el segundo nivel). Otro auditor lo ve, pero no decide.

**La fecha que propuse «supera el plazo máximo».** Eligió una fecha más lejana de lo que permite el riesgo del hallazgo: además del auditor, aprobará la Jefatura (tardará más). Elija una dentro del plazo para evitarlo.

**¿Por qué mi hallazgo no tiene fecha compromiso?** La fecha compromiso **nace cuando el auditor aprueba el plan de acción**. Mientras tanto verá *«Por definir (la fija el plan de acción)»* (capítulo 5, 5.3).

**No puedo subir evidencias ni quitarlas.** Si las envió a revisión, están bloqueadas: use **Retirar el envío**. Si ya fueron **aprobadas**, no se modifican (se versionan).

**No puedo pedir otra reprogramación.** Ya hay una **pendiente**; espere la decisión (capítulo 5, 5.8).

**Mi hallazgo aparece «Vencido».** Pasó su fecha compromiso. Registre el avance, y si necesita más tiempo, pida la **reprogramación**; sigue contando como vencido hasta que la aprueben.

**¿Puedo borrar un hallazgo?** Solo el auditor dueño y mientras el informe está en borrador; con el informe emitido, solo si el área no registró nada (y se le avisa). Todo queda en la bitácora.

---

## 10.5 Reportes y exportaciones

**El reporte no muestra datos.** Solo cuentan los hallazgos de informes **emitidos** y dentro de su alcance.

**El Excel descargado se ve vacío.** Revise los filtros de la lista: **Exportar a Excel** respeta los filtros aplicados.

**Un porcentaje dice «pocos casos» o «muestra insuficiente».** Hay muy pocos datos para que la cifra sea confiable (menos de 3 casos). Es a propósito.

**El informe trimestral no se generó.** El sistema lo genera el primer día hábil tras el cierre del trimestre. Si no apareció, la Jefatura puede **Generar un informe** a mano (capítulo 6, 6.2).

---

## 10.6 Notificaciones

Ver el capítulo 9, sección 9.5.

---

## 10.7 Administración

**La invitación no le llegó a la persona nueva.** Revise **Sistema → Correo saliente**. Si dice *Sin configurar* o *Con fallos*, configure el correo y pulse **Reintentar los fallidos**. También puede **Reenviar la invitación**.

**Un usuario del directorio activo no ingresa.** Compruebe en *Autenticación* que el método esté habilitado, que use **Probar la conexión**, y que la cuenta en *Usuarios y roles* sea de tipo **Directorio activo** con el **mismo nombre de usuario** del dominio.

**Quiero que alguien deje de ingresar.** **Desactive la cuenta** (no la elimine): conserva su historial. Se cierran sus sesiones.

**No puedo desactivar mi propia cuenta ni cambiarme el rol.** Es una protección: se quedaría sin acceso. Siempre debe quedar al menos un Administrador activo.

**Un respaldo salió «Fallido».** Abra la fila del historial: el motivo aparece en lugar de la huella. Causas comunes: falta `pg_dump`, la carpeta no es escribible o no hay espacio. Corrija y pulse **Hacer un respaldo ahora**.

**La bitácora dice «La cadena de registros no coincide».** Alguien modificó la base de datos directamente. **Avise de inmediato al responsable de seguridad**: es un incidente.

---

## 10.8 Buenas prácticas

| Para… | Haga… |
|---|---|
| **Todos** | Revise sus **pendientes** cada mañana y cierre la sesión en equipos compartidos |
| **Auditores** | Vincule cada informe a su actividad del PAAR; redacte la **observación** de una devolución con qué falta y cómo debe quedar; verifique las evidencias antes de validar |
| **Jefatura** | No deje solicitudes y programas sin decidir: el Dashboard los cuenta como **decisiones estancadas** (15 días o más) |
| **Áreas auditadas** | Proponga fechas **realistas** dentro del plazo; actualice el avance con regularidad; pida la reprogramación **antes** de que venza |
| **Gerencia y Consejo** | Confirme la **recepción** de los informes y registre las **actas** a tiempo |
| **Administrador** | Pruebe el correo antes de guardarlo; cifre los respaldos y guarde la frase aparte; haga una prueba de restauración cada trimestre; verifique la cadena de la bitácora una vez al mes |

---

## 10.9 Si nada de esto resuelve su problema

Avise al **Administrador** de SIGAUD indicando:

1. **Qué estaba haciendo** (pantalla y botón).
2. **Qué esperaba** y **qué pasó**; copie el mensaje de error tal como aparece.
3. **Su usuario** y **la hora** aproximada.

Con eso se puede encontrar el registro en la bitácora y resolverlo más rápido.

---

**Capítulo anterior:** [9 · Notificaciones](09_Notificaciones.md) · **Volver al índice:** [Manual de usuario](README.md)
