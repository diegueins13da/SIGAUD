# 13 · Vocabulario y reglas de nombres

Todo el proyecto se escribe en **español** (ADR-020): variables, constantes, funciones, clases, archivos, tablas, columnas, valores de enums, rutas y campos de la API, claves de permisos y de roles, códigos de error, comentarios, documentación y mensajes internos. Este documento es la referencia única de los nombres. Si un término nuevo no está aquí, agréguelo en el mismo cambio.

## 1. Reglas

1. **Español, sin tildes ni ñ en los identificadores.** `anio` en lugar de `año`, `tamano` en lugar de `tamaño`, `contrasena`, `configuracion`. Los textos para el usuario sí llevan tildes.
2. **Nombres completos y descriptivos.** Nada de `cfg`, `usr`, `tmp`, `data`, `item`, `res`, `req`. Use `configuracion`, `usuario`, `datosTemporales`, `resultado`, `solicitud`.
3. **Mayúsculas y minúsculas** (convenciones de TypeScript):

   | Elemento | Convención | Ejemplo |
   |---|---|---|
   | Variables, funciones, propiedades, parámetros | `camelCase` | `calcularNivelRiesgo`, `fechaCompromiso` |
   | Clases, tipos, interfaces, componentes | `PascalCase` | `HallazgosServicio`, `FormularioRespuesta` |
   | Constantes de módulo | `MAYUSCULAS_CON_GUION_BAJO` | `TAMANO_MAXIMO_SUBIDA_MB` |
   | Archivos y carpetas | `kebab-case` | `hallazgo.estado.ts`, `plan-accion.servicio.ts` |
   | Tablas y columnas | `snake_case`, tablas en plural | `entregables_hallazgo.validado_en` |
   | Valores de enums | `snake_case` en minúscula | `plan_por_aprobar_auditor` |
   | Rutas de la API | `kebab-case` | `/solicitudes-cambio/:id/aprobar` |
   | Campos JSON de la API | `camelCase` | `fechaPropuesta` |
   | Permisos | `recurso.accion` | `plan_accion.aprobar` |
   | Códigos de error | `MAYUSCULAS_CON_GUION_BAJO` | `INFORME_NO_LISTO` |
   | Variables de entorno | `SIGAUD_` + mayúsculas | `SIGAUD_PUERTO` |

4. **Sufijos de archivo:** `.modulo.ts`, `.controlador.ts`, `.servicio.ts`, `.repositorio.ts`, `.estado.ts` (máquinas de estado), `.eventos.ts`, `.prueba.ts` (pruebas unitarias), `.prueba-integracion.ts` (con base de datos real).
5. **Se conservan en inglés solo los nombres que imponen el lenguaje, el framework o las dependencias:** palabras reservadas, decoradores (`@Controller`, `@Get`, `@Injectable`), métodos de librerías (`prisma.hallazgo.findMany`, `describe`, `expect`), nombres de configuración de herramientas (`tsconfig.json`, `package.json`, `schema.prisma`, `migration.sql`) y nombres propios (Prisma, NestJS, PostgreSQL, SharePoint, NAS, SHA-256, TOTP, LDAP). Los scripts estándar de npm (`dev`, `build`, `test`, `lint`, `typecheck`) se conservan porque los esperan las herramientas.
6. **Comentarios y mensajes** en español, y explican el propósito o la razón, no repiten el código. Los mensajes de error de la API son códigos estables (ver §6); el mensaje descriptivo interno también va en español.
7. **Abreviaturas:** solo las siglas del dominio (PAAR, NAS, RUC, SEPS, INF, INT, SHA-256, SMTP). Todo lo demás se escribe completo.

## 2. Roles

| Clave | Nombre por defecto |
|---|---|
| `auditor` | Auditor |
| `jefatura_auditoria` | Auditoría Interna (Jefatura) |
| `auditado` | Auditado |
| `gerencia` | Gerencia General |
| `organo_aprobador` | Consejo de Vigilancia (órgano aprobador) |
| `administrador` | Administrador |
| `personalizado_<n>` | Roles adicionales creados por la cooperativa |

## 3. Valores de enums

