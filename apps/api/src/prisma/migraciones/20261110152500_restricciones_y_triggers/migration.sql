-- SIGAUD — restricciones, índices parciales y triggers que Prisma no expresa (04 §1, §4, §6; 07 §6).
-- Los valores de los enums coinciden con packages/shared/src/enumeraciones.ts (ver 13_VOCABULARIO.md §3).

-- ───────────────────────────── CHECK de enums y rangos ─────────────────────────────

ALTER TABLE "organizacion" ADD CONSTRAINT "organizacion_fila_unica" CHECK ("id" = 1);

ALTER TABLE "configuracion_auditoria"
  ADD CONSTRAINT "configuracion_auditoria_fila_unica" CHECK ("id" = 1),
  ADD CONSTRAINT "configuracion_auditoria_tamano_escala" CHECK ("tamano_escala" BETWEEN 3 AND 5),
  ADD CONSTRAINT "configuracion_auditoria_plazos" CHECK (
    "plazo_dias_alto" > 0 AND "plazo_dias_medio" > 0 AND "plazo_dias_bajo" > 0
    AND "dias_por_vencer" >= 0 AND "dias_verificacion_posterior" > 0 AND "anios_retencion" > 0
  );

ALTER TABLE "puntos_escala_riesgo"
  ADD CONSTRAINT "puntos_escala_riesgo_eje" CHECK ("eje" IN ('impacto', 'probabilidad')),
  ADD CONSTRAINT "puntos_escala_riesgo_valor" CHECK ("valor" BETWEEN 1 AND 5);

ALTER TABLE "niveles_riesgo"
  ADD CONSTRAINT "niveles_riesgo_color" CHECK ("color" IN ('verde', 'amarillo', 'naranja', 'rojo', 'morado', 'azul')),
  ADD CONSTRAINT "niveles_riesgo_desde_puntaje" CHECK ("desde_puntaje" >= 1);

ALTER TABLE "definiciones_indicador"
  ADD CONSTRAINT "definiciones_indicador_operador" CHECK ("operador" IN ('>=', '<=')),
  ADD CONSTRAINT "definiciones_indicador_tipo" CHECK ("tipo" IN ('automatico', 'manual'));

ALTER TABLE "reglas_alerta"
  ADD CONSTRAINT "reglas_alerta_clave" CHECK ("clave" IN (
    'informe_emitido', 'sin_plan_despues_de', 'por_vencer', 'vencido', 'escalamiento_vencido',
    'cambio_titular', 'solicitud_aprobacion', 'resumen_semanal'
  ));

ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_origen_autenticacion" CHECK ("origen_autenticacion" IN ('local', 'ldap', 'entra'));

ALTER TABLE "roles"
  ADD CONSTRAINT "roles_formato_clave" CHECK (
    "clave" IN ('auditor', 'jefatura_auditoria', 'auditado', 'gerencia', 'organo_aprobador', 'administrador')
    OR "clave" ~ '^personalizado_[a-z0-9_]+$'
  ),
  ADD CONSTRAINT "roles_rol_base" CHECK (
    ("clave" LIKE 'personalizado\_%' AND "clave_rol_base" IS NOT NULL
      AND "clave_rol_base" IN ('auditor', 'jefatura_auditoria', 'auditado', 'gerencia', 'organo_aprobador', 'administrador'))
    OR ("clave" NOT LIKE 'personalizado\_%' AND "clave_rol_base" IS NULL)
  );

ALTER TABLE "detalles_revision_acceso"
  ADD CONSTRAINT "detalles_revision_acceso_decision" CHECK ("decision" IN ('mantener', 'revocar'));

ALTER TABLE "titulares_cargo"
  ADD CONSTRAINT "titulares_cargo_fechas" CHECK ("hasta" IS NULL OR "hasta" >= "desde");

ALTER TABLE "suplencias"
  ADD CONSTRAINT "suplencias_fechas" CHECK ("hasta" >= "desde");

