/**
 * Datos del PAAR 2027 de la cooperativa ficticia COAC Horizonte Andino Ltda., tomados del Excel de
 * ejemplo (`e2e/fixtures/PAAR_ejemplo.xlsx`). Todo es ficticio. Sirven para la semilla de
 * demostración y para las pruebas del importador (T-405): 12 unidades, 15 actividades y 4 650 horas.
 */

export const CODIGOS_EQUIPO = ['JA', 'A1', 'A2', 'AI'] as const;
export type CodigoEquipo = (typeof CODIGOS_EQUIPO)[number];

export interface UnidadAuditablePlan {
  readonly codigo: string;
  readonly nombre: string;
  readonly duenoProceso: string;
  readonly normativa: string;
  readonly impacto: number;
  readonly probabilidad: number;
  readonly ultimaAuditoria: string;
  readonly esNormativa: boolean;
  readonly justificacion: string;
}

export const UNIDADES_2027: readonly UnidadAuditablePlan[] = [
  {
    codigo: 'U4',
    nombre: 'Tecnología: core, app y ciberseguridad',
    duenoProceso: 'Jefatura de TI',
    normativa: 'Res. SEPS 2023-008',
    impacto: 5,
    probabilidad: 4,
    ultimaAuditoria: 'Nunca',
    esNormativa: true,
    justificacion: 'Migración del core y app en marzo; afecta a 31.500 socios; nunca auditada',
  },
  {
    codigo: 'U1',
    nombre: 'Crédito: otorgamiento y desembolso',
    duenoProceso: 'Gerencia de Negocios',
    normativa: 'Calificación de activos de riesgo',
    impacto: 5,
    probabilidad: 4,
    ultimaAuditoria: '2025',
    esNormativa: true,
    justificacion: '72 % de cartera en micro; reprogramaciones; 2 vocales con créditos',
  },
  {
    codigo: 'U2',
    nombre: 'Recuperación y cobranza',
    duenoProceso: 'Jefatura de Cobranzas',
    normativa: 'Calificación de activos de riesgo',
    impacto: 4,
    probabilidad: 5,
    ultimaAuditoria: '2024',
    esNormativa: false,
    justificacion: 'Mora 6,4 % ya materializada; 380 deudores afectados por inundaciones',
  },
  {
    codigo: 'U3',
    nombre: 'Prevención de lavado de activos',
    duenoProceso: 'Oficial de Cumplimiento',
    normativa: 'Res. JPRF-T-2025-0158',
    impacto: 5,
    probabilidad: 3,
    ultimaAuditoria: '2026',
    esNormativa: true,
    justificacion: 'Sanción grave posible; nuevos canales digitales',
  },
  {
    codigo: 'U7',
    nombre: 'Gestión integral de riesgos',
    duenoProceso: 'Unidad de Riesgos',
    normativa: 'Normas de riesgos JPRF',
    impacto: 4,
    probabilidad: 3,
    ultimaAuditoria: '2024',
    esNormativa: true,
    justificacion: 'Concentración agrícola y riesgo climático',
  },
  {
    codigo: 'U6',
    nombre: 'Tesorería, inversiones y liquidez',
    duenoProceso: 'Gerencia Financiera',
    normativa: 'Normas de liquidez',
    impacto: 4,
    probabilidad: 3,
    ultimaAuditoria: '2025',
    esNormativa: false,
    justificacion: 'Mora creciente presiona la liquidez',
  },
  {
    codigo: 'U11',
    nombre: 'Gobierno cooperativo y ética',
    duenoProceso: 'Consejos y Gerencia',
    normativa: 'Res. SEPS 2024-0188',
    impacto: 4,
    probabilidad: 3,
    ultimaAuditoria: 'Nunca',
    esNormativa: true,
    justificacion: 'Reglamento tardío; conflictos de interés; nunca auditada',
  },
  {
    codigo: 'U10',
    nombre: 'Adquisiciones y proveedores',
    duenoProceso: 'Administración',
    normativa: 'Reglamento de compras',
    impacto: 3,
    probabilidad: 3,
    ultimaAuditoria: '2023',
    esNormativa: false,
    justificacion: 'Contratos de la migración tecnológica',
  },
  {
    codigo: 'U8',
    nombre: 'Contabilidad y estados financieros',
    duenoProceso: 'Contador General',
    normativa: 'Catálogo de cuentas SEPS',
    impacto: 4,
    probabilidad: 2,
    ultimaAuditoria: '2026',
    esNormativa: true,
    justificacion: 'Alto impacto; controles probados en 2026',
  },
  {
    codigo: 'U12',
    nombre: 'Balance social, ESG y conducta de mercado',
    duenoProceso: 'Responsable de conducta',
    normativa: 'LOEPS y Res. SEPS 2023-0164',
    impacto: 3,
    probabilidad: 3,
    ultimaAuditoria: 'Nunca',
    esNormativa: true,
    justificacion: 'Obligatorio por LOEPS; nunca auditada',
  },
  {
    codigo: 'U5',
    nombre: 'Captaciones y depósitos a plazo',
    duenoProceso: 'Gerencia de Negocios',
    normativa: 'Normas de liquidez',
    impacto: 4,
    probabilidad: 2,
    ultimaAuditoria: '2025',
    esNormativa: false,
    justificacion: 'Alto impacto en liquidez; sin alertas',
  },
  {
    codigo: 'U9',
    nombre: 'Talento humano y nómina',
    duenoProceso: 'Talento Humano',
    normativa: 'Código del Trabajo',
    impacto: 3,
    probabilidad: 2,
    ultimaAuditoria: '2023',
    esNormativa: false,
    justificacion: 'Efecto operativo acotado',
  },
];

