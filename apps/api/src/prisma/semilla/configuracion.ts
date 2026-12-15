import { type ContextoSemilla } from './contexto.js';
import type { CodigoEquipo } from './datos-plan-2027.js';

const ACTIVIDADES_NORMATIVAS: readonly {
  nombre: string;
  periodicidad: string;
  horasSugeridas: number;
  responsable: CodigoEquipo;
}[] = [
  {
    nombre: 'Prevención de lavado de activos',
    periodicidad: 'Todo el año, informes trimestrales',
    horasSugeridas: 500,
    responsable: 'A3',
  },
  {
    nombre: 'Revisión de EE. FF. para la SEPS',
    periodicidad: 'Ene–feb y jul',
    horasSugeridas: 300,
    responsable: 'A1',
  },
  {
    nombre: 'Plan de recuperación',
    periodicidad: 'Según calendario SEPS',
    horasSugeridas: 250,
    responsable: 'AI',
  },
  {
    nombre: 'Conducta de mercado',
    periodicidad: 'Semestral',
    horasSugeridas: 200,
    responsable: 'A2',
  },
];

/**
 * Datos propios de la cooperativa de demostración: su identidad, la fecha límite de envío al ente de
 * control y el catálogo de actividades normativas. El resto de la configuración (escala, niveles,
 * indicadores, alertas y roles) llega de `cargarConfiguracionPorDefecto`, igual que en una instalación real.
 */
export async function sembrarConfiguracion(contexto: ContextoSemilla): Promise<void> {
  const { prisma, integrantes } = contexto;

  await prisma.organizacion.create({
    data: {
      id: 1,
      nombre: 'COAC Horizonte Andino Ltda.',
      nombreCorto: 'Horizonte Andino',
      ruc: '1790000000001',
      ciudad: 'Riobamba',
      segmento: '2',
      siglaEnteControl: 'SEPS',
      nombreEnteControl: 'Superintendencia de Economía Popular y Solidaria',
      referenciaActivos: 'USD 58,4 millones',
      referenciaCartera: 'USD 41,2 M; 72 % microcrédito agrícola y comercial',
      referenciaMorosidad: '6,4 %',
      referenciaSocios: '31.500 socios',
      referenciaAgencias: '8 agencias en Sierra y Amazonía',
    },
  });
  await prisma.configuracionAuditoria.update({
    where: { id: 1 },
    data: { fechaLimiteEnvio: '15/12' },
  });
  await prisma.actividadNormativa.createMany({
    data: ACTIVIDADES_NORMATIVAS.map(({ responsable, ...actividad }) => ({
      ...actividad,
      integranteResponsableId: integrantes[responsable],
    })),
  });
}
