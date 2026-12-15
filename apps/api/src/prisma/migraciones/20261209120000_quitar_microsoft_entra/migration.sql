-- Quita Microsoft Entra ID como método de ingreso. Si todavía hay cuentas con ese origen, la migración se detiene:
-- decida antes qué pasa con cada una (por ejemplo, pasarla a LDAP si ya existe en el directorio).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "usuarios" WHERE "origen_autenticacion" = 'entra') THEN
    RAISE EXCEPTION 'Hay cuentas con origen Microsoft Entra ID: cámbielas antes de migrar';
  END IF;
END $$;

ALTER TABLE "usuarios" DROP CONSTRAINT "usuarios_origen_autenticacion";

ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_origen_autenticacion" CHECK ("origen_autenticacion" IN ('local', 'ldap'));
