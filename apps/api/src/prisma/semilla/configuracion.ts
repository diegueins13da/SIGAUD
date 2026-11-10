import type { ClaveReglaAlerta } from '@sigaud/shared';
import { type ContextoSemilla } from './contexto.js';
import type { CodigoEquipo } from './datos-plan-2027.js';

/** Criterios de la escala 5×5 de la cooperativa de demostración (Excel de ejemplo, hoja "Escalas"). */
const ESCALA_IMPACTO = [
  { valor: 1, nombre: 'Muy bajo', criterio: 'No significativo' },
  { valor: 2, nombre: 'Bajo', criterio: 'Pérdida < 1 %; efecto acotado' },
  { valor: 3, nombre: 'Medio', criterio: 'Pérdida 1–2 %; incumplimiento interno relevante' },
  {
    valor: 4,
    nombre: 'Alto',
    criterio: 'Pérdida 2–5 %; observación SEPS; daño reputacional regional',
  },
  {
    valor: 5,
    nombre: 'Muy alto',
    criterio: 'Pérdida > 5 % del patrimonio; sanción grave; afectación masiva',
  },
] as const;

const ESCALA_PROBABILIDAD = [
  { valor: 1, nombre: 'Muy bajo', criterio: 'Raro: sin antecedentes' },
  { valor: 2, nombre: 'Bajo', criterio: 'Improbable: controles probados' },
  { valor: 3, nombre: 'Medio', criterio: 'Posible: últimos 3 años' },
  { valor: 4, nombre: 'Alto', criterio: 'Probable: alertas vigentes' },
  { valor: 5, nombre: 'Muy alto', criterio: 'Casi cierto: ocurrió en el último año' },
] as const;

/** Niveles por defecto (04 §7): Bajo 1 / Medio 5 / Alto 10 / Crítico 16. */
const NIVELES_RIESGO = [
  {
    nombre: 'Bajo',
    desdePuntaje: 1,
    color: 'verde',
    frecuenciaAuditoria: 'Según criterio de la Jefatura',
  },
  {
    nombre: 'Medio',
    desdePuntaje: 5,
    color: 'amarillo',
    frecuenciaAuditoria: 'Al menos cada 3 años o cuando lo exija la norma',
  },
  { nombre: 'Alto', desdePuntaje: 10, color: 'naranja', frecuenciaAuditoria: 'Cada 1 a 2 años' },
  { nombre: 'Crítico', desdePuntaje: 16, color: 'rojo', frecuenciaAuditoria: 'Cada año' },
] as const;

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
    responsable: 'AI',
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
    responsable: 'JA',
  },
  {
    nombre: 'Conducta de mercado',
    periodicidad: 'Semestral',
    horasSugeridas: 200,
    responsable: 'A2',
  },
];

const INDICADORES: readonly {
  clave: string;
  nombre: string;
  criterio: string;
  operador: '>=' | '<=';
  meta: number;
}[] = [
  {
    clave: 'cumplimiento',
    nombre: 'Cumplimiento del PAAR',
    criterio: 'Trabajos terminados / planificados',
    operador: '>=',
    meta: 90,
  },
  {
    clave: 'cobertura',
    nombre: 'Cobertura de unidades críticas',
    criterio: 'Unidades de nivel crítico auditadas en el año',
    operador: '>=',
    meta: 100,
  },
  {
    clave: 'normativas_a_tiempo',
    nombre: 'Actividades normativas SEPS a tiempo',
    criterio: 'Actividades normativas entregadas en plazo',
    operador: '>=',
    meta: 100,
  },
  {
    clave: 'informes_30_dias',
    nombre: 'Informes emitidos ≤ 30 días tras el trabajo de campo',
    criterio: 'Informes emitidos dentro de 30 días',
    operador: '>=',
    meta: 90,
  },
  {
    clave: 'recomendaciones_en_plazo',
    nombre: 'Recomendaciones implementadas en plazo',
    criterio: 'Hallazgos cerrados dentro de la fecha compromiso',
    operador: '>=',
    meta: 80,
  },
  {
    clave: 'desviacion_horas',
    nombre: 'Desviación de horas reales vs planificadas',
    criterio: 'Diferencia porcentual entre horas reales y planificadas',
    operador: '<=',
    meta: 10,
  },
];

