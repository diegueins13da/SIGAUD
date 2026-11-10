-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "organizacion" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "nombre" TEXT NOT NULL,
    "nombre_corto" TEXT,
    "ruc" VARCHAR(13),
    "ciudad" TEXT,
    "segmento" TEXT,
    "sigla_ente_control" TEXT NOT NULL,
    "nombre_ente_control" TEXT,
    "archivo_logo_id" UUID,
    "referencia_activos" TEXT,
    "referencia_cartera" TEXT,
    "referencia_morosidad" TEXT,
    "referencia_socios" TEXT,
    "referencia_agencias" TEXT,

    CONSTRAINT "organizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "configuracion_auditoria" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "tamano_escala" SMALLINT NOT NULL DEFAULT 5,
    "organo_aprobador" TEXT NOT NULL,
    "firma_elabora" TEXT,
    "firma_aprueba" TEXT,
    "fecha_limite_envio" CHAR(5),
    "plazo_dias_alto" SMALLINT NOT NULL DEFAULT 90,
    "plazo_dias_medio" SMALLINT NOT NULL DEFAULT 180,
    "plazo_dias_bajo" SMALLINT NOT NULL DEFAULT 365,
    "dias_por_vencer" SMALLINT NOT NULL DEFAULT 15,
    "dias_verificacion_posterior" SMALLINT NOT NULL DEFAULT 180,
    "patron_codigo_informe_inf" TEXT NOT NULL DEFAULT 'INF{aaaa}-{n}',
    "patron_codigo_informe_int" TEXT NOT NULL DEFAULT 'INT{aaaa}-{n}',
    "anios_retencion" SMALLINT NOT NULL DEFAULT 10,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_por" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "configuracion_auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "puntos_escala_riesgo" (
    "eje" TEXT NOT NULL,
    "valor" SMALLINT NOT NULL,
    "nombre" TEXT NOT NULL,
    "criterio" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "puntos_escala_riesgo_pkey" PRIMARY KEY ("eje","valor")
);

-- CreateTable
CREATE TABLE "niveles_riesgo" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "desde_puntaje" SMALLINT NOT NULL,
    "color" TEXT NOT NULL,
    "frecuencia_auditoria" TEXT NOT NULL DEFAULT '',
    "orden" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "niveles_riesgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integrantes_equipo_auditoria" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo" VARCHAR(10) NOT NULL,
    "nombre" TEXT NOT NULL,
    "puesto" TEXT NOT NULL DEFAULT '',
    "especialidad" TEXT NOT NULL DEFAULT '',
    "usuario_id" UUID,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "integrantes_equipo_auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "actividades_normativas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre" TEXT NOT NULL,
    "periodicidad" TEXT NOT NULL DEFAULT '',
    "horas_sugeridas" INTEGER NOT NULL DEFAULT 0,
    "integrante_responsable_id" UUID,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "actividades_normativas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "definiciones_indicador" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "criterio" TEXT NOT NULL DEFAULT '',
    "operador" TEXT NOT NULL,
    "meta" SMALLINT NOT NULL,
    "tipo" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "definiciones_indicador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reglas_alerta" (
    "clave" TEXT NOT NULL,
    "habilitada" BOOLEAN NOT NULL DEFAULT true,
    "dias" SMALLINT,
    "roles_copia" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "asunto_plantilla" TEXT NOT NULL DEFAULT '',
    "cuerpo_plantilla" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "reglas_alerta_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "configuracion_sistema" (
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "cifrado" BOOLEAN NOT NULL DEFAULT false,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_por" UUID,

    CONSTRAINT "configuracion_sistema_pkey" PRIMARY KEY ("clave")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre_usuario" TEXT NOT NULL,
    "nombre_completo" TEXT NOT NULL,
    "correo" TEXT,
    "origen_autenticacion" TEXT NOT NULL DEFAULT 'local',
    "id_externo" TEXT,
    "hash_contrasena" TEXT,
    "requiere_doble_factor" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "intentos_fallidos" SMALLINT NOT NULL DEFAULT 0,
    "bloqueado_hasta" TIMESTAMPTZ(6),
    "ultimo_ingreso_en" TIMESTAMPTZ(6),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_por" UUID,
    "actualizado_por" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "clave_rol_base" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles_usuario" (
    "usuario_id" UUID NOT NULL,
    "rol_id" UUID NOT NULL,

    CONSTRAINT "roles_usuario_pkey" PRIMARY KEY ("usuario_id")
);

