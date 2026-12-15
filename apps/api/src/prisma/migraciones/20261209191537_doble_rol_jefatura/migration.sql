-- AlterTable
ALTER TABLE "configuracion_auditoria" ADD COLUMN     "permitir_jefatura_auditora" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "doble_rol_jefatura" (
    "id" BOOLEAN NOT NULL DEFAULT true,
    "usuario_id" UUID NOT NULL,
    "creado_por" UUID,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doble_rol_jefatura_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "doble_rol_jefatura_usuario_id_key" ON "doble_rol_jefatura"("usuario_id");

-- AddForeignKey
ALTER TABLE "doble_rol_jefatura" ADD CONSTRAINT "doble_rol_jefatura_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Una sola fila posible (ADR-084 y la regla de doble rol): la clave primaria solo admite TRUE.
ALTER TABLE "doble_rol_jefatura" ADD CONSTRAINT "doble_rol_jefatura_unica" CHECK ("id");