export interface ActividadPlanDatos {
  /** Código de la unidad auditable; `null` en las actividades normativas sin unidad. */
  readonly codigoUnidad: string | null;
  readonly codigo: string;
  readonly nombre: string;
  readonly objetivo: string;
  readonly tipo: 'basada_en_riesgo' | 'normativa';
  /** Meses de ejecución (1 a 12). Vacío cuando la fecha la fija la SEPS. */
  readonly meses: readonly number[];
  readonly textoPeriodo: string | null;
  readonly horas: Readonly<Record<CodigoEquipo, number>>;
}

const horas = (JA: number, A1: number, A2: number, AI: number): Record<CodigoEquipo, number> => ({
  JA,
  A1,
  A2,
  AI,
});

export const ACTIVIDADES_2027: readonly ActividadPlanDatos[] = [
  {
    codigoUnidad: 'U4',
    codigo: 'U4',
    nombre: 'Tecnología y ciberseguridad',
    objetivo: 'Evaluar la migración del core y la seguridad de la app',
    tipo: 'basada_en_riesgo',
    meses: [3, 4, 5],
    textoPeriodo: 'Mar–may',
    horas: horas(120, 0, 0, 480),
  },
  {
    codigoUnidad: 'U1',
    codigo: 'U1',
    nombre: 'Crédito',
    objetivo: 'Verificar que el otorgamiento cumpla políticas y límites',
    tipo: 'basada_en_riesgo',
    meses: [4, 5, 6],
    textoPeriodo: 'Abr–jun',
    horas: horas(80, 320, 0, 120),
  },
  {
    codigoUnidad: 'U2',
    codigo: 'U2',
    nombre: 'Cobranza',
    objetivo: 'Evaluar la gestión de mora y las reprogramaciones',
    tipo: 'basada_en_riesgo',
    meses: [6, 7],
    textoPeriodo: 'Jun–jul',
    horas: horas(0, 80, 340, 0),
  },
  {
    codigoUnidad: 'U7',
    codigo: 'U7',
    nombre: 'Gestión de riesgos',
    objetivo: 'Evaluar la medición de riesgos de crédito, liquidez y operativo',
    tipo: 'basada_en_riesgo',
    meses: [9, 10],
    textoPeriodo: 'Sep–oct',
    horas: horas(80, 240, 0, 0),
  },
  {
    codigoUnidad: 'U6',
    codigo: 'U6',
    nombre: 'Tesorería y liquidez',
    objetivo: 'Verificar la gestión de liquidez e inversiones',
    tipo: 'basada_en_riesgo',
    meses: [8, 9],
    textoPeriodo: 'Ago–sep',
    horas: horas(60, 0, 240, 0),
  },
  {
    codigoUnidad: 'U11',
    codigo: 'U11',
    nombre: 'Gobierno y ética',
    objetivo: 'Evaluar el cumplimiento del Reglamento de Buen Gobierno',
    tipo: 'basada_en_riesgo',
    meses: [7, 8],
    textoPeriodo: 'Jul–ago',
    horas: horas(200, 0, 80, 0),
  },
  {
    codigoUnidad: 'U10',
    codigo: 'U10',
    nombre: 'Adquisiciones',
    objetivo: 'Verificar la transparencia de las compras',
    tipo: 'basada_en_riesgo',
    meses: [10],
    textoPeriodo: 'Oct',
    horas: horas(0, 0, 220, 0),
  },
  {
    codigoUnidad: 'U8',
    codigo: 'U8',
    nombre: 'Contabilidad y EE. FF.',
    objetivo: 'Validar la razonabilidad de los estados financieros',
    tipo: 'basada_en_riesgo',
    meses: [1, 2],
    textoPeriodo: 'Ene–feb',
    horas: horas(0, 220, 0, 0),
  },
  {
    codigoUnidad: 'U12',
    codigo: 'U12',
    nombre: 'Balance social y conducta',
    objetivo: 'Evaluar el balance social y el trato a los socios',
    tipo: 'basada_en_riesgo',
    meses: [10, 11],
    textoPeriodo: 'Oct–nov',
    horas: horas(80, 0, 120, 0),
  },
  {
    codigoUnidad: 'U5',
    codigo: 'U5',
    nombre: 'Captaciones',
    objetivo: 'Verificar el registro y la custodia de depósitos',
    tipo: 'basada_en_riesgo',
    meses: [2, 3],
    textoPeriodo: 'Feb–mar',
    horas: horas(0, 180, 0, 0),
  },
  {
    codigoUnidad: 'U9',
    codigo: 'U9',
    nombre: 'Talento humano',
    objetivo: 'Verificar la nómina y la segregación de funciones',
    tipo: 'basada_en_riesgo',
    meses: [11],
    textoPeriodo: 'Nov',
    horas: horas(0, 0, 140, 0),
  },
  // Actividades normativas de la SEPS.
  {
    codigoUnidad: 'U3',
    codigo: 'U3',
    nombre: 'Prevención de lavado de activos',
    objetivo: 'Cumplir el trabajo normativo de prevención de lavado de activos',
    tipo: 'normativa',
    meses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    textoPeriodo: 'Todo el año, informes trimestrales',
    horas: horas(0, 0, 0, 500),
  },
  {
    codigoUnidad: null,
    codigo: 'N1',
    nombre: 'Revisión de EE. FF. para la SEPS',
    objetivo: 'Revisar los estados financieros que se remiten a la SEPS',
    tipo: 'normativa',
    meses: [1, 2, 7],
    textoPeriodo: 'Ene–feb y jul',
    horas: horas(0, 300, 0, 0),
  },
  {
    codigoUnidad: null,
    codigo: 'N2',
    nombre: 'Plan de recuperación',
    objetivo: 'Cumplir el calendario del plan de recuperación exigido por la SEPS',
    tipo: 'normativa',
    meses: [],
    textoPeriodo: 'Según calendario SEPS',
    horas: horas(250, 0, 0, 0),
  },
  {
    codigoUnidad: null,
    codigo: 'N3',
    nombre: 'Conducta de mercado',
    objetivo: 'Verificar la conducta de mercado de forma semestral',
    tipo: 'normativa',
    meses: [6, 12],
    textoPeriodo: 'Semestral',
    horas: horas(0, 0, 200, 0),
  },
];