ALTER TABLE "planes_auditoria"
  ADD CONSTRAINT "planes_auditoria_estado" CHECK ("estado" IN ('borrador', 'aprobado', 'enviado'));

ALTER TABLE "capacidad_plan"
  ADD CONSTRAINT "capacidad_plan_valores" CHECK (
    "personas" >= 0 AND "dias_laborables" BETWEEN 0 AND 366 AND "horas_por_dia" BETWEEN 0 AND 24
    AND "horas_capacitacion" >= 0 AND "porcentaje_administracion" BETWEEN 0 AND 100
    AND "porcentaje_reserva" BETWEEN 0 AND 100
  );

ALTER TABLE "horas_adicionales_plan"
  ADD CONSTRAINT "horas_adicionales_plan_valores" CHECK ("horas_seguimiento" >= 0 AND "horas_informes" >= 0);

-- El máximo efectivo (tamano_escala) lo valida el servicio.
ALTER TABLE "unidades_auditables"
  ADD CONSTRAINT "unidades_auditables_impacto" CHECK ("impacto" BETWEEN 1 AND 5),
  ADD CONSTRAINT "unidades_auditables_probabilidad" CHECK ("probabilidad" BETWEEN 1 AND 5);

ALTER TABLE "actividades_plan"
  ADD CONSTRAINT "actividades_plan_tipo" CHECK ("tipo" IN ('basada_en_riesgo', 'normativa', 'continua')),
  ADD CONSTRAINT "actividades_plan_estado" CHECK (
    "estado" IN ('planificada', 'inicio_por_aprobar', 'en_ejecucion', 'reprogramada', 'ejecutada', 'cancelada')
  ),
  ADD CONSTRAINT "actividades_plan_meses" CHECK (
    "meses" <@ ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[]
  ),
  ADD CONSTRAINT "actividades_plan_horas" CHECK (
    ("horas_reales" IS NULL OR "horas_reales" >= 0) AND ("dias_trabajo_campo" IS NULL OR "dias_trabajo_campo" >= 0)
  );

ALTER TABLE "horas_actividad"
  ADD CONSTRAINT "horas_actividad_positivas" CHECK ("horas" > 0);

ALTER TABLE "solicitudes_cambio_plan"
  ADD CONSTRAINT "solicitudes_cambio_plan_tipo" CHECK ("tipo" IN ('agregar', 'modificar', 'reprogramar', 'cancelar')),
  ADD CONSTRAINT "solicitudes_cambio_plan_estado" CHECK ("estado" IN ('pendiente', 'aprobada', 'rechazada', 'aplicada')),
  ADD CONSTRAINT "solicitudes_cambio_plan_motivo" CHECK (length(btrim("motivo")) > 0);

ALTER TABLE "informes_auditoria"
  ADD CONSTRAINT "informes_auditoria_origen" CHECK ("origen" IN ('INF', 'INT')),
  ADD CONSTRAINT "informes_auditoria_estado" CHECK ("estado" IN ('borrador', 'en_revision', 'devuelto', 'emitido'));

ALTER TABLE "papeles_trabajo"
  ADD CONSTRAINT "papeles_trabajo_tipo" CHECK ("tipo" IN ('nas', 'sharepoint')),
  ADD CONSTRAINT "papeles_trabajo_origen_contenido" CHECK (
    ("tipo" = 'nas' AND "archivo_id" IS NOT NULL) OR ("tipo" = 'sharepoint' AND "url" IS NOT NULL)
  );

ALTER TABLE "distribuciones_informe"
  ADD CONSTRAINT "distribuciones_informe_destinatario" CHECK ("destinatario" IN ('gerencia', 'organo_aprobador'));

ALTER TABLE "encuestas"
  ADD CONSTRAINT "encuestas_calificaciones" CHECK (
    ("claridad" IS NULL OR "claridad" BETWEEN 1 AND 5)
    AND ("utilidad" IS NULL OR "utilidad" BETWEEN 1 AND 5)
    AND ("conducta" IS NULL OR "conducta" BETWEEN 1 AND 5)
  );

