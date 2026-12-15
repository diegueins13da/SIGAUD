-- ADR-090: cada hallazgo guarda quién responde por él. Al cambiar el responsable del área, los hallazgos abiertos pasan
-- al nuevo y los cerrados conservan al anterior (trazabilidad y auditoría). Sin aceptación: el nuevo solo recibe aviso.

ALTER TABLE "hallazgos" ADD COLUMN "titular_id" UUID;

-- Hallazgos cerrados o eliminados: el responsable que cubría el área el día en que se levantaron.
UPDATE "hallazgos" h
SET "titular_id" = (
  SELECT t."id" FROM "titulares_cargo" t
  WHERE t."cargo_id" = h."cargo_id"
    AND h."creado_en"::date >= t."desde"
    AND (t."hasta" IS NULL OR h."creado_en"::date <= t."hasta")
  ORDER BY t."desde" DESC
  LIMIT 1
)
WHERE h."eliminado_en" IS NOT NULL
   OR h."estado" IN ('completado', 'riesgo_asumido', 'desestimado');

-- Hallazgos abiertos: siguen al responsable actual del área.
UPDATE "hallazgos" h
SET "titular_id" = (
  SELECT t."id" FROM "titulares_cargo" t
  WHERE t."cargo_id" = h."cargo_id" AND t."hasta" IS NULL
  ORDER BY t."desde" DESC
  LIMIT 1
)
WHERE h."titular_id" IS NULL;

-- Lo que quede sin responsable (áreas sin historial) se resuelve con el responsable que cubría el área al levantarlo.
UPDATE "hallazgos" h
SET "titular_id" = (
  SELECT t."id" FROM "titulares_cargo" t
  WHERE t."cargo_id" = h."cargo_id"
    AND h."creado_en"::date >= t."desde"
    AND (t."hasta" IS NULL OR h."creado_en"::date <= t."hasta")
  ORDER BY t."desde" DESC
  LIMIT 1
)
WHERE h."titular_id" IS NULL;

-- ADR-090: se quitan los datos del enlace de confirmación. El responsable nuevo no acepta nada.
ALTER TABLE "titulares_cargo" DROP COLUMN "confirmacion_traspaso_en",
DROP COLUMN "hash_token_traspaso",
DROP COLUMN "vence_traspaso_en";

CREATE INDEX "hallazgos_titular_id_idx" ON "hallazgos"("titular_id");

ALTER TABLE "hallazgos" ADD CONSTRAINT "hallazgos_titular_id_fkey" FOREIGN KEY ("titular_id") REFERENCES "titulares_cargo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ADR-090: un área no se elimina si alguna vez tuvo hallazgos (vigentes, cerrados o eliminados lógicamente).
-- Sustituye la regla de ADR-088, que ignoraba los hallazgos borrados lógicamente.
CREATE OR REPLACE FUNCTION cargos_proteger_eliminacion() RETURNS trigger AS $$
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
