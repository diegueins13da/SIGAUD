# 09 · Estrategia de pruebas

## 1. Pirámide

| Nivel | Herramienta | Qué cubre | Meta |
|---|---|---|---|
| **Unitarias de dominio** | Vitest | Máquinas de estado, cálculo de riesgo y niveles, plazos, capacidad, carga por persona, *diff* del PAAR, analizador de periodos ("Mar–may", "Ene–feb y jul", "Semestral"), patrones de código de informe | ≥ 95 % de líneas en `dominio/` |
| **Servicios / casos de uso** | Vitest + Prisma sobre PostgreSQL real (base temporal por suite) | Transacciones, bitácora, bandeja de salida, alcance por fila y segregación de funciones | ≥ 80 % |
| **API (integración)** | Vitest + Supertest sobre la app Nest completa | Cada endpoint: validación, códigos de error, permisos por rol y concurrencia (`If-Match`) | 100 % de los endpoints con al menos un caso feliz y uno de permiso |
| **Interfaz (componentes)** | Vitest + Testing Library | Formularios, estados vacíos, permisos en la interfaz, accesibilidad (`jest-axe`) | Componentes de `packages/ui` y formularios críticos |
| **Punta a punta** | Playwright (Chromium y Firefox) | Flujos F-01 a F-13 con los usuarios de demostración | Los flujos de §3 en verde antes de cada versión |
| **Instalación** | Script en una VM limpia (Windows Server 2022 y Ubuntu 24.04) | Instalador, asistente, actualización desde la versión anterior y restauración de un respaldo | En cada versión candidata |
| **Rendimiento** | Prueba propia en Node (`npm run rendimiento`, ADR-073) | RNF-03 con 10 000 hallazgos y 50 usuarios | Antes de 1.0 y en cada versión mayor |
| **Seguridad** | Suite dedicada (`apps/api/src/seguridad/`) + auditoría de dependencias de producción; OWASP ZAP (*baseline*) pendiente | Ver 08 §9 | Sin hallazgos altos |

## 2. Datos de prueba

- Se generan con *factories* (`test/factories/*.ts`). No se comparten datos entre pruebas.
- `seed-demo` es el escenario de las E2E: cooperativa ficticia, 6 usuarios, PAAR 2026 aprobado y 2027 en borrador, y hallazgos en todos los estados.
- Archivos de prueba en `e2e/fixtures/`: `PAAR_ejemplo.xlsx` (ficticio), un CSV de actividades, un PDF, una imagen y un archivo malicioso (EICAR, doble extensión, *magic bytes* falsos).
- Reloj inyectable (`Reloj`) fijado en las pruebas, para que los vencimientos sean deterministas.

## 3. Criterios de aceptación por flujo

Formato: **Dado / Cuando / Entonces**. Cada criterio es una prueba E2E o de API con el código del flujo en el nombre.

### F-01 · PAAR