| Concepto | Valores |
|---|---|
| Origen de autenticación | `local`, `ldap`, `entra` |
| Color de nivel de riesgo | `verde`, `amarillo`, `naranja`, `rojo`, `morado`, `azul` |
| Eje de la escala de riesgo | `impacto`, `probabilidad` |
| Tipo de indicador | `automatico`, `manual` |
| Indicadores automáticos | `cumplimiento`, `cobertura`, `normativas_a_tiempo`, `informes_30_dias`, `recomendaciones_en_plazo`, `desviacion_horas` (los manuales: `personalizado_<n>`) |
| Reglas de alerta | `informe_emitido`, `sin_plan_despues_de`, `por_vencer`, `vencido`, `escalamiento_vencido`, `cambio_titular`, `solicitud_aprobacion`, `resumen_semanal` |
| Decisión de revisión de accesos | `mantener`, `revocar` |
| Estado del plan | `borrador`, `aprobado`, `enviado` |
| Tipo de actividad | `basada_en_riesgo`, `normativa`, `continua` |
| Estado de la actividad | `planificada`, `inicio_por_aprobar`, `en_ejecucion`, `reprogramada`, `ejecutada`, `cancelada` |
| Tipo de solicitud de cambio | `agregar`, `modificar`, `reprogramar`, `cancelar` |
| Estado de la solicitud de cambio | `pendiente`, `aprobada`, `rechazada`, `aplicada` |
| Tipo de importación | `plan_completo`, `actividades_plan` |
| Origen del informe | `INF` (Auditoría Informática), `INT` (Auditoría Interna) |
| Estado del informe | `borrador`, `en_revision`, `devuelto`, `emitido` |
| Tipo de archivo adjunto | `nas`, `sharepoint` |
| Destinatario de distribución | `gerencia`, `organo_aprobador` |
| Estado del informe trimestral | `borrador`, `enviado`, `conocido` |
| Riesgo del hallazgo | `alto`, `medio`, `bajo` |
| Estado del hallazgo | `esperando_respuesta`, `plan_por_aprobar_auditor`, `plan_por_aprobar_jefatura`, `plan_devuelto`, `discrepancia`, `riesgo_por_aprobar_gerencia`, `en_curso`, `evidencia_por_validar_auditor`, `evidencia_por_aprobar_jefatura`, `completado`, `riesgo_asumido`, `desestimado` |
| Estado del entregable | `en_preparacion`, `enviado`, `devuelto`, `pendiente_jefatura`, `aprobado` |
| Postura del auditado | `acepta`, `discrepa`, `asume_riesgo` |
| Estado del plan de acción | `pendiente_auditor`, `pendiente_jefatura`, `aprobado`, `devuelto`, `discrepancia_abierta`, `discrepancia_aceptada`, `reemplazado` |
| Estado del riesgo asumido | `pendiente_gerencia`, `aprobado`, `rechazado`, `conocido` |
| Nivel de reprogramación | `auditor`, `jefatura`, `gerencia` |
| Estado de la reprogramación | `pendiente`, `aprobada`, `rechazada` |
| Resultado de la verificación posterior | `confirmada`, `reincidente` |
| Almacenamiento de archivos | `nas`, `bd` |
| Estado del mensaje de salida | `pendiente`, `enviado`, `fallido` |

## 4. Permisos