const REGLAS_ALERTA: readonly {
  clave: ClaveReglaAlerta;
  dias: number | null;
  rolesCopia: string[];
  asunto: string;
  cuerpo: string;
}[] = [
  {
    clave: 'informe_emitido',
    dias: null,
    rolesCopia: ['auditor'],
    asunto: 'Informe {codigo}: presente su plan de acción',
    cuerpo: 'Se emitió el informe {codigo}. Tiene hallazgos a su cargo que requieren su respuesta.',
  },
  {
    clave: 'sin_plan_despues_de',
    dias: 10,
    rolesCopia: ['auditor'],
    asunto: 'Hallazgo {codigo}: aún sin plan de acción',
    cuerpo: 'Han pasado {dias} días desde la emisión y el hallazgo no tiene plan de acción.',
  },
  {
    clave: 'por_vencer',
    dias: 15,
    rolesCopia: [],
    asunto: 'Hallazgo {codigo}: vence en {dias} días',
    cuerpo: 'La fecha compromiso del hallazgo {codigo} vence pronto.',
  },
  {
    clave: 'vencido',
    dias: null,
    rolesCopia: ['auditor'],
    asunto: 'Hallazgo {codigo}: vencido',
    cuerpo: 'La fecha compromiso del hallazgo {codigo} ya venció.',
  },
  {
    clave: 'escalamiento_vencido',
    dias: 30,
    rolesCopia: ['gerencia', 'jefatura_auditoria'],
    asunto: 'Hallazgo {codigo}: vencido hace más de {dias} días',
    cuerpo: 'El hallazgo {codigo} sigue vencido. Se informa a la Gerencia y a Auditoría Interna.',
  },
  {
    clave: 'cambio_titular',
    dias: null,
    rolesCopia: ['auditor'],
    asunto: 'Traspaso de hallazgos del cargo {cargo}',
    cuerpo: 'Se le traspasaron los hallazgos abiertos del cargo {cargo}. Confirme su recepción.',
  },
  {
    clave: 'solicitud_aprobacion',
    dias: null,
    rolesCopia: [],
    asunto: 'Tiene una solicitud por aprobar',
    cuerpo: 'Hay una solicitud que espera su decisión en SIGAUD.',
  },
  {
    clave: 'resumen_semanal',
    dias: null,
    rolesCopia: [],
    asunto: 'Resumen semanal de sus hallazgos',
    cuerpo: 'Estos son sus hallazgos abiertos y los próximos vencimientos.',
  },
];

/** Datos de la cooperativa, metodología de riesgo, indicadores, alertas y catálogo normativo. */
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

  await prisma.configuracionAuditoria.create({
    data: {
      id: 1,
      tamanoEscala: 5,
      organoAprobador: 'Consejo de Vigilancia',
      firmaElabora: 'Jefe de Auditoría Interna',
      firmaAprueba: 'Presidente del Consejo de Vigilancia',
      fechaLimiteEnvio: '15/12',
    },
  });

  await prisma.puntoEscalaRiesgo.createMany({
    data: [
      ...ESCALA_IMPACTO.map((punto) => ({ eje: 'impacto', ...punto })),
      ...ESCALA_PROBABILIDAD.map((punto) => ({ eje: 'probabilidad', ...punto })),
    ],
  });
  await prisma.nivelRiesgo.createMany({
    data: NIVELES_RIESGO.map((nivel, orden) => ({ ...nivel, orden })),
  });

  await prisma.actividadNormativa.createMany({
    data: ACTIVIDADES_NORMATIVAS.map(({ responsable, ...actividad }) => ({
      ...actividad,
      integranteResponsableId: integrantes[responsable],
    })),
  });

  await prisma.definicionIndicador.createMany({
    data: INDICADORES.map((indicador) => ({ ...indicador, tipo: 'automatico' })),
  });

  await prisma.reglaAlerta.createMany({
    data: REGLAS_ALERTA.map((regla) => ({
      clave: regla.clave,
      dias: regla.dias,
      rolesCopia: regla.rolesCopia,
      asuntoPlantilla: regla.asunto,
      cuerpoPlantilla: regla.cuerpo,
    })),
  });

  await prisma.configuracionSistema.create({
    data: { clave: 'zona_horaria', valor: 'America/Guayaquil' },
  });
  // En la demostración el doble factor es opcional para que todos puedan ingresar solo con la
  // contraseña "demo"; por defecto el producto lo exige a los roles de auditoría y al Administrador.
  await prisma.configuracionSistema.create({
    data: {
      clave: 'autenticacion',
      valor: {
        cuentasLocales: true,
        ldap: { habilitado: false },
        entra: { habilitado: false },
        politicaDobleFactor: 'opcional',
        inactividadMinutos: 30,
      },
    },
  });
}
