-- AlterTable
ALTER TABLE "secretos_doble_factor" ADD COLUMN     "ultimo_paso_usado" BIGINT;

-- AlterTable
ALTER TABLE "sesiones" ADD COLUMN     "doble_factor_verificado_en" TIMESTAMPTZ(6),
ADD COLUMN     "reautenticada_en" TIMESTAMPTZ(6),
ADD COLUMN     "requiere_doble_factor" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "ultimo_intento_fallido_en" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "tokens_recuperacion_contrasena" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "hash_token" CHAR(64) NOT NULL,
    "expira_en" TIMESTAMPTZ(6) NOT NULL,
    "usado_en" TIMESTAMPTZ(6),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_recuperacion_contrasena_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tokens_recuperacion_contrasena_hash_token_key" ON "tokens_recuperacion_contrasena"("hash_token");

-- CreateIndex
CREATE INDEX "tokens_recuperacion_contrasena_usuario_id_idx" ON "tokens_recuperacion_contrasena"("usuario_id");

-- AddForeignKey
ALTER TABLE "tokens_recuperacion_contrasena" ADD CONSTRAINT "tokens_recuperacion_contrasena_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