| Clave | Antes |
|---|---|
| `tablero.ver`, `informe.ver`, `hallazgo.ver` | `dashboard.view`, `report.view`, `finding.view` |
| `plan.ver`, `plan.crear`, `plan.editar_borrador`, `plan.editar_matriz`, `plan.eliminar_borrador` | `plan.view`, `plan.create`, `plan.edit_draft`, `plan.edit_matrix`, `plan.delete_draft` |
| `plan.aprobar`, `plan.anular_aprobacion`, `plan.registrar_envio` | `plan.approve`, `plan.unapprove`, `plan.register_submission` |
| `plan.solicitar_cambio`, `plan.resolver_cambio` | `plan.request_change`, `plan.resolve_change` |
| `actividad.iniciar`, `actividad.cerrar`, `actividad.aprobar_programa` | `activity.start`, `activity.close`, `activity.approve_program` |
| `informe.crear`, `informe.editar_borrador`, `informe.eliminar_borrador` | `report.create`, `report.edit_draft`, `report.delete_draft` |
| `informe.enviar_revision`, `informe.retirar`, `informe.emitir`, `informe.devolver`, `informe.revertir_emision` | `report.submit_review`, `report.retract`, `report.issue`, `report.return`, `report.revert_issue` |
| `informe.registrar_reunion_cierre`, `informe.dar_acuse` | `report.register_closing_meeting`, `report.acknowledge` |
| `papel_trabajo.subir`, `papel_trabajo.quitar`, `papel_trabajo.revisar` | `workpaper.upload`, `workpaper.remove`, `workpaper.review` |
| `hallazgo.crear`, `hallazgo.editar`, `hallazgo.eliminar`, `hallazgo.responder`, `hallazgo.reabrir` | `finding.create`, `finding.edit`, `finding.delete`, `finding.respond`, `finding.reopen` |
| `plan_accion.aprobar`, `plan_accion.aprobar_fuera_de_plazo` | `action_plan.approve`, `action_plan.approve_out_of_term` |
| `riesgo_asumido.aprobar`, `riesgo_asumido.tomar_conocimiento` | `risk_acceptance.approve`, `risk_acceptance.acknowledge` |
| `avance.actualizar`, `evidencia.subir`, `evidencia.enviar`, `evidencia.validar`, `evidencia.aprobar_cierre` | `progress.update`, `evidence.upload`, `evidence.submit`, `evidence.validate`, `evidence.approve_closure` |
| `reprogramacion.solicitar`, `reprogramacion.aprobar` | `reschedule.request`, `reschedule.approve` |
| `verificacion.registrar` | `follow_up.register` |
| `trimestral.enviar`, `trimestral.tomar_conocimiento` | `quarterly.send`, `quarterly.acknowledge` |
| `encuesta.responder` | `survey.answer` |
| `revision_acceso.certificar` | `access_review.certify` |
| `configuracion_auditoria.administrar` | `audit_config.manage` |
| `sistema.administrar`, `bitacora_sistema.ver` | `system.manage`, `system_log.view` |

## 5. Entidades (glosario)

| Término de negocio | Clase de Prisma | Tabla |
|---|---|---|
| Cooperativa (datos de la instalación) | `Organizacion` | `organizacion` |
| Parámetros de auditoría | `ConfiguracionAuditoria` | `configuracion_auditoria` |
| Punto de la escala de riesgo | `PuntoEscalaRiesgo` | `puntos_escala_riesgo` |
| Nivel de riesgo (de la matriz) | `NivelRiesgo` | `niveles_riesgo` |
| Integrante del equipo de auditoría | `IntegranteEquipoAuditoria` | `integrantes_equipo_auditoria` |
| Actividad normativa (catálogo) | `ActividadNormativa` | `actividades_normativas` |
| Definición de indicador | `DefinicionIndicador` | `definiciones_indicador` |
| Regla de alerta | `ReglaAlerta` | `reglas_alerta` |
| Configuración del sistema | `ConfiguracionSistema` | `configuracion_sistema` |
| Usuario | `Usuario` | `usuarios` |
| Rol | `Rol` | `roles` |
| Rol del usuario | `RolUsuario` | `roles_usuario` |
| Secreto del doble factor | `SecretoDobleFactor` | `secretos_doble_factor` |
| Sesión | `Sesion` | `sesiones` |
| Revisión de accesos | `RevisionAcceso` | `revisiones_acceso` |
| Detalle de la revisión de accesos | `DetalleRevisionAcceso` | `detalles_revision_acceso` |
| Cargo (área responsable) | `Cargo` | `cargos` |
| Titular de un cargo | `TitularCargo` | `titulares_cargo` |
| Suplencia | `Suplencia` | `suplencias` |
| Área sugerida del catálogo | `AreaSugerida` | `areas_sugeridas` |
| PAAR | `PlanAuditoria` | `planes_auditoria` |
| Capacidad del plan | `CapacidadPlan` | `capacidad_plan` |
| Horas adicionales del plan | `HorasAdicionalesPlan` | `horas_adicionales_plan` |
| Unidad auditable | `UnidadAuditable` | `unidades_auditables` |
| Actividad del PAAR | `ActividadPlan` | `actividades_plan` |
| Horas por integrante en una actividad | `HorasActividad` | `horas_actividad` |
| Inicio formal de una actividad | `InicioActividad` | `inicios_actividad` |
| Solicitud de cambio al PAAR | `SolicitudCambioPlan` | `solicitudes_cambio_plan` |
| Historial de cambios del PAAR | `CambioPlan` | `historial_cambios_plan` |
| Valor de un indicador manual | `ValorIndicadorPlan` | `valores_indicador_plan` |
| Informe de auditoría | `InformeAuditoria` | `informes_auditoria` |
| Papel de trabajo | `PapelTrabajo` | `papeles_trabajo` |
| Reunión de cierre | `ReunionCierre` | `reuniones_cierre` |
| Distribución del informe | `DistribucionInforme` | `distribuciones_informe` |
| Encuesta de satisfacción | `Encuesta` | `encuestas` |
| Informe trimestral | `InformeTrimestral` | `informes_trimestrales` |
| Hallazgo | `Hallazgo` | `hallazgos` |
| Entregable esperado | `EntregableHallazgo` | `entregables_hallazgo` |
| Evidencia | `Evidencia` | `evidencias` |
| Acceso a una evidencia | `AccesoEvidencia` | `accesos_evidencia` |
| Plan de acción | `PlanAccion` | `planes_accion` |
| Riesgo asumido | `RiesgoAsumido` | `riesgos_asumidos` |
| Reprogramación | `Reprogramacion` | `reprogramaciones` |
| Verificación posterior | `VerificacionPosterior` | `verificaciones_posteriores` |
| Historial del hallazgo | `EventoHallazgo` | `eventos_hallazgo` |
| Archivo | `Archivo` | `archivos` |
| Notificación | `Notificacion` | `notificaciones` |
| Mensaje de correo en la bandeja de salida | `MensajeSalida` | `mensajes_salida` |
| Importación | `Importacion` | `importaciones` |
| Bitácora del sistema | `Bitacora` | `bitacora` |