- **CA-01.1** Dado un plan en borrador, cuando el Auditor importa el Excel de ejemplo, entonces la vista previa muestra 12 unidades y 15 actividades (4 650 h), con la advertencia "Según calendario" sin meses, y al confirmar aparecen en el cronograma.
- **CA-01.2** Dado un borrador sin actividades, cuando la Jefatura pulsa "Aprobar plan anual", entonces se muestra "Cargue las actividades…" y el plan sigue en borrador.
- **CA-01.3** Dado un borrador con actividades, cuando la Jefatura aprueba con el acta "CV-052-2026", entonces el estado es Aprobado, la edición directa responde `PLAN_BLOQUEADO` y el historial registra "Borrador → Aprobado (acta CV-052-2026)".
- **CA-01.4** Dado un plan aprobado, cuando el Auditor agrega una actividad con motivo, entonces aparece rayada como "Pendiente de aprobación", no suma horas al plan y llega a la bandeja de la Jefatura. Al aprobarla, se suma y el historial dice "solicitado por …".
- **CA-01.6** Dado un plan con una unidad de nivel Crítico o Alto sin actividad y sin justificación, cuando la Jefatura pulsa "Aprobar plan anual", entonces responde `COBERTURA_RIESGO_INCOMPLETA` con esa unidad y el plan sigue en borrador; con una justificación escrita se aprueba y la justificación queda en el historial.
- **CA-01.7** Dado un plan donde una unidad de puntaje 6 empieza en enero y una de puntaje 25 en junio, entonces el panel de prioridad muestra la advertencia de orden en la segunda, y el plan se puede guardar y aprobar igual.
- **CA-01.8** Cuando la Jefatura cambia `niveles_cobertura_obligatoria` de 2 a 1, entonces solo las unidades del nivel más alto son obligatorias.
- **CA-01.9** Una solicitud de la dirección exige `solicitada_por`; una actividad de otro tipo con `solicitada_por` es rechazada.
- **CA-01.10** Dados los supuestos del Excel de ejemplo (4 personas, 234 días, 8 h, 80 h de capacitación, 10 % y 10 %), entonces la capacidad bruta es 7 488 h, las horas disponibles son **5 668** (administración y reserva de 750 h cada una) y cada persona tiene 1 417 h; el uso por destino suma 5 668 h y la diferencia es 0.
- **CA-01.11** Cuando se elimina un borrador, entonces se puede crear otro plan del mismo año; un plan aprobado o enviado no se elimina.
- **CA-01.12** Dado un borrador, cuando el Auditor o la Jefatura hacen clic en un mes del cronograma, entonces el mes se marca o se desmarca, la actividad sube de versión y el historial dice «meses: Mar–may → Mar–jun»; un segundo clic con la versión vencida responde `CONFLICTO_VERSION`.
- **CA-01.13** Dado el catálogo normativo de la demostración, cuando la Jefatura agrega «Conducta de mercado» (Semestral), entonces nace una actividad normativa sin unidad en jun y dic con 200 h para su responsable; «Plan de recuperación» (Según calendario SEPS) nace sin meses; volver a agregar una que ya está en el plan no la repite.
- **CA-01.14** Dado un plan aprobado, cuando la Jefatura pide un cambio, entonces se aplica en el acto y el historial lo registra con su motivo; cuando lo pide un Auditor, queda pendiente, la actividad no se puede cambiar de nuevo (`CAMBIO_PENDIENTE`) y quien lo pidió no puede aprobarlo.
- **CA-01.15** Dado un cambio pendiente, cuando la Jefatura lo rechaza con un motivo, entonces la actividad queda como estaba (o, si era un alta, desaparece) y la solicitud conserva el motivo; al anular la aprobación del plan, las pendientes se rechazan solas.
- **CA-01.16** Dada una actividad planificada, cuando un Auditor la inicia con el programa, el área y la declaración de independencia, entonces queda por aprobar hasta que la Jefatura apruebe o devuelva el programa; con «posible conflicto» no se puede iniciar. Al cerrarla con las horas reales pasa a ejecutada y se puede reabrir.
- **CA-01.17** Dado un plan con 5 trabajos de los que 1 se ejecutó, entonces el indicador de cumplimiento es 20 % y no cumple su meta; los indicadores que necesitan informes u hallazgos muestran «sin dato» con su motivo.
- **CA-01.18** El historial del plan se descarga en CSV sin que una celda que empieza con `=`, `+`, `-` o `@` se ejecute como fórmula.
- **CA-01.5** Cuando se cambia la escala a 3×3, entonces el mapa de calor tiene 3×3 celdas y las calificaciones de 4 o 5 se muestran como 3.

### F-04 · Informe

- **CA-04.1** Dado un informe en revisión con un papel sin visto bueno, cuando la Jefatura intenta emitir, entonces recibe `INFORME_NO_LISTO` con `missing` = [papeles, reunión de cierre].
- **CA-04.2** Dado que todo está completo, cuando se emite, entonces:
  - cada responsable recibe un correo (bandeja de salida);
  - se crean las distribuciones para Gerencia y el órgano aprobador;
  - se crea la encuesta;
  - los hallazgos quedan en `esperando_respuesta`.
