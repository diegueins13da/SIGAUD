-- CreateTable
CREATE TABLE "instantaneas_indicador" (
    "id" BIGSERIAL NOT NULL,
    "periodo" CHAR(7) NOT NULL,
    "clave" TEXT NOT NULL,
    "alcance" TEXT NOT NULL DEFAULT 'todos',
    "valor" DOUBLE PRECISION,
    "numerador" INTEGER,
    "denominador" INTEGER,
    "corte_el" DATE NOT NULL,
    "generada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instantaneas_indicador_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instantaneas_indicador_clave_alcance_corte_el_idx" ON "instantaneas_indicador"("clave", "alcance", "corte_el");

-- CreateIndex
CREATE UNIQUE INDEX "instantaneas_indicador_periodo_clave_alcance_key" ON "instantaneas_indicador"("periodo", "clave", "alcance");

-- Formato del periodo, del alcance y de los conteos.
ALTER TABLE "instantaneas_indicador"
  ADD CONSTRAINT "instantaneas_indicador_periodo_ck" CHECK ("periodo" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  ADD CONSTRAINT "instantaneas_indicador_alcance_ck" CHECK ("alcance" IN ('todos', 'INF', 'INT')),
  ADD CONSTRAINT "instantaneas_indicador_conteos_ck" CHECK (
    ("numerador" IS NULL AND "denominador" IS NULL)
    OR ("numerador" >= 0 AND "denominador" >= 0 AND "numerador" <= "denominador")
  );

-- Tabla de solo inserción (04 §6): una foto no se corrige ni se borra.
CREATE TRIGGER "instantaneas_indicador_solo_lectura" BEFORE UPDATE OR DELETE ON "instantaneas_indicador"
  FOR EACH ROW EXECUTE FUNCTION prohibir_cambio();
CREATE TRIGGER "instantaneas_indicador_sin_truncar" BEFORE TRUNCATE ON "instantaneas_indicador"
  FOR EACH STATEMENT EXECUTE FUNCTION prohibir_cambio();
