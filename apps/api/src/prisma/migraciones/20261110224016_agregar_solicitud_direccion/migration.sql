-- AlterTable
ALTER TABLE "actividades_plan" ADD COLUMN     "fecha_solicitud" DATE,
ADD COLUMN     "solicitada_por" TEXT;

-- AlterTable
ALTER TABLE "configuracion_auditoria" ADD COLUMN     "niveles_cobertura_obligatoria" SMALLINT NOT NULL DEFAULT 2;

-- Nuevo tipo de trabajo: solicitud específica de la dirección (el PAA tradicional las incluye).
ALTER TABLE "actividades_plan" DROP CONSTRAINT "actividades_plan_tipo";
ALTER TABLE "actividades_plan"
  ADD CONSTRAINT "actividades_plan_tipo" CHECK (
    "tipo" IN ('basada_en_riesgo', 'normativa', 'continua', 'solicitud_direccion')
  ),
  -- Quién la pidió es obligatorio en ese tipo y no tiene sentido en los demás.
  ADD CONSTRAINT "actividades_plan_solicitud" CHECK (
    ("tipo" = 'solicitud_direccion' AND "solicitada_por" IS NOT NULL)
    OR ("tipo" <> 'solicitud_direccion' AND "solicitada_por" IS NULL AND "fecha_solicitud" IS NULL)
  );

ALTER TABLE "configuracion_auditoria"
  ADD CONSTRAINT "configuracion_auditoria_niveles_cobertura" CHECK ("niveles_cobertura_obligatoria" BETWEEN 1 AND 25);