- **CA-04.3** Dado un informe emitido donde un responsable ya envió su plan, cuando se intenta revertir la emisión, entonces responde `INFORME_CON_ACTIVIDAD`.
- **CA-04.4** Dado un archivo que se sube como papel de trabajo, entonces se guarda en el NAS con su huella SHA-256, otro con el mismo nombre no lo pisa, un tipo no permitido o un archivo demasiado grande se rechaza sin dejar nada en el disco, y el nombre no puede sacarlo de su carpeta.
- **CA-04.5** Dado un informe, solo su dueño lo edita, lo elimina, lo envía a revisión y registra la reunión de cierre; quien lo preparó no lo devuelve ni lo emite (salvo la Jefatura sobre sus propios informes, que no tienen revisor superior) y nadie da el visto bueno al papel que subió.
- **CA-04.7** Dado un informe emitido, Gerencia y el órgano aprobador confirman su recepción (cada uno la suya, una sola vez); el equipo de auditoría y el auditado no. El auditado responde la encuesta de su área una sola vez y no la de otra; el equipo de auditoría ve solo el resultado agregado y anónimo.
- **CA-04.8** Dado un informe en borrador o devuelto, su dueño carga, edita y elimina hallazgos (código `<informe>-<n>`, entregable, historial y bitácora); otro auditor, la Jefatura que no es dueña y los demás roles no. Con el informe emitido solo se modifica un hallazgo que sigue esperando respuesta y se avisa al responsable; si ya actuó, responde `HALLAZGO_CON_ACTIVIDAD`.
- **CA-04.9** Dados los hallazgos, cada fila trae su alerta (sin plan, en plazo, por vencer, vencido, cerrado) calculada con la fecha de negocio, el filtro por alerta devuelve exactamente esa alerta y la exportación respeta filtros y alcance.
- **CA-05.1** Dado un informe emitido, solo el titular o suplente del área responde el hallazgo; acepta con un plan (acción, ejecutor y fecha posterior a hoy), discrepa o propone asumir el riesgo, y el hallazgo pasa a `plan_por_aprobar_auditor`, `discrepancia` o `riesgo_por_aprobar_gerencia`. Una respuesta ajena, repetida o fuera de estado se rechaza.
- **CA-05.2** Dada una fecha propuesta, si supera el plazo máximo del riesgo contado desde el día de la respuesta, el plan exige además a la Jefatura; el último día del plazo todavía cabe.
- **CA-05.3b** Dado un riesgo propuesto, solo la Gerencia lo aprueba o rechaza (ningún auditor, SoD-7); al aprobar queda `riesgo_asumido` (no `completado`) y solo entonces el órgano aprobador registra el acta, una vez; al rechazar exige el motivo y el hallazgo vuelve al área, que puede presentar un plan o proponer de nuevo.
- **CA-05.4** Dado un plan por aprobar, solo el auditor dueño lo aprueba o devuelve en el 1.er nivel y solo la Jefatura en el 2.º; si el dueño es la Jefatura aprueba una vez. Al aprobar, la fecha propuesta es la fecha compromiso; al devolver, el área ve la observación y su nueva respuesta reemplaza al plan.
- **CA-05.5** Dada una discrepancia, el auditor dueño mantiene el hallazgo (pasa a `plan_devuelto`) o acepta el descargo (`desestimado`, cerrado hoy).
- **CA-04.6** Dado un papel de trabajo, solo lo descarga el equipo de auditoría y cada descarga queda en la bitácora; Gerencia, el órgano aprobador, los auditados y el Administrador no lo obtienen.

### F-05 · Respuesta

- **CA-05.1** Dado un hallazgo de riesgo alto con plazo de 90 días, cuando el auditado propone una fecha a 200 días, entonces la respuesta trae `requiresChief: true`. Tras la aprobación del auditor, el estado es `plan_por_aprobar_jefatura`; tras la de la Jefatura, la fecha compromiso queda registrada.
- **CA-05.2** Un Auditor no puede aprobar el plan de un hallazgo que levantó otro (`VIOLACION_SEGREGACION`); tampoco el de uno de la Jefatura.
- **CA-05.3** Cuando el auditado propone asumir el riesgo y la Gerencia aprueba, entonces el estado es `riesgo_asumido`, aparece en la bandeja del órgano aprobador y no cuenta como "Completado" en los indicadores.

### F-06 · Cierre