/** Horas de seguimiento de recomendaciones y de informes a consejos, por integrante. */
export const HORAS_ADICIONALES_2027: Readonly<
  Record<CodigoEquipo, { readonly seguimiento: number; readonly informes: number }>
> = {
  JA: { seguimiento: 100, informes: 448 },
  A1: { seguimiento: 77, informes: 0 },
  A2: { seguimiento: 77, informes: 0 },
  AI: { seguimiento: 316, informes: 0 },
};

export const CAPACIDAD_2027 = {
  personas: 4,
  diasLaborables: 234,
  horasPorDia: 8,
  horasCapacitacion: 80,
  porcentajeAdministracion: 10,
  porcentajeReserva: 10,
} as const;

export const OBJETIVOS_2027: readonly string[] = [
  'Dar seguridad razonable sobre los riesgos críticos: tecnología, crédito y cobranza.',
  'Cumplir el 100 % de las actividades normativas de la SEPS.',
  'Elevar el cumplimiento del PAAR del 71 % a al menos 90 %.',
  'Dar seguimiento a todas las recomendaciones abiertas.',
  'Incluir un trabajo de gobierno y ética y otro de balance social y ESG.',
];

export const BRECHAS_2027: readonly string[] = [
  'Un solo auditor informático y sin analítica de datos.',
  '5 agencias sin visita de auditoría.',
  'Presupuesto del pentest pendiente de aprobación.',
];

/** Pares {etiqueta, valor} del contexto de la cooperativa (portada del PAAR). */
export const CONTEXTO_2027: readonly { readonly etiqueta: string; readonly valor: string }[] = [
  { etiqueta: 'Segmento', valor: '2' },
  { etiqueta: 'Activos', valor: 'USD 58,4 millones' },
  { etiqueta: 'Cartera', valor: 'USD 41,2 M; 72 % microcrédito agrícola y comercial' },
  { etiqueta: 'Morosidad', valor: '6,4 %; reprogramaciones en aumento' },
  { etiqueta: 'Socios / agencias', valor: '31.500 socios; 8 agencias en Sierra y Amazonía' },
  { etiqueta: 'Tecnología', valor: 'Migración del core en curso; app móvil en marzo de 2027' },
  {
    etiqueta: 'Gobierno',
    valor: 'Reglamento de Buen Gobierno adecuado tarde; 2 vocales con créditos vigentes',
  },
  {
    etiqueta: 'Equipo de auditoría',
    valor: 'Jefe, 2 auditores y 1 auditor informático; PAAR anterior cumplido al 71 %',
  },
  {
    etiqueta: 'Marco',
    valor: 'Normas Globales IIA 2024 (Est. 9.4); Res. SEPS 2023-008 (Arts. 19 y 22)',
  },
  { etiqueta: 'Aprobación', valor: 'Consejo de Vigilancia; envío a la SEPS hasta el 15/12/2026' },
];

/** Total de horas de las actividades de un plan (auditorías basadas en riesgo y normativas). */
export function totalHoras(actividades: readonly ActividadPlanDatos[]): number {
  return actividades.reduce(
    (suma, actividad) => suma + Object.values(actividad.horas).reduce((a, b) => a + b, 0),
    0,
  );
}
