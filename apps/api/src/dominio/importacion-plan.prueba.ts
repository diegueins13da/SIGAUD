import { describe, expect, it } from 'vitest';
import {
  analizarLibro,
  horasTotales,
  type Celda,
  type ContextoDeImportacion,
  type HojaLeida,
} from './importacion-plan.js';

const EQUIPO = [
  { codigo: 'JA', nombre: 'Jefe de auditoría' },
  { codigo: 'A1', nombre: 'Auditor 1' },
  { codigo: 'AI', nombre: 'Auditor informático' },
];
const contexto: ContextoDeImportacion = {
  integrantes: EQUIPO,
  tamanoEscala: 5,
  unidadesExistentes: [],
};

const hoja = (nombre: string, filas: Celda[][]): HojaLeida => ({ nombre, filas });

const MATRIZ = hoja('Matriz riesgos', [
  ['Universo auditable y matriz de riesgos'],
  [],
  [
    'Prioridad',
    'Código',
    'Unidad auditable',
    'Dueño del proceso',
    'Normativa',
    'Impacto (I)',
    'Probabilidad (P)',
    'I×P',
    'Nivel',
    'Última auditoría',
    'Normativo',
    'Justificación',
  ],
  [
    1,
    'U4',
    'Tecnología y ciberseguridad',
    'Jefatura de TI',
    'Res. 2023-008',
    5,
    4,
    20,
    'Crítico',
    'Nunca',
    'Sí',
    'Migración del core',
  ],
  [
    2,
    'U1',
    'Crédito',
    'Gerencia de Negocios',
    'Calificación',
    5,
    4,
    20,
    'Crítico',
    2025,
    'Sí',
    '72 % micro',
  ],
  [3, 'U3', 'Prevención de lavado', 'Oficial', 'Res. 2025', 5, 3, 15, 'Alto', 2026, 'No', ''],
  [],
  ['', '', 'Escalas'],
  ['', '', 'Nivel', 'Impacto (I)', 'Probabilidad (P)'],
]);

const TRABAJOS = hoja('Trabajos', [
  ['Trabajos planificados'],
  ['JA = jefe; A1 = auditor 1; AI = informático'],
  [],
  [
    'Código',
    'Trabajo',
    'Objetivo',
    'Alcance principal',
    'Periodo',
    'JA (h)',
    'A1 (h)',
    'AI (h)',
    'Total (h)',
  ],
  [
    'U4',
    'Tecnología y ciberseguridad',
    'Evaluar la migración',
    'Conciliación',
    'Mar–may',
    120,
    0,
    480,
    600,
  ],
  ['U1', 'Crédito', 'Verificar el otorgamiento', 'Muestra', 'Abr–jun', 80, 320, 120, 520],
  ['', 'Total auditorías basadas en riesgo', '', '', '', 200, 320, 600, 1120],
  [],
  ['', 'Actividades normativas'],
  ['Código', 'Actividad', '', '', 'Periodo', 'JA (h)', 'A1 (h)', 'AI (h)', 'Total (h)'],
  ['U3', 'Prevención de lavado de activos', '', '', 'Todo el año, informes', 0, 0, 500, 500],
  ['—', 'Plan de recuperación', '', '', 'Según calendario SEPS', 250, 0, 0, 250],
  ['—', 'Conducta de mercado', '', '', 'Semestral', 0, 200, 0, 200],
  ['', 'Total actividades normativas', '', '', '', 250, 200, 500, 950],
  ['', 'Reparto normativo = proporcional'],
]);