ALTER TABLE "informes_trimestrales"
  ADD CONSTRAINT "informes_trimestrales_estado" CHECK ("estado" IN ('borrador', 'enviado', 'conocido')),
  ADD CONSTRAINT "informes_trimestrales_periodo" CHECK ("periodo" ~ '^[0-9]{4}-Q[1-4]$');

ALTER TABLE "hallazgos"
  ADD CONSTRAINT "hallazgos_origen" CHECK ("origen" IN ('INF', 'INT')),
  ADD CONSTRAINT "hallazgos_riesgo" CHECK ("riesgo" IN ('alto', 'medio', 'bajo')),
  ADD CONSTRAINT "hallazgos_estado" CHECK ("estado" IN (
    'esperando_respuesta', 'plan_por_aprobar_auditor', 'plan_por_aprobar_jefatura', 'plan_devuelto',
    'discrepancia', 'riesgo_por_aprobar_gerencia', 'en_curso', 'evidencia_por_validar_auditor',
    'evidencia_por_aprobar_jefatura', 'completado', 'riesgo_asumido', 'desestimado'
  )),
  ADD CONSTRAINT "hallazgos_porcentaje_avance" CHECK ("porcentaje_avance" BETWEEN 0 AND 100),
  ADD CONSTRAINT "hallazgos_cantidad_reprogramaciones" CHECK ("cantidad_reprogramaciones" >= 0);

ALTER TABLE "entregables_hallazgo"
  ADD CONSTRAINT "entregables_hallazgo_estado" CHECK (
    "estado" IN ('en_preparacion', 'enviado', 'devuelto', 'pendiente_jefatura', 'aprobado')
  );

ALTER TABLE "evidencias"
  ADD CONSTRAINT "evidencias_tipo" CHECK ("tipo" IN ('nas', 'sharepoint')),
  ADD CONSTRAINT "evidencias_origen_contenido" CHECK (
    ("tipo" = 'nas' AND "archivo_id" IS NOT NULL AND "sha256" IS NOT NULL)
    OR ("tipo" = 'sharepoint' AND "url" IS NOT NULL)
  ),
  ADD CONSTRAINT "evidencias_version" CHECK ("version" >= 1);

ALTER TABLE "planes_accion"
  ADD CONSTRAINT "planes_accion_postura" CHECK ("postura" IN ('acepta', 'discrepa', 'asume_riesgo')),
  ADD CONSTRAINT "planes_accion_estado" CHECK ("estado" IN (
    'pendiente_auditor', 'pendiente_jefatura', 'aprobado', 'devuelto', 'discrepancia_abierta',
    'discrepancia_aceptada', 'reemplazado'
  ));

ALTER TABLE "riesgos_asumidos"
  ADD CONSTRAINT "riesgos_asumidos_estado" CHECK (
    "estado" IN ('pendiente_gerencia', 'aprobado', 'rechazado', 'conocido')
  );

ALTER TABLE "reprogramaciones"
  ADD CONSTRAINT "reprogramaciones_nivel" CHECK ("nivel" IN ('auditor', 'jefatura', 'gerencia')),
  ADD CONSTRAINT "reprogramaciones_estado" CHECK ("estado" IN ('pendiente', 'aprobada', 'rechazada')),
  ADD CONSTRAINT "reprogramaciones_fechas" CHECK ("fecha_nueva" > "fecha_origen");

ALTER TABLE "verificaciones_posteriores"
  ADD CONSTRAINT "verificaciones_posteriores_resultado" CHECK ("resultado" IS NULL OR "resultado" IN ('confirmada', 'reincidente'));

ALTER TABLE "archivos"
  ADD CONSTRAINT "archivos_almacenamiento" CHECK ("almacenamiento" IN ('nas', 'bd'));

ALTER TABLE "mensajes_salida"
  ADD CONSTRAINT "mensajes_salida_estado" CHECK ("estado" IN ('pendiente', 'enviado', 'fallido'));

