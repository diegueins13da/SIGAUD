-- El interruptor de la cooperativa se quita (ADR-085 revisado): el doble rol se controla solo con «También es auditor».
ALTER TABLE "configuracion_auditoria" DROP COLUMN "permitir_jefatura_auditora";