const CRONOGRAMA = hoja('Cronograma', [
  ['Cronograma anual 2027'],
  [],
  [
    'Trabajo',
    'Nivel',
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ],
  ['U4 Tecnología y ciberseguridad', 'Crítico', '', '', 1, 1, 1, '', '', '', '', '', '', ''],
  ['U1 Crédito', 'Crítico', '', '', '', 1, 1, 1, '', '', '', '', '', ''],
  ['U3 Prevención de lavado', 'Normativo', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  ['Seguimiento de recomendaciones', 'Continuo', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
]);

describe('analizarLibro — libro completo', () => {
  const resultado = analizarLibro([MATRIZ, TRABAJOS, CRONOGRAMA], contexto, 'completo');

  it('lee las unidades de la matriz por sus encabezados y salta la tabla de escalas', () => {
    expect(resultado.unidades.map((u) => u.codigo)).toEqual(['U4', 'U1', 'U3']);
    expect(resultado.unidades[1]).toMatchObject({
      nombre: 'Crédito',
      impacto: 5,
      probabilidad: 4,
      ultimaAuditoria: '2025',
      esNormativa: true,
    });
    expect(resultado.unidades[2]?.esNormativa).toBe(false);
  });

  it('lee las tres tablas de trabajos con su tipo y las horas por persona', () => {
    expect(resultado.actividades.map((a) => [a.tipo, a.codigoUnidad, a.nombre])).toEqual([
      ['basada_en_riesgo', 'U4', 'Tecnología y ciberseguridad'],
      ['basada_en_riesgo', 'U1', 'Crédito'],
      ['normativa', 'U3', 'Prevención de lavado de activos'],
      ['normativa', null, 'Plan de recuperación'],
      ['normativa', null, 'Conducta de mercado'],
    ]);
    expect(resultado.actividades[0]?.horas).toEqual([
      { codigoIntegrante: 'JA', horas: 120 },
      { codigoIntegrante: 'AI', horas: 480 },
    ]);
    expect(horasTotales(resultado.actividades)).toBe(600 + 520 + 500 + 250 + 200);
  });

  it('toma los meses del cronograma y, sin ellos, del texto del periodo', () => {
    const porNombre = (nombre: string) => resultado.actividades.find((a) => a.nombre === nombre);
    expect(porNombre('Tecnología y ciberseguridad')?.meses).toEqual([3, 4, 5]);
    expect(porNombre('Prevención de lavado de activos')?.meses).toHaveLength(12);
    // «Semestral» se entiende solo; «Según calendario SEPS» no.
    expect(porNombre('Conducta de mercado')?.meses).toEqual([6, 12]);
    expect(porNombre('Plan de recuperación')).toMatchObject({
      meses: [],
      textoPeriodo: 'Según calendario SEPS',
    });
  });

  it('avisa lo que no se pudo importar o quedó sin meses', () => {
    const codigos = resultado.advertencias.map((a) => a.codigo);
    expect(codigos).toContain('SIN_MESES');
    // El trabajo continuo del cronograma no tiene fila en la hoja de trabajos.
    expect(codigos).toContain('CRONOGRAMA_SIN_TRABAJO');
    expect(resultado.filasCronograma).toBe(4);
    expect(resultado.advertencias.filter((a) => a.codigo === 'SIN_MESES')).toHaveLength(1);
  });
});

describe('analizarLibro — validaciones', () => {
  it('omite una unidad fuera de la escala, una repetida y una incompleta', () => {
    const matriz = hoja('Matriz', [
      ['Código', 'Unidad auditable', 'Impacto (I)', 'Probabilidad (P)'],
      ['U1', 'Crédito', 6, 2],
      ['U2', 'Cobranza', 3, 3],
      ['U2', 'Cobranza repetida', 4, 4],
      ['U3', '', 2, 2],
    ]);
    const resultado = analizarLibro([matriz], contexto, 'completo');
    expect(resultado.unidades.map((u) => u.codigo)).toEqual(['U2']);
    expect(resultado.advertencias.map((a) => a.codigo).sort()).toEqual([
      'SIN_TABLA',
      'UNIDAD_FUERA_DE_ESCALA',
      'UNIDAD_INCOMPLETA',
      'UNIDAD_REPETIDA',
    ]);
    expect(resultado.advertencias.filter((a) => a.omitida)).toHaveLength(3);
  });

  it('respeta la escala configurada (3×3 no admite un 4)', () => {
    const matriz = hoja('Matriz', [
      ['Código', 'Unidad auditable', 'Impacto (I)', 'Probabilidad (P)'],
      ['U1', 'Crédito', 4, 2],
      ['U2', 'Cobranza', 3, 3],
    ]);
    const resultado = analizarLibro([matriz], { ...contexto, tamanoEscala: 3 }, 'completo');
    expect(resultado.unidades.map((u) => u.codigo)).toEqual(['U2']);
  });

  it('un trabajo de riesgo con una unidad que no existe no se importa; uno normativo sí, sin unidad', () => {
    const trabajos = hoja('Trabajos', [
      ['Código', 'Trabajo', 'Periodo', 'JA (h)'],
      ['U9', 'Trabajo huérfano', 'Mar', 10],
      [],
      ['Actividades normativas'],
      ['Código', 'Actividad', 'Periodo', 'JA (h)'],
      ['U9', 'Normativa huérfana', 'Jun', 20],
    ]);
    const resultado = analizarLibro([trabajos], contexto, 'actividades');
    expect(resultado.actividades.map((a) => [a.nombre, a.codigoUnidad])).toEqual([
      ['Normativa huérfana', null],
    ]);
    expect(resultado.advertencias.filter((a) => a.codigo === 'UNIDAD_DESCONOCIDA')).toHaveLength(2);
  });

  it('en modo actividades reconoce las unidades que el plan ya tiene', () => {
    const trabajos = hoja('Trabajos', [
      ['Código', 'Trabajo', 'Periodo', 'JA (h)'],
      ['U9', 'Trabajo conocido', 'Mar–abr', 10],
    ]);
    const resultado = analizarLibro(
      [trabajos],
      { ...contexto, unidadesExistentes: ['U9'] },
      'actividades',
    );
    expect(resultado.actividades).toHaveLength(1);
    expect(resultado.actividades[0]).toMatchObject({ codigoUnidad: 'U9', meses: [3, 4] });
  });

  it('ignora la columna de una persona que no está en el equipo y lo dice una sola vez', () => {
    const trabajos = hoja('Trabajos', [
      ['Código', 'Trabajo', 'Periodo', 'JA (h)', 'ZZ (h)'],
      ['U1', 'Uno', 'Ene', 10, 99],
      ['U2', 'Dos', 'Feb', 5, 99],
    ]);
    const resultado = analizarLibro(
      [trabajos],
      { ...contexto, unidadesExistentes: ['U1', 'U2'] },
      'actividades',
    );
    expect(resultado.actividades.map((a) => a.totalHoras)).toEqual([10, 5]);
    expect(
      resultado.advertencias.filter((a) => a.codigo === 'COLUMNA_SIN_INTEGRANTE'),
    ).toHaveLength(1);
  });

  it('si el total no coincide con las horas por persona avisa y usa las horas por persona', () => {
    const trabajos = hoja('Trabajos', [
      ['Código', 'Trabajo', 'Periodo', 'JA (h)', 'A1 (h)', 'Total (h)'],
      ['U1', 'Desajustado', 'Ene', 10, 20, 99],
    ]);
    const resultado = analizarLibro(
      [trabajos],
      { ...contexto, unidadesExistentes: ['U1'] },
      'actividades',
    );
    expect(resultado.actividades[0]?.totalHoras).toBe(30);
    expect(resultado.advertencias.map((a) => a.codigo)).toContain('TOTAL_DISTINTO');
  });

  it('una solicitud de la dirección sin quién la pidió no se importa', () => {
    const trabajos = hoja('Trabajos', [
      ['Solicitudes de la dirección'],
      ['Código', 'Solicitud', 'Objetivo', 'Solicitada por', 'Periodo', 'JA (h)'],
      ['—', 'Revisión especial', '', 'Gerencia General (2027-02-10)', 'Feb', 40],
      ['—', 'Sin solicitante', '', '', 'Mar', 10],
    ]);
    const resultado = analizarLibro([trabajos], contexto, 'actividades');
    expect(resultado.actividades).toHaveLength(1);
    expect(resultado.actividades[0]).toMatchObject({
      tipo: 'solicitud_direccion',
      solicitadaPor: 'Gerencia General',
      fechaSolicitud: '2027-02-10',
    });
    expect(resultado.advertencias.map((a) => a.codigo)).toContain('SOLICITANTE_FALTANTE');
  });

  it('un archivo sin tabla de trabajos lo explica', () => {
    const resultado = analizarLibro([hoja('Otra', [['hola', 'mundo']])], contexto, 'actividades');
    expect(resultado.actividades).toEqual([]);
    expect(resultado.advertencias.map((a) => a.codigo)).toEqual(['SIN_TABLA']);
  });
});

describe('analizarLibro — portada, recursos y carga por persona', () => {
  it('lee el contexto, los objetivos, los supuestos (con porcentajes de Excel) y las brechas', () => {
    const portada = hoja('Portada', [
      ['PAAR 2027'],
      [],
      ['Aspecto', 'Situación'],
      ['Estado', 'Borrador'],
      ['Segmento', '2'],
      ['Activos', 'USD 58 M'],
      [],
      ['Objetivos'],
      ['1.', 'Dar seguridad razonable'],
      ['2.', 'Cumplir el plan'],
    ]);
    const recursos = hoja('Recursos', [
      ['Capacidad'],
      [],
      ['Auditores (personas)', 4],
      ['Días laborables al año', 234],
      ['Horas por día', 8],
      ['Capacitación por persona (h)', 80],
      ['% administración y reuniones', 0.1],
      ['% reserva para imprevistos', 10],
      ['(−) Capacitación', -320],
      ['Brechas y riesgo aceptado'],
      ['• Un solo auditor informático'],
      ['• Sin herramienta de análisis'],
    ]);
    const resultado = analizarLibro([portada, recursos], contexto, 'completo');
    expect(resultado.contexto).toEqual([
      { etiqueta: 'Segmento', valor: '2' },
      { etiqueta: 'Activos', valor: 'USD 58 M' },
    ]);
    expect(resultado.objetivos).toEqual(['Dar seguridad razonable', 'Cumplir el plan']);
    expect(resultado.capacidad).toEqual({
      personas: 4,
      diasLaborables: 234,
      horasPorDia: 8,
      horasCapacitacion: 80,
      porcentajeAdministracion: 10,
      porcentajeReserva: 10,
    });
    expect(resultado.brechas).toEqual([
      'Un solo auditor informático',
      'Sin herramienta de análisis',
    ]);
  });

  it('toma las horas de seguimiento e informes de cada persona por el código entre paréntesis', () => {
    const carga = hoja('Carga por persona', [
      ['Carga'],
      [],
      [
        'Persona',
        'Auditorías (h)',
        'Normativo (h)',
        'Seguimiento (h)',
        'Informes (h)',
        'Total (h)',
      ],
      ['Jefe de auditoría (JA)', 620, 250, 100, 448, 1418],
      ['Alguien (ZZ)', 0, 0, 5, 5, 10],
      ['Total', 1, 1, 1, 1, 1],
    ]);
    const resultado = analizarLibro([carga], contexto, 'completo');
    expect(resultado.horasAdicionales).toEqual([
      { codigoIntegrante: 'JA', horasSeguimiento: 100, horasInformes: 448 },
    ]);
    expect(resultado.advertencias.map((a) => a.codigo)).toContain('PERSONA_DESCONOCIDA');
  });

  it('en modo actividades no toca la matriz ni los recursos', () => {
    const resultado = analizarLibro(
      [MATRIZ, TRABAJOS],
      { ...contexto, unidadesExistentes: ['U4', 'U1', 'U3'] },
      'actividades',
    );
    expect(resultado.unidades).toEqual([]);
    expect(resultado.capacidad).toBeNull();
    expect(resultado.actividades).toHaveLength(5);
  });
});