ALTER TABLE "importaciones"
  ADD CONSTRAINT "importaciones_tipo" CHECK ("tipo" IN ('plan_completo', 'actividades_plan'));

-- ───────────────────────────── Índices únicos y parciales ─────────────────────────────

-- El usuario se compara sin distinguir mayúsculas (la aplicación guarda el nombre en minúsculas).
CREATE UNIQUE INDEX "usuarios_nombre_usuario_minusculas_key" ON "usuarios" (lower("nombre_usuario"));
-- SoD-1: no puede haber dos usuarios activos con el mismo nombre completo.
CREATE UNIQUE INDEX "usuarios_nombre_completo_activo_key" ON "usuarios" (lower("nombre_completo")) WHERE "activo";

-- Un único titular vigente por cargo.
CREATE UNIQUE INDEX "titulares_cargo_vigente_key" ON "titulares_cargo" ("cargo_id") WHERE "hasta" IS NULL;

-- Un solo plan de acción vigente por hallazgo.
CREATE UNIQUE INDEX "planes_accion_vigente_key" ON "planes_accion" ("hallazgo_id")
  WHERE "estado" NOT IN ('reemplazado', 'devuelto');

-- Una sola solicitud de riesgo asumido vigente por hallazgo.
CREATE UNIQUE INDEX "riesgos_asumidos_vigente_key" ON "riesgos_asumidos" ("hallazgo_id") WHERE "estado" <> 'rechazado';

-- Una sola reprogramación pendiente por hallazgo.
CREATE UNIQUE INDEX "reprogramaciones_pendiente_key" ON "reprogramaciones" ("hallazgo_id") WHERE "estado" = 'pendiente';

-- Un solo cambio pendiente por actividad.
CREATE UNIQUE INDEX "solicitudes_cambio_plan_pendiente_key" ON "solicitudes_cambio_plan" ("actividad_id")
  WHERE "estado" = 'pendiente' AND "actividad_id" IS NOT NULL;

-- Hallazgos abiertos (los más consultados).
CREATE INDEX "hallazgos_abiertos_idx" ON "hallazgos" ("estado", "fecha_compromiso")
  WHERE "eliminado_en" IS NULL AND "estado" NOT IN ('completado', 'riesgo_asumido', 'desestimado');

-- ───────────────────────────── Tablas de solo inserción (04 §6) ─────────────────────────────

CREATE FUNCTION prohibir_cambio() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'tabla de solo inserción: %', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "bitacora_solo_lectura" BEFORE UPDATE OR DELETE ON "bitacora"
  FOR EACH ROW EXECUTE FUNCTION prohibir_cambio();
CREATE TRIGGER "bitacora_sin_truncar" BEFORE TRUNCATE ON "bitacora"
  FOR EACH STATEMENT EXECUTE FUNCTION prohibir_cambio();

CREATE TRIGGER "historial_cambios_plan_solo_lectura" BEFORE UPDATE OR DELETE ON "historial_cambios_plan"
  FOR EACH ROW EXECUTE FUNCTION prohibir_cambio();
CREATE TRIGGER "historial_cambios_plan_sin_truncar" BEFORE TRUNCATE ON "historial_cambios_plan"
  FOR EACH STATEMENT EXECUTE FUNCTION prohibir_cambio();

CREATE TRIGGER "eventos_hallazgo_solo_lectura" BEFORE UPDATE OR DELETE ON "eventos_hallazgo"
  FOR EACH ROW EXECUTE FUNCTION prohibir_cambio();
CREATE TRIGGER "eventos_hallazgo_sin_truncar" BEFORE TRUNCATE ON "eventos_hallazgo"
  FOR EACH STATEMENT EXECUTE FUNCTION prohibir_cambio();

CREATE TRIGGER "accesos_evidencia_solo_lectura" BEFORE UPDATE OR DELETE ON "accesos_evidencia"
  FOR EACH ROW EXECUTE FUNCTION prohibir_cambio();
