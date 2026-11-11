-- DropIndex
DROP INDEX "planes_auditoria_anio_key";

-- CreateIndex
CREATE INDEX "planes_auditoria_anio_idx" ON "planes_auditoria"("anio");

-- El año es único entre los planes vigentes: eliminar un borrador libera el año para crear otro.
CREATE UNIQUE INDEX "planes_auditoria_anio_vigente_key" ON "planes_auditoria"("anio") WHERE "eliminado_en" IS NULL;
