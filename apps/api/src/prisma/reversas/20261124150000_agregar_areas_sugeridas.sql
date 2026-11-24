-- REVERSA de la migración 20261124150000_agregar_areas_sugeridas (ADR-069).
--
-- Prisma no tiene «migración hacia atrás». Este archivo hace lo contrario de la migración:
-- elimina la tabla del catálogo de áreas sugeridas. No toca cargos, titulares ni hallazgos: el catálogo
-- solo sugería nombres y ningún dato depende de él.
--
-- Cómo usarla (después de volver al código anterior con `git checkout antes-catalogo-cargos`):
--   1. Haga un respaldo (Administración → Respaldos).
--   2. Ejecute este archivo contra la base:  psql "<conexión del propietario>" -f <este archivo>
--   3. Quite la fila de la migración para que Prisma no la dé por aplicada:
--        DELETE FROM "_prisma_migrations" WHERE migration_name = '20261124150000_agregar_areas_sugeridas';
--
-- El paso 3 es obligatorio: sin él, una migración futura creería que la tabla sigue existiendo.

DROP TABLE IF EXISTS "areas_sugeridas";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261124150000_agregar_areas_sugeridas';