- **CA-06.1** Dado un hallazgo de riesgo alto (de cualquier origen) con evidencias enviadas, cuando el Auditor valida, entonces el estado es `evidencia_por_aprobar_jefatura` y el auditor no puede aprobar el segundo nivel.
- **CA-06.2** Cuando se sube dos veces `politica.pdf`, entonces existen las versiones 1 y 2, ambas con SHA-256, y la descarga de cualquiera registra el acceso.
- **CA-06.6** Dado un hallazgo de riesgo medio o bajo con evidencias enviadas, el auditor dueño valida y queda `completado` (avance 100 %, cerrado hoy, entregable aprobado, sin verificación posterior). Si el dueño es la Jefatura, valida y cierra un hallazgo de riesgo alto sin segundo nivel.
- **CA-06.7** Dado un hallazgo de riesgo alto, tras la validación del auditor la Jefatura aprueba el cierre, quien valida y quien aprueba son personas distintas y se programa la verificación posterior a los días configurados; una devolución, en cualquier nivel, lo regresa al área con la observación.
- **CA-06.8** Dado un hallazgo completado, su dueño lo reabre con un motivo (vuelve a `en_curso` y se descarta la verificación programada) salvo que la verificación ya tenga resultado.
- **CA-06.9** Dado el detalle de un hallazgo, desde la lista se abre un panel lateral con sus secciones y acciones sin salir de la lista; la bitácora muestra cada movimiento con quién, cuándo y sus datos relevantes; el equipo de auditoría ve quién abrió cada evidencia (también las quitadas) y un botón a los papeles de trabajo del informe, y los demás roles no ven ni los accesos ni los papeles.
- **CA-06.4** Dado un hallazgo con el plan aprobado, solo el titular o suplente del área registra su avance (0 a 100), sube evidencias (archivos o enlaces de SharePoint), las envía a revisión (al menos una) y retira el envío mientras el auditor no revise; en revisión no se sube ni se quita.
- **CA-06.5** Dada una evidencia, abrirla (descarga o enlace) deja un registro en `accesos_evidencia` con quién y cuándo; solo la abren quienes ven el hallazgo.
- **CA-06.3** No se puede quitar una evidencia de un entregable aprobado (`EVIDENCIA_BLOQUEADA`).

### F-07 · Reprogramación

- **CA-07.1** Con 0 reprogramaciones previas aprueba el auditor; con 1, la Jefatura; con 2 o más, la Gerencia. Otro rol recibe 403.
- **CA-07.2** La fecha original se conserva después de N reprogramaciones.
- **CA-07.3** Una solicitud exige una fecha posterior a hoy y a la compromiso vigente y una justificación; solo puede haber una pendiente; una rechazada exige el motivo, no cuenta como reprogramación y deja la fecha como estaba. Si la dueña es la Jefatura, aprueba la 1.ª y la 2.ª y la Gerencia, desde la 3.ª.

### F-08 · Verificación

- **CA-08.1** Dado un hallazgo de riesgo alto cerrado hace 180 días, entonces aparece en la bandeja del auditor dueño. Si registra "Reincidente", se crea `<código>-R` vinculado y notificado.
- **CA-08.2** Dada una verificación posterior, solo la registra el auditor dueño y una sola vez; «confirmada» admite una nota y «reincidente» exige lo encontrado y crea el hallazgo `<código>-R` (riesgo alto, mismo informe y área, esperando respuesta, vinculado al original) con aviso al responsable; un hallazgo de riesgo medio o bajo no tiene verificación; un hallazgo con verificación registrada no se reabre.

### F-09 / F-10 · Cargos

- **CA-09.1** Cuando se cambia el responsable de un área con 3 hallazgos abiertos y 1 cerrado, entonces los 3 abiertos pasan a la nueva persona, el cerrado se queda con el anterior, se encola un aviso con la lista (sin enlace ni aceptación) y cada hallazgo reasignado registra el evento `titular_cambiado`.
- **CA-10.1** Durante una suplencia vigente, las alertas del cargo van al suplente con copia al titular. Al día siguiente del fin, vuelven solo al titular.

### Avisos y alertas (RF-70)

