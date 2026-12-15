-- ADR-088: cada área indica si nació del directorio activo o se creó localmente.
ALTER TABLE "cargos" ADD COLUMN "origen" TEXT NOT NULL DEFAULT 'local';
ALTER TABLE "cargos" ADD CONSTRAINT "cargos_origen_valido" CHECK ("origen" IN ('directorio', 'local'));