Columnas comunes: `creado_en`, `actualizado_en`, `creado_por`, `actualizado_por`, `eliminado_en`, `version`.

## 6. Códigos de error

| Código | Estado HTTP | Antes |
|---|---|---|
| `ERROR_VALIDACION` | 400 | `VALIDATION_ERROR` |
| `CREDENCIALES_INVALIDAS`, `DOBLE_FACTOR_REQUERIDO`, `CODIGO_DOBLE_FACTOR_INVALIDO` | 401 | — |
| `REAUTENTICACION_REQUERIDA` | 403 | — |
| `CUENTA_BLOQUEADA` | 423 | — |
| `CONTRASENA_DEBIL`, `TOKEN_RECUPERACION_INVALIDO` | 422 | — |
| `NO_AUTENTICADO` | 401 | `UNAUTHENTICATED` |
| `PROHIBIDO`, `VIOLACION_SEGREGACION`, `CSRF_INVALIDO` | 403 | `FORBIDDEN`, `SOD_VIOLATION`, `CSRF_INVALID` |
| `NO_ENCONTRADO` | 404 | `NOT_FOUND` |
| `TRANSICION_INVALIDA`, `CONFLICTO_VERSION`, `DUPLICADO` | 409 | `INVALID_TRANSITION`, `VERSION_CONFLICT`, `DUPLICATE` |
| `LIMITE_EXCEDIDO` | 429 | `RATE_LIMITED` |
| `ERROR_INTERNO` | 500 | `INTERNAL_ERROR` |
| `NO_INSTALADO`, `ACTUALIZACION_REQUERIDA` | 503 | `NOT_INSTALLED`, `UPGRADE_REQUIRED` |
| `TOKEN_INSTALACION_INVALIDO` | 401 | — |
| `INSTALACION_BLOQUEADA`, `INSTALACION_INCOMPLETA`, `INSTALACION_EN_CURSO` | 409 | — |
| `BASE_DATOS_EN_USO` (solo en el progreso de la instalación) | 422 | — |
| `PLAN_VACIO` | 422 | `PLAN_EMPTY` |
| `COBERTURA_RIESGO_INCOMPLETA` | 422 | — |
| `PLAN_BLOQUEADO` | 422 | `PLAN_LOCKED` |
| `PLAN_ANIO_EXISTE` | 422 | `PLAN_YEAR_EXISTS` |
| `ACTA_REQUERIDA` | 422 | `MINUTES_REQUIRED` |
| `MOTIVO_REQUERIDO` | 422 | `REASON_REQUIRED` |
| `INDEPENDENCIA_NO_DECLARADA` | 422 | `INDEPENDENCE_NOT_DECLARED` |
| `INFORME_NO_LISTO` | 422 | `REPORT_NOT_READY` |
| `INFORME_CON_ACTIVIDAD` | 422 | `REPORT_HAS_ACTIVITY` |
| `PAPEL_YA_REVISADO` | 422 | `WORKPAPER_REVIEWED` |
| `PLAZO_EXCEDIDO` | 422 | `PLAN_TERM_EXCEEDED` |
| `FECHA_NO_FUTURA` | 422 | `DATE_NOT_FUTURE` |
| `EVIDENCIA_REQUERIDA` | 422 | `EVIDENCE_REQUIRED` |
| `EVIDENCIA_BLOQUEADA` | 422 | `EVIDENCE_LOCKED` |
| `REPROGRAMACION_PENDIENTE` | 422 | `RESCHEDULE_PENDING` |
| `INTEGRANTE_CON_HORAS` | 422 | `MEMBER_HAS_HOURS` |
| `CARGO_CON_HALLAZGOS` | 422 | `POSITION_HAS_FINDINGS` |
| `PERSONA_SIN_CUENTA_ACTIVA` | 422 | `PERSON_WITHOUT_ACTIVE_ACCOUNT` |
| `ROL_AUDITADO_DERIVADO` | 422 | `AUDITEE_ROLE_DERIVED` |
| `SIN_AREA_DE_PERTENENCIA` | 422 | `NO_HOME_AREA` |
| `CARGO_CON_TITULAR` | 422 | `POSITION_HAS_HOLDER` |
| `CONTENIDO_NO_COINCIDE` | 422 | `CONTENT_MISMATCH` |
| `NIVELES_RIESGO_INVALIDOS` | 422 | `RISK_LEVELS_INVALID` |
| `UN_ROL_POR_PERSONA` | 422 | `ONE_ROLE_PER_PERSON` |
| `TIPO_ARCHIVO_NO_PERMITIDO`, `ARCHIVO_MUY_GRANDE`, `DOMINIO_URL_NO_PERMITIDO` | 422 | `FILE_TYPE_NOT_ALLOWED`, `FILE_TOO_LARGE`, `URL_DOMAIN_NOT_ALLOWED` |

