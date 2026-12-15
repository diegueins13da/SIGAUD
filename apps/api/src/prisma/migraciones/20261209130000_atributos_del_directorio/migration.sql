-- Atributos que trae el directorio activo y el momento de la última sincronización (sincronización periódica).
ALTER TABLE "usuarios"
  ADD COLUMN "atributos_directorio" JSONB,
  ADD COLUMN "sincronizado_en" TIMESTAMPTZ(6);