-- CreateTable
CREATE TABLE "secretos_doble_factor" (
    "usuario_id" UUID NOT NULL,
    "secreto_cifrado" BYTEA NOT NULL,
    "codigos_recuperacion_hash" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confirmado_en" TIMESTAMPTZ(6),

    CONSTRAINT "secretos_doble_factor_pkey" PRIMARY KEY ("usuario_id")
);

-- CreateTable
CREATE TABLE "sesiones" (
    "id" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "expira_en" TIMESTAMPTZ(6) NOT NULL,
    "ip" INET,
    "agente_usuario" TEXT,
    "ultima_actividad_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "token_csrf" TEXT,

    CONSTRAINT "sesiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revisiones_acceso" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "periodo" TEXT,
    "certificado_por" UUID NOT NULL,
    "certificado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mantenidos" INTEGER NOT NULL,
    "revocados" INTEGER NOT NULL,

    CONSTRAINT "revisiones_acceso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detalles_revision_acceso" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "revision_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "decision" TEXT NOT NULL,

    CONSTRAINT "detalles_revision_acceso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cargos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "area" TEXT NOT NULL,
    "denominacion" TEXT NOT NULL DEFAULT '',
    "alias_correo" TEXT,
    "nombre_jefe" TEXT,
    "correo_jefe" TEXT,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado_en" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "cargos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "titulares_cargo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cargo_id" UUID NOT NULL,
    "nombre_titular" TEXT NOT NULL,
    "correo_titular" TEXT NOT NULL,
    "usuario_id" UUID,
    "desde" DATE NOT NULL,
    "hasta" DATE,
    "confirmacion_traspaso_en" TIMESTAMPTZ(6),
    "hash_token_traspaso" TEXT,

    CONSTRAINT "titulares_cargo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suplencias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cargo_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "correo" TEXT NOT NULL,
    "usuario_id" UUID,
    "desde" DATE NOT NULL,
    "hasta" DATE NOT NULL,
    "terminada_en" TIMESTAMPTZ(6),

    CONSTRAINT "suplencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planes_auditoria" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "anio" SMALLINT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'borrador',
    "numero_acta_aprobacion" TEXT,
    "aprobado_en" TIMESTAMPTZ(6),
    "aprobado_por" UUID,
    "enviado_en" DATE,
    "origen" TEXT NOT NULL DEFAULT 'en_blanco',
    "contexto" JSONB NOT NULL DEFAULT '[]',
    "objetivos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "brechas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_por" UUID,
    "actualizado_por" UUID,
    "eliminado_en" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "planes_auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capacidad_plan" (
    "plan_id" UUID NOT NULL,
    "personas" SMALLINT NOT NULL,
    "dias_laborables" SMALLINT NOT NULL,
    "horas_por_dia" SMALLINT NOT NULL,
    "horas_capacitacion" SMALLINT NOT NULL,
    "porcentaje_administracion" SMALLINT NOT NULL,
    "porcentaje_reserva" SMALLINT NOT NULL,

    CONSTRAINT "capacidad_plan_pkey" PRIMARY KEY ("plan_id")
);

-- CreateTable
CREATE TABLE "horas_adicionales_plan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "integrante_id" UUID NOT NULL,
    "horas_seguimiento" INTEGER NOT NULL DEFAULT 0,
    "horas_informes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "horas_adicionales_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unidades_auditables" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "codigo" VARCHAR(10) NOT NULL,
    "nombre" TEXT NOT NULL,
    "dueno_proceso" TEXT NOT NULL DEFAULT '',
    "normativa" TEXT NOT NULL DEFAULT '',
    "impacto" SMALLINT NOT NULL,
    "probabilidad" SMALLINT NOT NULL,
    "ultima_auditoria" TEXT,
    "es_normativa" BOOLEAN NOT NULL DEFAULT false,
    "justificacion" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "unidades_auditables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "actividades_plan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "codigo_unidad" VARCHAR(10),
    "codigo" VARCHAR(10) NOT NULL,
    "nombre" TEXT NOT NULL,
    "objetivo" TEXT NOT NULL DEFAULT '',
    "tipo" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'planificada',
    "meses" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
    "texto_periodo" TEXT,
    "no_planificada" BOOLEAN NOT NULL DEFAULT false,
    "horas_reales" INTEGER,
    "dias_trabajo_campo" INTEGER,
    "informe_id" UUID,
    "solicitud_pendiente_id" UUID,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_por" UUID,
    "actualizado_por" UUID,
    "eliminado_en" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "actividades_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horas_actividad" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actividad_id" UUID NOT NULL,
    "integrante_id" UUID NOT NULL,
    "horas" INTEGER NOT NULL,

    CONSTRAINT "horas_actividad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inicios_actividad" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actividad_id" UUID NOT NULL,
    "referencia_programa" TEXT NOT NULL,
    "cargo_notificado_id" UUID,
    "independencia_declarada_por" UUID NOT NULL,
    "declarada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aprobado_por" UUID,
    "aprobado_en" TIMESTAMPTZ(6),
    "nota_devolucion" TEXT,

    CONSTRAINT "inicios_actividad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "solicitudes_cambio_plan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "actividad_id" UUID,
    "datos" JSONB NOT NULL DEFAULT '{}',
    "motivo" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "solicitado_por" UUID NOT NULL,
    "solicitado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resuelto_por" UUID,
    "resuelto_en" TIMESTAMPTZ(6),
    "motivo_rechazo" TEXT,

    CONSTRAINT "solicitudes_cambio_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historial_cambios_plan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "nombre_actor" TEXT NOT NULL,
    "rol_actor" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "objeto" TEXT NOT NULL,
    "antes" TEXT,
    "despues" TEXT,
    "motivo" TEXT,
    "fase_borrador" BOOLEAN NOT NULL DEFAULT false,
    "solicitud_cambio_id" UUID,

    CONSTRAINT "historial_cambios_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "valores_indicador_plan" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "plan_id" UUID NOT NULL,
    "clave_indicador" TEXT NOT NULL,
    "valor" SMALLINT NOT NULL,
    "registrado_por" UUID,
    "registrado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "valores_indicador_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "informes_auditoria" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'borrador',
    "actividad_id" UUID,
    "emitido_en" TIMESTAMPTZ(6),
    "emitido_por" UUID,
    "nota_devolucion" TEXT,
    "carpeta_nas" TEXT,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_por" UUID,
    "actualizado_por" UUID,
    "eliminado_en" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "informes_auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "papeles_trabajo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "informe_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "archivo_id" UUID,
    "url" TEXT,
    "subido_por" UUID NOT NULL,
    "subido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisado_por" UUID,
    "revisado_en" TIMESTAMPTZ(6),
    "eliminado_en" TIMESTAMPTZ(6),

    CONSTRAINT "papeles_trabajo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reuniones_cierre" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "informe_id" UUID NOT NULL,
    "realizada_el" DATE NOT NULL,
    "numero_acta" TEXT NOT NULL,
    "asistentes" TEXT NOT NULL DEFAULT '',
    "respuesta_escrita" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "reuniones_cierre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distribuciones_informe" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "informe_id" UUID NOT NULL,
    "destinatario" TEXT NOT NULL,
    "acuse_dado_por" UUID,
    "acuse_en" TIMESTAMPTZ(6),

    CONSTRAINT "distribuciones_informe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encuestas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "informe_id" UUID NOT NULL,
    "cargo_id" UUID NOT NULL,
    "claridad" SMALLINT,
    "utilidad" SMALLINT,
    "conducta" SMALLINT,
    "comentario" TEXT,
    "respondida_por" UUID,
    "respondida_en" TIMESTAMPTZ(6),

    CONSTRAINT "encuestas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "informes_trimestrales" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "periodo" CHAR(7) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'borrador',
    "instantanea" JSONB NOT NULL DEFAULT '{}',
    "enviado_en" TIMESTAMPTZ(6),
    "enviado_por" UUID,
    "acta_organo" TEXT,
    "conocido_en" TIMESTAMPTZ(6),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "informes_trimestrales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hallazgos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo" TEXT NOT NULL,
    "informe_id" UUID NOT NULL,
    "origen" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "condicion" TEXT NOT NULL DEFAULT '',
    "criterio" TEXT NOT NULL DEFAULT '',
    "causa_raiz" TEXT NOT NULL DEFAULT '',
    "recomendacion" TEXT NOT NULL DEFAULT '',
    "riesgo" TEXT NOT NULL,
    "cargo_id" UUID NOT NULL,
    "levantado_por" UUID,
    "nombre_levantado_por" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'esperando_respuesta',
    "porcentaje_avance" SMALLINT NOT NULL DEFAULT 0,
    "fecha_compromiso" DATE,
    "fecha_compromiso_original" DATE,
    "cantidad_reprogramaciones" SMALLINT NOT NULL DEFAULT 0,
    "cerrado_el" DATE,
    "reincidencia_de_id" UUID,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_por" UUID,
    "actualizado_por" UUID,
    "eliminado_en" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "hallazgos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entregables_hallazgo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hallazgo_id" UUID NOT NULL,
    "descripcion" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'en_preparacion',
    "nota_devolucion" TEXT,
    "validado_por" UUID,
    "validado_en" TIMESTAMPTZ(6),
    "aprobado_por" UUID,
    "aprobado_en" TIMESTAMPTZ(6),

    CONSTRAINT "entregables_hallazgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidencias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entregable_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "archivo_id" UUID,
    "url" TEXT,
    "nombre_mostrado" TEXT NOT NULL,
    "nombre_base" TEXT NOT NULL,
    "version" SMALLINT NOT NULL DEFAULT 1,
    "sha256" CHAR(64),
    "tamano_bytes" BIGINT NOT NULL DEFAULT 0,
    "subido_por" UUID NOT NULL,
    "subido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eliminado_en" TIMESTAMPTZ(6),

    CONSTRAINT "evidencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accesos_evidencia" (
    "id" BIGSERIAL NOT NULL,
    "evidencia_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" INET,

    CONSTRAINT "accesos_evidencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "planes_accion" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hallazgo_id" UUID NOT NULL,
    "postura" TEXT NOT NULL,
    "accion" TEXT,
    "ejecutor" TEXT,
    "fecha_propuesta" DATE,
    "excede_plazo" BOOLEAN NOT NULL DEFAULT false,
    "argumento" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'pendiente_auditor',
    "nota_revision" TEXT,
    "enviado_por" UUID NOT NULL,
    "enviado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisado_por" UUID,
    "revisado_en" TIMESTAMPTZ(6),
    "revisado_jefatura_por" UUID,
    "revisado_jefatura_en" TIMESTAMPTZ(6),

    CONSTRAINT "planes_accion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "riesgos_asumidos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hallazgo_id" UUID NOT NULL,
    "justificacion" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente_gerencia',
    "solicitado_por" UUID NOT NULL,
    "solicitado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidido_por" UUID,
    "decidido_en" TIMESTAMPTZ(6),
    "motivo_rechazo" TEXT,
    "acta_organo" TEXT,
    "conocido_en" TIMESTAMPTZ(6),

    CONSTRAINT "riesgos_asumidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reprogramaciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hallazgo_id" UUID NOT NULL,
    "fecha_origen" DATE NOT NULL,
    "fecha_nueva" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "solicitado_por" UUID NOT NULL,
    "solicitado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidido_por" UUID,
    "decidido_en" TIMESTAMPTZ(6),
    "nota_decision" TEXT,

    CONSTRAINT "reprogramaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verificaciones_posteriores" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hallazgo_id" UUID NOT NULL,
    "vence_el" DATE NOT NULL,
    "resultado" TEXT,
    "nota" TEXT,
    "verificado_por" UUID,
    "verificado_en" TIMESTAMPTZ(6),
    "hallazgo_nuevo_id" UUID,

    CONSTRAINT "verificaciones_posteriores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eventos_hallazgo" (
    "id" BIGSERIAL NOT NULL,
    "hallazgo_id" UUID NOT NULL,
    "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "nombre_actor" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "datos" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "eventos_hallazgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archivos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "almacenamiento" TEXT NOT NULL,
    "ruta_relativa" TEXT NOT NULL,
    "nombre_original" TEXT NOT NULL,
    "tipo_mime" TEXT NOT NULL,
    "tamano_bytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "escaneado" BOOLEAN NOT NULL DEFAULT false,
    "contenido" BYTEA,
    "creado_por" UUID,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "archivos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "cuerpo" TEXT NOT NULL DEFAULT '',
    "enlace" TEXT,
    "leida_en" TIMESTAMPTZ(6),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensajes_salida" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "destinatarios" TEXT[],
    "con_copia" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "asunto" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "intentos" SMALLINT NOT NULL DEFAULT 0,
    "ultimo_error" TEXT,
    "enviado_en" TIMESTAMPTZ(6),
    "clave_deduplicacion" TEXT,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensajes_salida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "importaciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tipo" TEXT NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "resumen" JSONB NOT NULL DEFAULT '{}',
    "advertencias" JSONB NOT NULL DEFAULT '[]',
    "datos" JSONB,
    "creado_por" UUID,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "importaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bitacora" (
    "id" BIGSERIAL NOT NULL,
    "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "nombre_actor" TEXT,
    "rol_actor" TEXT,
    "ip" INET,
    "accion" TEXT NOT NULL,
    "entidad" TEXT,
    "entidad_id" TEXT,
    "antes" JSONB,
    "despues" JSONB,
    "hash_anterior" CHAR(64) NOT NULL DEFAULT '',
    "hash" CHAR(64) NOT NULL DEFAULT '',

    CONSTRAINT "bitacora_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "niveles_riesgo_desde_puntaje_key" ON "niveles_riesgo"("desde_puntaje");

-- CreateIndex
CREATE UNIQUE INDEX "integrantes_equipo_auditoria_codigo_key" ON "integrantes_equipo_auditoria"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "definiciones_indicador_clave_key" ON "definiciones_indicador"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_nombre_usuario_key" ON "usuarios"("nombre_usuario");

-- CreateIndex
CREATE UNIQUE INDEX "roles_clave_key" ON "roles"("clave");

-- CreateIndex
CREATE INDEX "sesiones_usuario_id_idx" ON "sesiones"("usuario_id");

-- CreateIndex
CREATE INDEX "sesiones_expira_en_idx" ON "sesiones"("expira_en");

-- CreateIndex
CREATE UNIQUE INDEX "detalles_revision_acceso_revision_id_usuario_id_key" ON "detalles_revision_acceso"("revision_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "cargos_area_key" ON "cargos"("area");

-- CreateIndex
CREATE INDEX "titulares_cargo_cargo_id_idx" ON "titulares_cargo"("cargo_id");

-- CreateIndex
CREATE INDEX "suplencias_cargo_id_idx" ON "suplencias"("cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "planes_auditoria_anio_key" ON "planes_auditoria"("anio");

-- CreateIndex
CREATE UNIQUE INDEX "horas_adicionales_plan_plan_id_integrante_id_key" ON "horas_adicionales_plan"("plan_id", "integrante_id");

-- CreateIndex
CREATE UNIQUE INDEX "unidades_auditables_plan_id_codigo_key" ON "unidades_auditables"("plan_id", "codigo");

-- CreateIndex
CREATE INDEX "actividades_plan_informe_id_idx" ON "actividades_plan"("informe_id");

-- CreateIndex
CREATE UNIQUE INDEX "actividades_plan_plan_id_codigo_key" ON "actividades_plan"("plan_id", "codigo");

-- CreateIndex
CREATE INDEX "horas_actividad_integrante_id_idx" ON "horas_actividad"("integrante_id");

-- CreateIndex
CREATE UNIQUE INDEX "horas_actividad_actividad_id_integrante_id_key" ON "horas_actividad"("actividad_id", "integrante_id");

-- CreateIndex
CREATE UNIQUE INDEX "inicios_actividad_actividad_id_key" ON "inicios_actividad"("actividad_id");

-- CreateIndex
CREATE INDEX "solicitudes_cambio_plan_plan_id_estado_idx" ON "solicitudes_cambio_plan"("plan_id", "estado");

-- CreateIndex
CREATE INDEX "historial_cambios_plan_plan_id_ocurrido_en_idx" ON "historial_cambios_plan"("plan_id", "ocurrido_en" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "valores_indicador_plan_plan_id_clave_indicador_key" ON "valores_indicador_plan"("plan_id", "clave_indicador");

-- CreateIndex
CREATE UNIQUE INDEX "informes_auditoria_codigo_key" ON "informes_auditoria"("codigo");

-- CreateIndex
CREATE INDEX "informes_auditoria_estado_idx" ON "informes_auditoria"("estado");

-- CreateIndex
CREATE INDEX "papeles_trabajo_informe_id_idx" ON "papeles_trabajo"("informe_id");

-- CreateIndex
CREATE UNIQUE INDEX "reuniones_cierre_informe_id_key" ON "reuniones_cierre"("informe_id");

-- CreateIndex
CREATE UNIQUE INDEX "distribuciones_informe_informe_id_destinatario_key" ON "distribuciones_informe"("informe_id", "destinatario");

-- CreateIndex
CREATE UNIQUE INDEX "encuestas_informe_id_cargo_id_key" ON "encuestas"("informe_id", "cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "informes_trimestrales_periodo_key" ON "informes_trimestrales"("periodo");

-- CreateIndex
CREATE UNIQUE INDEX "hallazgos_codigo_key" ON "hallazgos"("codigo");

-- CreateIndex
CREATE INDEX "hallazgos_cargo_id_estado_idx" ON "hallazgos"("cargo_id", "estado");

-- CreateIndex
CREATE INDEX "hallazgos_informe_id_idx" ON "hallazgos"("informe_id");

-- CreateIndex
CREATE INDEX "hallazgos_estado_fecha_compromiso_idx" ON "hallazgos"("estado", "fecha_compromiso");

-- CreateIndex
CREATE UNIQUE INDEX "entregables_hallazgo_hallazgo_id_key" ON "entregables_hallazgo"("hallazgo_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidencias_entregable_id_nombre_base_version_key" ON "evidencias"("entregable_id", "nombre_base", "version");

-- CreateIndex
CREATE INDEX "accesos_evidencia_evidencia_id_idx" ON "accesos_evidencia"("evidencia_id");

-- CreateIndex
CREATE INDEX "planes_accion_hallazgo_id_idx" ON "planes_accion"("hallazgo_id");

-- CreateIndex
CREATE INDEX "riesgos_asumidos_hallazgo_id_idx" ON "riesgos_asumidos"("hallazgo_id");

-- CreateIndex
CREATE INDEX "reprogramaciones_hallazgo_id_idx" ON "reprogramaciones"("hallazgo_id");

-- CreateIndex
CREATE UNIQUE INDEX "verificaciones_posteriores_hallazgo_id_key" ON "verificaciones_posteriores"("hallazgo_id");

-- CreateIndex
CREATE INDEX "verificaciones_posteriores_vence_el_idx" ON "verificaciones_posteriores"("vence_el");

-- CreateIndex
CREATE INDEX "eventos_hallazgo_hallazgo_id_ocurrido_en_idx" ON "eventos_hallazgo"("hallazgo_id", "ocurrido_en");

-- CreateIndex
CREATE INDEX "notificaciones_usuario_id_leida_en_idx" ON "notificaciones"("usuario_id", "leida_en");

-- CreateIndex
CREATE UNIQUE INDEX "mensajes_salida_clave_deduplicacion_key" ON "mensajes_salida"("clave_deduplicacion");

-- CreateIndex
CREATE INDEX "mensajes_salida_estado_creado_en_idx" ON "mensajes_salida"("estado", "creado_en");

-- CreateIndex
CREATE INDEX "bitacora_ocurrido_en_idx" ON "bitacora"("ocurrido_en" DESC);

-- CreateIndex
CREATE INDEX "bitacora_entidad_entidad_id_idx" ON "bitacora"("entidad", "entidad_id");

-- AddForeignKey
ALTER TABLE "organizacion" ADD CONSTRAINT "organizacion_archivo_logo_id_fkey" FOREIGN KEY ("archivo_logo_id") REFERENCES "archivos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integrantes_equipo_auditoria" ADD CONSTRAINT "integrantes_equipo_auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividades_normativas" ADD CONSTRAINT "actividades_normativas_integrante_responsable_id_fkey" FOREIGN KEY ("integrante_responsable_id") REFERENCES "integrantes_equipo_auditoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles_usuario" ADD CONSTRAINT "roles_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles_usuario" ADD CONSTRAINT "roles_usuario_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "secretos_doble_factor" ADD CONSTRAINT "secretos_doble_factor_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_revision_acceso" ADD CONSTRAINT "detalles_revision_acceso_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "revisiones_acceso"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_revision_acceso" ADD CONSTRAINT "detalles_revision_acceso_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "titulares_cargo" ADD CONSTRAINT "titulares_cargo_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "cargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suplencias" ADD CONSTRAINT "suplencias_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "cargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capacidad_plan" ADD CONSTRAINT "capacidad_plan_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horas_adicionales_plan" ADD CONSTRAINT "horas_adicionales_plan_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horas_adicionales_plan" ADD CONSTRAINT "horas_adicionales_plan_integrante_id_fkey" FOREIGN KEY ("integrante_id") REFERENCES "integrantes_equipo_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unidades_auditables" ADD CONSTRAINT "unidades_auditables_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividades_plan" ADD CONSTRAINT "actividades_plan_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividades_plan" ADD CONSTRAINT "actividades_plan_plan_id_codigo_unidad_fkey" FOREIGN KEY ("plan_id", "codigo_unidad") REFERENCES "unidades_auditables"("plan_id", "codigo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividades_plan" ADD CONSTRAINT "actividades_plan_informe_id_fkey" FOREIGN KEY ("informe_id") REFERENCES "informes_auditoria"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "actividades_plan" ADD CONSTRAINT "actividades_plan_solicitud_pendiente_id_fkey" FOREIGN KEY ("solicitud_pendiente_id") REFERENCES "solicitudes_cambio_plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horas_actividad" ADD CONSTRAINT "horas_actividad_actividad_id_fkey" FOREIGN KEY ("actividad_id") REFERENCES "actividades_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horas_actividad" ADD CONSTRAINT "horas_actividad_integrante_id_fkey" FOREIGN KEY ("integrante_id") REFERENCES "integrantes_equipo_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inicios_actividad" ADD CONSTRAINT "inicios_actividad_actividad_id_fkey" FOREIGN KEY ("actividad_id") REFERENCES "actividades_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inicios_actividad" ADD CONSTRAINT "inicios_actividad_cargo_notificado_id_fkey" FOREIGN KEY ("cargo_notificado_id") REFERENCES "cargos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_cambio_plan" ADD CONSTRAINT "solicitudes_cambio_plan_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_cambio_plan" ADD CONSTRAINT "solicitudes_cambio_plan_actividad_id_fkey" FOREIGN KEY ("actividad_id") REFERENCES "actividades_plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_cambios_plan" ADD CONSTRAINT "historial_cambios_plan_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "valores_indicador_plan" ADD CONSTRAINT "valores_indicador_plan_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes_auditoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_auditoria" ADD CONSTRAINT "informes_auditoria_actividad_id_fkey" FOREIGN KEY ("actividad_id") REFERENCES "actividades_plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "papeles_trabajo" ADD CONSTRAINT "papeles_trabajo_informe_id_fkey" FOREIGN KEY ("informe_id") REFERENCES "informes_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "papeles_trabajo" ADD CONSTRAINT "papeles_trabajo_archivo_id_fkey" FOREIGN KEY ("archivo_id") REFERENCES "archivos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reuniones_cierre" ADD CONSTRAINT "reuniones_cierre_informe_id_fkey" FOREIGN KEY ("informe_id") REFERENCES "informes_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "distribuciones_informe" ADD CONSTRAINT "distribuciones_informe_informe_id_fkey" FOREIGN KEY ("informe_id") REFERENCES "informes_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encuestas" ADD CONSTRAINT "encuestas_informe_id_fkey" FOREIGN KEY ("informe_id") REFERENCES "informes_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encuestas" ADD CONSTRAINT "encuestas_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "cargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgos" ADD CONSTRAINT "hallazgos_informe_id_fkey" FOREIGN KEY ("informe_id") REFERENCES "informes_auditoria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgos" ADD CONSTRAINT "hallazgos_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "cargos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgos" ADD CONSTRAINT "hallazgos_reincidencia_de_id_fkey" FOREIGN KEY ("reincidencia_de_id") REFERENCES "hallazgos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entregables_hallazgo" ADD CONSTRAINT "entregables_hallazgo_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencias" ADD CONSTRAINT "evidencias_entregable_id_fkey" FOREIGN KEY ("entregable_id") REFERENCES "entregables_hallazgo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencias" ADD CONSTRAINT "evidencias_archivo_id_fkey" FOREIGN KEY ("archivo_id") REFERENCES "archivos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planes_accion" ADD CONSTRAINT "planes_accion_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "riesgos_asumidos" ADD CONSTRAINT "riesgos_asumidos_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reprogramaciones" ADD CONSTRAINT "reprogramaciones_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verificaciones_posteriores" ADD CONSTRAINT "verificaciones_posteriores_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verificaciones_posteriores" ADD CONSTRAINT "verificaciones_posteriores_hallazgo_nuevo_id_fkey" FOREIGN KEY ("hallazgo_nuevo_id") REFERENCES "hallazgos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eventos_hallazgo" ADD CONSTRAINT "eventos_hallazgo_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