## 7. Configuración y variables de entorno

| Nombre | Antes |
|---|---|
| Archivo `sigaud.configuracion.json` | `sigaud.config.json` |
| Archivo `instalacion.bloqueo` | `install.lock` |
| Archivo `instalacion.token`, cabecera `X-Token-Instalacion` | — |
| Campo `baseDatos.urlMigraciones` de `sigaud.configuracion.json` | — |
| `SIGAUD_DIRECTORIO_MIGRACIONES` | — |
| Roles de PostgreSQL `sigaud_propietario`, `sigaud_aplicacion` | — |
| `SIGAUD_PUERTO`, `SIGAUD_ANFITRION`, `SIGAUD_DIRECTORIO_DATOS`, `SIGAUD_URL_BASE_DATOS`, `SIGAUD_NIVEL_REGISTRO`, `SIGAUD_ZONA_HORARIA` | `SIGAUD_PORT`, `SIGAUD_HOST`, `SIGAUD_DATA_DIR`, `SIGAUD_DATABASE_URL`, `SIGAUD_LOG_LEVEL`, `SIGAUD_TIMEZONE` |
| `SIGAUD_PRUEBAS_URL_ADMINISTRACION_BD` | `SIGAUD_TEST_DATABASE_ADMIN_URL` |
| `SIGAUD_CLAVE_MAESTRA`, `SIGAUD_URL_PUBLICA`, `SIGAUD_ORIGENES_PERMITIDOS`, `SIGAUD_COOKIES_SEGURAS`, `SIGAUD_CONFIAR_EN_PROXY` | — |
| `SIGAUD_DIRECTORIO_INTERFAZ`, campo `directorioInterfaz` de `sigaud.configuracion.json` | — |
| `URL_BASE_DATOS`, `URL_BASE_DATOS_SOMBRA` (Prisma) | `DATABASE_URL`, `SHADOW_DATABASE_URL` |
| Ruta `/salud` | `/health` |
| Ruta `/instalacion` | `/install` |
| Carpeta `modulos/` (backend) y `caracteristicas/` (interfaz) | `modules/`, `features/` |

