-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "area_pertenencia_id" UUID;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_area_pertenencia_id_fkey" FOREIGN KEY ("area_pertenencia_id") REFERENCES "cargos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Rol base «usuario» (ADR-099): una persona sin permisos de auditoría. El rol «auditado» pasa a derivarse de ser
-- responsable de un área o suplente; estos CHECK admiten la nueva clave.
ALTER TABLE "roles" DROP CONSTRAINT "roles_formato_clave",
  DROP CONSTRAINT "roles_rol_base";

ALTER TABLE "roles"
  ADD CONSTRAINT "roles_formato_clave" CHECK (
    "clave" IN ('usuario', 'auditor', 'jefatura_auditoria', 'auditado', 'gerencia', 'organo_aprobador', 'administrador')
    OR "clave" ~ '^personalizado_[a-z0-9_]+$'
  ),
  ADD CONSTRAINT "roles_rol_base" CHECK (
    ("clave" LIKE 'personalizado\_%' AND "clave_rol_base" IS NOT NULL
      AND "clave_rol_base" IN ('usuario', 'auditor', 'jefatura_auditoria', 'auditado', 'gerencia', 'organo_aprobador', 'administrador'))
    OR ("clave" NOT LIKE 'personalizado\_%' AND "clave_rol_base" IS NULL)
  );

INSERT INTO "roles" ("clave", "nombre", "descripcion", "clave_rol_base", "version")
VALUES ('usuario', 'Usuario', 'Persona de la cooperativa sin permisos de auditoría. Pasa a Auditado al ser responsable de un área.', NULL, 1)
ON CONFLICT ("clave") DO NOTHING;