CREATE TRIGGER "accesos_evidencia_sin_truncar" BEFORE TRUNCATE ON "accesos_evidencia"
  FOR EACH STATEMENT EXECUTE FUNCTION prohibir_cambio();

-- ───────────────────────────── Cadena de hashes de la bitácora (08 §7) ─────────────────────────────
-- hash = sha256(hash_anterior ‖ fila). La calcula el servidor de base de datos, no la aplicación.

CREATE FUNCTION bitacora_calcular_hash(anterior text, fila "bitacora") RETURNS text AS $$
  SELECT encode(
    sha256(convert_to(
      anterior || '|' || jsonb_build_array(
        fila."id", to_char(fila."ocurrido_en" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        fila."actor_id", fila."nombre_actor", fila."rol_actor", host(fila."ip"),
        fila."accion", fila."entidad", fila."entidad_id", fila."antes", fila."despues"
      )::text,
      'UTF8'
    )),
    'hex'
  )
$$ LANGUAGE sql IMMUTABLE;

CREATE FUNCTION bitacora_encadenar() RETURNS trigger AS $$
DECLARE
  hash_previo text;
BEGIN
  -- Serializa las inserciones para que la cadena tenga un único orden.
  PERFORM pg_advisory_xact_lock(7270001);
  -- El id se toma después del bloqueo, para que el orden por id sea el orden de la cadena.
  NEW."id" := nextval(pg_get_serial_sequence('bitacora', 'id'));
  SELECT "hash" INTO hash_previo FROM "bitacora" ORDER BY "id" DESC LIMIT 1;
  NEW."hash_anterior" := COALESCE(hash_previo, repeat('0', 64));
  NEW."hash" := bitacora_calcular_hash(NEW."hash_anterior", NEW);
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "bitacora_encadenar" BEFORE INSERT ON "bitacora"
  FOR EACH ROW EXECUTE FUNCTION bitacora_encadenar();

-- Recorre la cadena. Devuelve una fila: si es válida, cuántas filas revisó y la primera rota (si hay).
CREATE FUNCTION bitacora_verificar() RETURNS TABLE ("valida" boolean, "revisadas" bigint, "id_roto" bigint) AS $$
DECLARE
  fila "bitacora";
  hash_esperado text := repeat('0', 64);
  cantidad_revisadas bigint := 0;
BEGIN
  FOR fila IN SELECT * FROM "bitacora" ORDER BY "id" LOOP
    IF fila."hash_anterior" <> hash_esperado
       OR fila."hash" <> bitacora_calcular_hash(fila."hash_anterior", fila) THEN
      RETURN QUERY SELECT false, cantidad_revisadas, fila."id";
      RETURN;
    END IF;
    hash_esperado := fila."hash";
    cantidad_revisadas := cantidad_revisadas + 1;
  END LOOP;
  RETURN QUERY SELECT true, cantidad_revisadas, NULL::bigint;
END
$$ LANGUAGE plpgsql STABLE;

-- ───────────────────────────── Reglas de negocio en la base (04 §4) ─────────────────────────────

-- hallazgos.origen = informes_auditoria.origen
CREATE FUNCTION hallazgos_verificar_origen() RETURNS trigger AS $$
DECLARE
  origen_informe text;
BEGIN
  SELECT "origen" INTO origen_informe FROM "informes_auditoria" WHERE "id" = NEW."informe_id";
  IF origen_informe IS DISTINCT FROM NEW."origen" THEN
    RAISE EXCEPTION 'el origen del hallazgo (%) debe coincidir con el del informe (%)', NEW."origen", origen_informe
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "hallazgos_verificar_origen" BEFORE INSERT OR UPDATE OF "origen", "informe_id" ON "hallazgos"
  FOR EACH ROW EXECUTE FUNCTION hallazgos_verificar_origen();

-- Un informe solo se elimina en borrador o devuelto.
CREATE FUNCTION informes_proteger_eliminacion() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (NEW."eliminado_en" IS NOT NULL AND OLD."eliminado_en" IS NULL) THEN
    IF OLD."estado" NOT IN ('borrador', 'devuelto') THEN
      RAISE EXCEPTION 'el informe % no se puede eliminar en estado %', OLD."codigo", OLD."estado"
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "informes_proteger_actualizacion" BEFORE UPDATE OF "eliminado_en" ON "informes_auditoria"
  FOR EACH ROW EXECUTE FUNCTION informes_proteger_eliminacion();
CREATE TRIGGER "informes_proteger_borrado" BEFORE DELETE ON "informes_auditoria"
  FOR EACH ROW EXECUTE FUNCTION informes_proteger_eliminacion();

-- Un cargo con hallazgos no se elimina.
CREATE FUNCTION cargos_proteger_eliminacion() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."eliminado_en" IS NOT NULL AND OLD."eliminado_en" IS NULL))
     AND EXISTS (SELECT 1 FROM "hallazgos" WHERE "cargo_id" = OLD."id") THEN
    RAISE EXCEPTION 'el cargo % tiene hallazgos y no se puede eliminar', OLD."area"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "cargos_proteger_actualizacion" BEFORE UPDATE OF "eliminado_en" ON "cargos"
  FOR EACH ROW EXECUTE FUNCTION cargos_proteger_eliminacion();