## 8. Scripts de npm propios

| Script | Antes |
|---|---|
| `bd:desarrollo:iniciar`, `bd:desarrollo:detener`, `bd:desarrollo:estado` | `db:dev:start`, `db:dev:stop`, `db:dev:status` |
| `bd:migrar:desarrollo`, `bd:migrar:aplicar` | `db:migrate:dev`, `db:migrate:deploy` |
| `bd:generar` | `db:generate` |
| `bd:sembrar:demo` | `db:seed:demo` |

## 9. Clases, servicios y carpetas del código

| Nombre | Antes |
|---|---|
| `BitacoraServicio`, `BandejaSalidaServicio` | `AuditLogService`, `OutboxService` |
| `ConfiguracionAuditoriaServicio`, `AlmacenamientoServicio` | `AuditConfigService`, `StorageService` |
| `GuardiaPermisos`, `@RequierePermiso`, `TuberiaZod` | `PermissionsGuard`, `@RequirePermission`, `ZodPipe` |
| `ErrorDeNegocio`, `ErrorProhibido`, `ErrorNoEncontrado`, `ErrorDeConflicto` | `BusinessError`, `ForbiddenError`, `NotFoundError`, `ConflictError` |
| `Actor`, `Reloj`, `Resultado<T, E>` | `Actor`, `Clock`, `Result<T, E>` |
| Carpetas `dominio/`, `modulos/`, `trabajos/`, `comun/`, `configuracion/`, `salud/`, `soporte-pruebas/` | `domain/`, `modules/`, `jobs/`, `common/`, `config/`, `health/`, `test-support/` |
| Trabajos: `correo.despachar`, `alertas.diarias`, `alertas.resumen_semanal`, `suplencias.vencer`, `seguimiento.programar`, `trimestral.generar`, `acuses.recordar`, `respaldo.base_datos`, `archivos.integridad` | `mail.dispatch`, `alerts.daily`, `alerts.weekly_digest`, `substitutions.expire`, `followup.schedule`, `quarterly.generate`, `acknowledgements.remind`, `backup.database`, `files.integrity` |
| Eventos de dominio: `informe.emitido`, … | `report.issued`, … |
| `PrismaServicio`, `ClienteBaseDatos`, `BaseDatosModulo` | — |
| `FiltroExcepciones`, `ErrorAplicacion` y sus subclases, `TuberiaZod`, `@Publico` | — |
| `TrabajosServicio`, `DespachoCorreoServicio`, `TransporteCorreo`, `ErrorSmtpNoConfigurado` | — |
| `@Publico`, `@SoloAutenticado`, `@RequierePermiso`, `@RequiereReautenticacion`, `@SinTokenCsrf` | — |
| `SesionesServicio`, `AutenticacionServicio`, `DobleFactorServicio`, `ContrasenasServicio`, `RecuperacionContrasenaServicio`, `CifradoServicio`, `LimitadorPeticiones` | — |
| `GuardiaCsrf`, `GuardiaLimitePeticiones` | — |
| Módulo `capacidad-plan.ts`: `calcularCapacidad`, `calcularCarga`, `redondearADecena`, `DESTINOS_HORAS` y destinos `basada_en_riesgo`, `normativa`, `continua`, `solicitud_direccion`, `seguimiento`, `informes` | — |
| `PlanesServicio`, `UnidadesServicio`, `PlanesAnalisisServicio`, `HistorialPlanServicio`, `PlanesRepositorio` | `PlansService`, `UnitsService`, `PlansAnalysisService`, `PlanHistoryService` |
| Dominio `dominio/plan.ts`: `puedeEditarse`, `puedeEliminarse`, `puedeAprobarse`, `puedeAnularse`, `puedeRegistrarseEnvio`, `fechaLimiteDeEnvio`, `envioFueraDePlazo` | — |
| Acciones de bitácora `plan.creado`, `plan.actualizado`, `plan.eliminado`, `plan.aprobado`, `plan.aprobacion_anulada`, `plan.enviado`, `plan.horas_adicionales_actualizadas`, `unidad.creada`, `unidad.modificada`, `unidad.eliminada` | — |
| Columna `justificacion_sin_trabajo` (`justificacionSinTrabajo`) | — |
| Código de error `UNIDAD_CON_ACTIVIDADES` | — |
| Reglas `evaluarCobertura`, `evaluarOrden`, `ordenSugerido`, `nivelesObligatorios`, `puntajeDeRiesgo` y tipos `ResultadoCobertura`, `AdvertenciaDeOrden`, `UnidadEnElRanking` | — |
| Parámetro `niveles_cobertura_obligatoria` (`nivelesCoberturaObligatoria`) | — |
| Tipo de actividad `solicitud_direccion` y columnas `solicitada_por`, `fecha_solicitud` | — |
| Código de error `COBERTURA_RIESGO_INCOMPLETA` (422, pendiente de implementar con T-408) | — |
| `ConfiguracionModulo`, `ConfiguracionAuditoriaServicio`, `ConfiguracionAuditoriaControlador` | `ConfigModule`, `AuditConfigService`, `AuditConfigController` |
| Acción de bitácora `configuracion.actualizada` (entidades `organizacion`, `integrantes_equipo_auditoria`, `escala_riesgo`, `niveles_riesgo`, `actividades_normativas`, `definiciones_indicador`, `configuracion_auditoria`) | `config.updated` |
| Esquemas compartidos `esquemaActualizarOrganizacion`, `esquemaSubirLogo`, `esquemaCrearIntegrante`, `esquemaActualizarEscala`, `esquemaActualizarNiveles`, `esquemaActualizarAprobacion`, `esquemaRespuestaConfiguracionAuditoria` | — |
| Cambios y ejecución: `SolicitudesCambioServicio`, `EjecucionServicio`, `IndicadoresServicio` (`modulos/planes/`); reglas puras `puedeIniciarse`, `puedeAprobarsePrograma`, `puedeCerrarse`, `puedeRevertirseInicio`, `puedeReabrirse`, `estadoTrasIniciar` (`dominio/ejecucion.ts`); `ACTIVIDAD_VIGENTE`; rutas `solicitudes-cambio`, `cambios`, `indicadores`, `iniciar`, `iniciar/aprobar`, `iniciar/devolver`, `cerrar`, `revertir-inicio`, `reabrir`, `/cargos`; códigos `CAMBIO_PENDIENTE`, `ACTIVIDAD_CERRADA`, campo `SIN_CAMBIOS`, `SIN_MESES`, `secuencia` | — |
| Periodos del cronograma: `analizarPeriodo` (texto → `{meses, reconocido}`), `describirMeses`, `normalizarMeses`, `nombreCortoDelMes`, `MESES_DEL_ANIO` (`periodos.ts`) | — |
| Reglas de la actividad: `camposInvalidosDeActividad`, `codigoParaActividad` (`dominio/actividad.ts`); campos `actividadNormativaId`, `solicitadaPor`, `fechaSolicitud`; códigos de campo `REQUERIDO`, `NO_EXISTE`, `REPETIDO`, `NO_APLICA` | — |
| Reglas `validarEscala`, `validarNiveles`, `nivelDePuntaje`, `puntajeMaximo` y códigos de problema (`UMBRAL_REPETIDO`, `UMBRAL_FUERA_DE_RANGO`, `FALTA_UMBRAL_INICIAL`, `NOMBRE_REPETIDO`, `SIN_NIVELES`, `TAMANO_NO_SOPORTADO`, `PUNTOS_IMPACTO_INCOMPLETOS`, `PUNTOS_PROBABILIDAD_INCOMPLETOS`) | — |
| `AlcanceDatosServicio`, `HallazgosRepositorio`, `InformesRepositorio`, `PlanesRepositorio`, `@ActorActual` | — |
| `InstaladorModulo`, `InstaladorServicio`, `InstaladorControlador`, `EstadoInstalacion`, `TokenInstalacionServicio`, `GuardiaTokenInstalacion`, `@SinTokenInstalacion`, `ControlReinicio` | — |
| `aplicarMigraciones`, `prepararBaseDatos`, `probarConexion`, `comprobarRequisitos`, `escribirConfiguracionFinal`, `cargarConfiguracionPorDefecto` | — |
| Acciones de bitácora `instalacion.organizacion_configurada`, `instalacion.administrador_creado`, `instalacion.jefatura_creada`, `instalacion.finalizada` | — |

