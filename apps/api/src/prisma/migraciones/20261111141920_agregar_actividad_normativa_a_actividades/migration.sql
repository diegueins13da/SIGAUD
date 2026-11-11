-- AlterTable
ALTER TABLE "actividades_plan" ADD COLUMN     "actividad_normativa_id" UUID;

-- CreateIndex
CREATE INDEX "actividades_plan_actividad_normativa_id_idx" ON "actividades_plan"("actividad_normativa_id");

-- AddForeignKey
ALTER TABLE "actividades_plan" ADD CONSTRAINT "actividades_plan_actividad_normativa_id_fkey" FOREIGN KEY ("actividad_normativa_id") REFERENCES "actividades_normativas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
