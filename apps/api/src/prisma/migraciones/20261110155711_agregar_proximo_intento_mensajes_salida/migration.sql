-- DropIndex
DROP INDEX "mensajes_salida_estado_creado_en_idx";

-- AlterTable
ALTER TABLE "mensajes_salida" ADD COLUMN     "proximo_intento_en" TIMESTAMPTZ(6);

-- CreateIndex
CREATE INDEX "mensajes_salida_estado_proximo_intento_en_creado_en_idx" ON "mensajes_salida"("estado", "proximo_intento_en", "creado_en");