## 10. Interfaz (`packages/ui` y `apps/web`)

| Nombre | Antes |
|---|---|
| Componentes: `Boton`, `BotonIcono`, `Sugerencia`, `Pildora`, `Tarjeta`, `Tabla`, `PanelLateral`, `Modal`, `DialogoConfirmacion`, `AvisosProveedor` / `useAvisos`, `EstadoVacio`, `Pestanas`, `Pasos`, `CabeceraPagina`, `CampoTexto` | `Button`, `IconButton`, `Tooltip`, `Pill`, `Card`, `Table`, `Drawer`, `Modal`, `ConfirmDialog`, `Toast`, `EmptyState`, `Tabs`, `Stepper`, `PageHeader`, `TextField` |
| Propiedades: `variante` (`primario`, `secundario`, `exito`, `peligro`, `peligro-solido`), `tamano`, `icono`, `cargando`, `etiqueta`, `abierto`, `alCerrar`, `titulo`, `descripcion`, `tono` | `variant`, `size`, `icon`, `loading`, `label`, `open`, `onClose`, `title`, `description`, `tone` |
| Clases CSS con prefijo `sg-` y tokens `--brand-*`, `--estado-*`, `--riesgo-*` | — |
| Carpetas `autenticacion/`, `shell/`, `paginas/`, `i18n/`, `api/`, `soporte-pruebas/` | `auth/`, `shell/`, `pages/`, `i18n/`, `api/`, `test-support/` |
| Componente `MapaCalor` | `HeatMap` |
| Componente `CampoAreaTexto` | `TextArea` |
| `PaginaPaar`, `PaginaPlan`, `AccionesPlan`, `PestanaResumen`, `PestanaMatriz`, `PestanaRecursos`, `PanelPrioridad`, `EstadoPlan`, `useCambioPlan` | `PlansPage`, `PlanPage`, `PlanActions`, `*Tab`, `PriorityPanel` |
| `PaginaConfiguracion`, `PestanaCooperativa`, `PestanaEquipo`, `PestanaMetodologia`, `PestanaNormativas`, `PestanaAprobacion`, `CampoGuardable`, `useConfiguracion`, `useGuardarConfiguracion`, `textoDeFallo` | `ConfigPage`, `*Tab`, `AutosaveField` |
| Componentes `CampoSeleccion` y `CasillaVerificacion` | `SelectField`, `Checkbox` |
| `PaginaInstalacion`, `PasoBienvenida`, `PasoRequisitos`, `PasoBaseDatos`, `PasoInstalacion`, `PasoCooperativa`, `PasoCuenta`, `PasoOpcional`, `PasoListo`, `pasoParaRetomar`, `llamarAsistente`, `escucharProgreso` | `InstallPage`, `Step*`, `resumeStep` |
| Esquemas compartidos `esquemaRespuestaEstadoInstalacion`, `esquemaRespuestaPruebaBaseDatos`, `esquemaResultadoPrueba`, `esquemaRespuestaOpcional` | — |
| `SesionProveedor`, `useSesion`, `useSesionActiva`, `RutaProtegida`, `RequierePermiso`, `PaginaIngreso`, `Disposicion`, `BarraLateral`, `BarraSuperior`, `ErrorApi`, `solicitar`, `t()`, `mensajeDeError()` | `SessionProvider`, `useSession`, `ProtectedRoute`, `RequirePermission`, `LoginPage`, `Layout`, `Sidebar`, `Topbar`, `ApiError`, `request` |
