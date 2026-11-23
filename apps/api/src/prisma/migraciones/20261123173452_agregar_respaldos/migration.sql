-- CreateTable
CREATE TABLE "respaldos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "iniciado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "terminado_en" TIMESTAMPTZ(6),
    "origen" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'en_curso',
    "archivo" TEXT,
    "tamano_bytes" BIGINT,
    "sha256" CHAR(64),
    "cifrado" BOOLEAN NOT NULL DEFAULT false,
    "incluye_configuracion" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,
    "solicitado_por" UUID,
    "eliminado_en" TIMESTAMPTZ(6),

    CONSTRAINT "respaldos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "respaldos_iniciado_en_idx" ON "respaldos"("iniciado_en" DESC);