- **CA-14.1** Al emitir un informe, cada área con hallazgos recibe el aviso de su regla `informe_emitido` (con el cuerpo editado por la cooperativa, el HTML escapado, el enlace al informe y copia al auditor dueño); con una suplencia vigente va al suplente con copia al titular, y una regla deshabilitada no envía nada.
- **CA-14.2** Cuando un hallazgo, un informe o una solicitud de cambio pasa a esperar una decisión, la persona que debe tomarla recibe el aviso `solicitud_aprobacion` con el caso y el enlace.
- **CA-14.3** La pasada diaria avisa «sin plan» a los N días de la emisión, «por vencer» cuando faltan N días o menos, «vencido» y el escalamiento a los N días de vencido con copia a Gerencia y Jefatura; repetirla no reenvía lo ya avisado, y una reprogramación abre un aviso nuevo.
- **CA-14.5** Cada aviso por correo se repite en la campana de quienes tienen cuenta en SIGAUD (y solo si el correo salió, no si era un repetido); cada persona ve y marca solo las suyas, marcar una baja el contador, «marcar todas» lo deja en cero y la lista sigue mostrando las leídas. Sin sesión, `401`.
- **CA-14.6** La bandeja «Por aprobar» muestra a cada rol solo lo que le toca (por dueño, por rol o por cargo), un pendiente sale en cuanto se resuelve, nadie ve lo propio que no puede aprobar (SoD), va ordenada por urgencia y exige sesión (`401`); quien no tiene tareas recibe una lista vacía.
- **CA-14.7** El dashboard cuenta solo los hallazgos de informes emitidos y sus alertas coinciden con las de la lista de hallazgos; cada indicador trae su meta y su operador desde la configuración de indicadores (nunca fijos en el código) y su semáforo solo si tiene meta; el cumplimiento de fechas cuenta solo lo exigible (completado, o con la fecha ya cumplida), el PAAR se mide contra lo que ya debía estar terminado y no contra el año completo, los hallazgos que esperan una decisión interna salen con los días que llevan esperando, y la variación solo existe donde se puede reconstruir con las fechas guardadas; el filtro por origen reparte los totales sin perder ni repetir ninguno; la satisfacción no se publica con menos de 3 respuestas; el área auditada no lo ve (`403`) y sin sesión responde `401`.
- **CA-14.8** El reporte por informe solo existe para informes emitidos dentro del alcance de quien lo pide (un borrador responde `404`, también para Auditoría; el área auditada y el Administrador reciben `403`, sin sesión `401`); cada conclusión y recomendación cita la cifra o los códigos que la sustentan y, si ninguna regla se activa, el reporte lo dice sin inventar recomendaciones; la meta del cumplimiento sale de la configuración; el Excel es un libro válido con las hojas Resumen, Hallazgos y Por área y un dato que empiece por `=` se guarda como texto; el PDF es un documento A4 válido; cada descarga queda en la bitácora con quién la sacó y en qué formato, y un acceso negado no deja huella; el reporte nunca incluye la encuesta de satisfacción.
- **CA-14.9** El reporte de vencidos y escalamiento lo ven solo quienes tienen `tablero.ver` y cuenta únicamente hallazgos de informes emitidos dentro de su alcance; el nivel y el responsable de cada vencido salen de la regla de escalamiento de la cooperativa (cambiar los días de la regla cambia el nivel sin tocar el código); cada conclusión cita los códigos que la sustentan y cada recomendación sale de su regla. El resumen mensual del PAAR mide el avance contra lo que ya debía estar terminado al mes del corte, separa los trabajos del mes de los de los próximos dos meses, señala las solicitudes pendientes con su antigüedad y las unidades obligatorias sin trabajo ni justificación, y responde `404` ante un plan inexistente. En ambos, Excel y PDF se descargan, quedan en la bitácora con su tipo y un acceso negado no deja huella. El dashboard muestra a Auditoría y Jefatura los informes en proceso y a todos los acuses pendientes, y la Gerencia nunca recibe datos de informes sin emitir.
- **CA-14.10** El primer día de cada mes (y al arrancar, si falta) se guarda una fotografía de los seis indicadores en los tres alcances; una segunda toma no repite nada; una fotografía no se corrige ni se borra (ni con SQL directo) y la base rechaza un periodo, un alcance o unos conteos inválidos. El dashboard compara contra la última fotografía anterior a hoy y dice contra qué día (la del mismo día no cuenta), en puntos si es un porcentaje y con el sentido favorable o desfavorable según el indicador; con el filtro por origen compara con la fotografía de ese origen; los hallazgos abiertos siguen comparándose con hace 30 días.
- **CA-14.11** En «Por aprobar», emitir o devolver un informe, dar el acuse y aprobar o rechazar una solicitud de cambio al PAAR se hacen en un modal sin salir de la bandeja; Emitir queda deshabilitado con el motivo mientras falten requisitos, quien no puede emitir lo ve explicado, y los pendientes de un hallazgo se revisan en su panel lateral, sin salir de la bandeja.
- **CA-14.12** La vista de hallazgos del dashboard la ven solo quienes tienen `tablero.ver` (el área auditada recibe `403`); los días para responder, los plazos de cierre y la meta salen de la configuración y cambian con ella; cada cifra por área o por riesgo trae su cantidad de casos y, con menos de 3, se marca como muestra insuficiente y no genera conclusiones; las conclusiones citan el dato que las sustenta.
- **CA-14.13** El resumen personal de la bandeja muestra al auditor solo los hallazgos que levantó y al área auditada solo los de sus cargos (con los días que faltan, quién decidiría la siguiente reprogramación y su cumplimiento histórico exigible); la Gerencia, el órgano y el Administrador no reciben resumen y nadie ve datos de otra persona.
- **CA-14.14** No existe la pantalla «Por aprobar» ni «Mis pendientes»: sus enlaces llevan al inicio; cada pendiente aparece arriba de PAAR, Informes o Hallazgos según lo que se decide, con su botón (modal o panel lateral) o su enlace; el menú muestra un contador por opción con la cantidad de pendientes de esa pantalla; Gerencia y el órgano aprobador ven Informes (los emitidos) para dar su acuse, sin poder crearlos; y la pantalla de inicio es el Dashboard (o Mis hallazgos para el área auditada).
- **CA-14.4** El resumen del lunes llega a cada área una sola vez por día, con sus hallazgos abiertos y el estado de su plazo.

