-- Las áreas pueden apagarse para hallazgos. Las existentes siguen activas; las nuevas que llegan del AD nacen apagadas (plan de áreas).
ALTER TABLE "cargos" ADD COLUMN "usa_para_hallazgos" BOOLEAN NOT NULL DEFAULT true;
