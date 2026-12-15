-- ADR-088: un cargo solo se elimina si no tiene hallazgos vigentes. Los hallazgos borrados lógicamente no lo bloquean.
CREATE OR REPLACE FUNCTION cargos_proteger_eliminacion() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE' OR (NEW."eliminado_en" IS NOT NULL AND OLD."eliminado_en" IS NULL))
     AND EXISTS (SELECT 1 FROM "hallazgos" WHERE "cargo_id" = OLD."id" AND "eliminado_en" IS NULL) THEN
    RAISE EXCEPTION 'el cargo % tiene hallazgos y no se puede eliminar', OLD."area"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;
