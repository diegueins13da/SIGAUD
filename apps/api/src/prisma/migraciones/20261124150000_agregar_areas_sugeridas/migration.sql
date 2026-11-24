-- Catálogo de áreas habituales de una cooperativa, que se ofrecen como sugerencia al crear un cargo (ADR-069).
-- No crea cargos: solo sugiere nombres. Para deshacer este cambio vea `apps/api/src/prisma/reversas/`.

-- CreateTable
CREATE TABLE "areas_sugeridas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre" TEXT NOT NULL,
    "denominacion" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "orden" SMALLINT NOT NULL,

    CONSTRAINT "areas_sugeridas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "areas_sugeridas_nombre_key" ON "areas_sugeridas"("nombre");

-- Datos iniciales: áreas habituales en cooperativas de ahorro y crédito (genéricas, no de una cooperativa en particular).
INSERT INTO "areas_sugeridas" ("nombre", "denominacion", "descripcion", "orden") VALUES
  ('Gerencia General', 'Gerente General', 'Dirección ejecutiva de la cooperativa.', 1),
  ('Gerencia Financiera', 'Gerente Financiero', 'Liquidez, inversiones, presupuesto y estados financieros.', 2),
  ('Gerencia de Negocios', 'Gerente de Negocios', 'Colocación de crédito, captaciones y metas comerciales.', 3),
  ('Contabilidad', 'Contador General', 'Registros contables, estados financieros e impuestos.', 4),
  ('Tesorería', 'Tesorero', 'Efectivo, bancos, liquidez y pagos.', 5),
  ('Tecnología de la Información', 'Jefe de Tecnología', 'Sistemas, infraestructura, soporte y continuidad del servicio.', 6),
  ('Seguridad de la Información', 'Oficial de Seguridad de la Información', 'Políticas y controles de seguridad informática.', 7),
  ('Cumplimiento', 'Oficial de Cumplimiento', 'Prevención de lavado de activos y cumplimiento de la normativa.', 8),
  ('Riesgos', 'Jefe de Riesgos', 'Gestión integral de riesgos de crédito, liquidez, mercado y operativo.', 9),
  ('Crédito', 'Jefe de Crédito', 'Análisis, aprobación y desembolso de créditos.', 10),
  ('Cobranzas', 'Jefe de Cobranzas', 'Recuperación de la cartera vencida.', 11),
  ('Captaciones', 'Jefe de Captaciones', 'Ahorros, depósitos a plazo y captación de nuevos socios.', 12),
  ('Inversiones', 'Jefe de Inversiones', 'Portafolio de inversiones y control de sus límites.', 13),
  ('Operaciones', 'Jefe de Operaciones', 'Procesos operativos y de respaldo de las agencias.', 14),
  ('Atención al Socio', 'Jefe de Atención al Socio', 'Servicio, reclamos y quejas de los socios.', 15),
  ('Agencias', 'Jefe de Agencia', 'Gestión local de las oficinas de atención.', 16),
  ('Cajas', 'Jefe de Cajas', 'Ventanillas, arqueos y manejo del efectivo en las agencias.', 17),
  ('Talento Humano', 'Jefe de Talento Humano', 'Selección, nómina, capacitación y bienestar del personal.', 18),
  ('Asesoría Jurídica', 'Asesor Jurídico', 'Contratos, procesos judiciales y asuntos legales.', 19),
  ('Secretaría General', 'Secretario General', 'Actas, convocatorias y documentos de los órganos de gobierno.', 20),
  ('Planificación', 'Jefe de Planificación', 'Plan estratégico, plan operativo y presupuesto.', 21),
  ('Marketing', 'Jefe de Marketing', 'Imagen, productos y comunicación con los socios.', 22),
  ('Administración y Servicios Generales', 'Jefe Administrativo', 'Compras, inventarios, bienes y mantenimiento.', 23),
  ('Trabajo Social y Educación', 'Responsable de Educación Cooperativa', 'Educación financiera, balance social y cohesión con los socios.', 24),
  ('Seguridad y Salud Ocupacional', 'Responsable de Seguridad y Salud', 'Prevención de riesgos laborales y salud del personal.', 25),
  ('Archivo y Gestión Documental', 'Responsable de Archivo', 'Conservación y control de los documentos de la cooperativa.', 26);