### F-13 · Configuración

- **CA-13.1** Los umbrales repetidos o mayores a n² responden `NIVELES_RIESGO_INVALIDOS`.
- **CA-13.2** Quitar a un integrante del equipo con horas responde `INTEGRANTE_CON_HORAS`. Agregar a "A3" crea una columna de horas en el formulario de actividad, en la carga por persona y en la plantilla CSV.
- **CA-13.3** Renombrar el rol `organo_aprobador` a "Comité de Auditoría" cambia el texto en el ingreso, en la barra superior y en el flujo del PAAR, sin cambiar los permisos.
- **CA-13.4** Cada cambio de configuración genera `configuracion.actualizada` con el antes y el después.

### Seguridad (transversal)

- **CA-S.1** Matriz automatizada: para cada endpoint y cada rol, el resultado coincide con `permisos.ts` (prueba generada).
- **CA-S.2** El auditado no puede ver hallazgos de otro cargo ni de informes no emitidos (404).
- **CA-S.3** Las peticiones de cambio sin `X-CSRF-Token` → 403.
- **CA-S.4** `UPDATE bitacora` desde la conexión de la aplicación → error de la base.
- **CA-S.5** Subir `factura.pdf.exe` o un EICAR → `TIPO_ARCHIVO_NO_PERMITIDO`.
- **CA-S.6** El Administrador no accede a `/hallazgos`, `/informes`, `/planes` ni `/archivos` de evidencias.

## 4. Integración continua

```
lint → typecheck → unit → integration (PostgreSQL 15 y 17 en contenedor de la CI) → build → e2e (Playwright) → npm audit
```

- La CI usa contenedores solo para levantar PostgreSQL. El producto no los necesita.
- Una PR no se fusiona con pruebas fallidas, cobertura menor a la meta en `dominio/` ni accesibilidad con errores (axe).
- En una versión candidata se agregan: pruebas de instalación en VM, actualización desde la versión anterior y k6.

## 5. Definición de terminado (DoD)

Una tarea está terminada cuando:

1. cumple sus criterios de aceptación;
2. tiene pruebas en el nivel que corresponde y pasan;
3. el lint y el typecheck están limpios;
4. los textos están en `es.json`;
5. los documentos (`04`, `05`, `11` y `12` si aplica) están actualizados;
6. otra persona la revisó;
7. funciona en escritorio y en celular, si tiene interfaz.