CREATE TRIGGER "cargos_proteger_borrado" BEFORE DELETE ON "cargos"
  FOR EACH ROW EXECUTE FUNCTION cargos_proteger_eliminacion();

-- Un papel de trabajo con visto bueno no se quita.
CREATE FUNCTION papeles_trabajo_proteger_eliminacion() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."eliminado_en" IS NOT NULL AND OLD."eliminado_en" IS NULL))
     AND OLD."revisado_en" IS NOT NULL THEN
    RAISE EXCEPTION 'el papel de trabajo revisado % no se puede quitar', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "papeles_trabajo_proteger_actualizacion" BEFORE UPDATE OF "eliminado_en" ON "papeles_trabajo"
  FOR EACH ROW EXECUTE FUNCTION papeles_trabajo_proteger_eliminacion();
CREATE TRIGGER "papeles_trabajo_proteger_borrado" BEFORE DELETE ON "papeles_trabajo"
  FOR EACH ROW EXECUTE FUNCTION papeles_trabajo_proteger_eliminacion();

-- Una evidencia de un entregable aprobado no se quita (se versiona).
CREATE FUNCTION evidencias_proteger_eliminacion() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."eliminado_en" IS NOT NULL AND OLD."eliminado_en" IS NULL))
     AND EXISTS (
       SELECT 1 FROM "entregables_hallazgo" e WHERE e."id" = OLD."entregable_id" AND e."estado" = 'aprobado'
     ) THEN
    RAISE EXCEPTION 'la evidencia % pertenece a un entregable aprobado', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "evidencias_proteger_actualizacion" BEFORE UPDATE OF "eliminado_en" ON "evidencias"
  FOR EACH ROW EXECUTE FUNCTION evidencias_proteger_eliminacion();
CREATE TRIGGER "evidencias_proteger_borrado" BEFORE DELETE ON "evidencias"
  FOR EACH ROW EXECUTE FUNCTION evidencias_proteger_eliminacion();

-- Un plan solo se elimina en borrador.
CREATE FUNCTION planes_proteger_eliminacion() RETURNS trigger AS $$
BEGIN
  IF NEW."eliminado_en" IS NOT NULL AND OLD."eliminado_en" IS NULL AND OLD."estado" <> 'borrador' THEN
    RAISE EXCEPTION 'el plan % solo se puede eliminar en borrador', OLD."anio"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER "planes_proteger_actualizacion" BEFORE UPDATE OF "eliminado_en" ON "planes_auditoria"
  FOR EACH ROW EXECUTE FUNCTION planes_proteger_eliminacion();
