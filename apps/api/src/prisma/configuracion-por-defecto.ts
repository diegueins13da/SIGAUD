import type { Prisma, PrismaClient } from '@prisma/client';
import {
  CLAVES_ROL_BASE,
  type ClaveReglaAlerta,
  type ClaveRolBase,
  type PoliticaDobleFactor,
} from '@sigaud/shared';

/**
 * Valores por defecto de la configuración (04 §7, 10 §3.4). Los usa el asistente de instalación para
 * dejar a cada cooperativa lista para empezar, y la semilla de demostración. Todo es editable después
 * desde la interfaz: nada de esto es un dato fijo de una cooperativa (AGENTS regla 1).
 */

/** Criterios por defecto de la escala 5×5. Cada cooperativa los ajusta en Configuración de auditoría (RF-92). */
export const ESCALA_IMPACTO = [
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

export const ESCALA_PROBABILIDAD = [
  { valor: 1, nombre: 'Muy bajo', criterio: 'Raro: sin antecedentes' },
  { valor: 2, nombre: 'Bajo', criterio: 'Improbable: controles probados' },
  { valor: 3, nombre: 'Medio', criterio: 'Posible: últimos 3 años' },
  { valor: 4, nombre: 'Alto', criterio: 'Probable: alertas vigentes' },
  { valor: 5, nombre: 'Muy alto', criterio: 'Casi cierto: ocurrió en el último año' },
] as const;

/** Niveles por defecto (04 §7): Bajo 1 / Medio 5 / Alto 10 / Crítico 16. */
export const NIVELES_RIESGO = [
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

export const INDICADORES: readonly {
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

export const REGLAS_ALERTA: readonly {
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

/** Nombre y descripción por defecto de cada rol base; la cooperativa puede renombrarlos (RF-96). */
export const ROLES_BASE: Record<ClaveRolBase, { nombre: string; descripcion: string }> = {
  usuario: {
    nombre: 'Usuario',
    descripcion:
      'Persona de la cooperativa sin permisos de auditoría. Pasa a Auditado al ser responsable de un área',
  },
  auditor: {
    nombre: 'Auditor',
    descripcion: 'Integrante del equipo de auditoría bajo la Jefatura',
  },
  jefatura_auditoria: {
    nombre: 'Auditoría Interna (Jefatura)',
    descripcion: 'Aprueba el PAAR, emite informes y administra la configuración de auditoría',
  },
  auditado: {
    nombre: 'Auditado',
    descripcion: 'Titular de un cargo que responde los hallazgos',
  },
  gerencia: {
    nombre: 'Gerencia General',
    descripcion: 'Consulta, aprueba riesgos asumidos y reprogramaciones de tercer nivel',
  },
  organo_aprobador: {
    nombre: 'Consejo de Vigilancia',
    descripcion: 'Órgano aprobador: toma conocimiento de riesgos asumidos e informes trimestrales',
  },
  administrador: {
    nombre: 'Administrador',
    descripcion:
      'Administra usuarios, correo, almacenamiento y autenticación; sin acceso a auditoría',
  },
};

type Cliente = PrismaClient | Prisma.TransactionClient;

export interface OpcionesConfiguracionPorDefecto {
  readonly politicaDobleFactor?: PoliticaDobleFactor;
  readonly zonaHoraria?: string;
}

/**
 * Crea los roles base, los parámetros de auditoría (escala 5×5, niveles, plazos), los indicadores
 * automáticos, las reglas de alerta y la configuración de autenticación. No toca los datos de la
 * cooperativa (nombre, equipo, catálogo normativo): esos los ingresa la persona que instala.
 */
export async function cargarConfiguracionPorDefecto(
  cliente: Cliente,
  opciones: OpcionesConfiguracionPorDefecto = {},
): Promise<void> {
  for (const clave of CLAVES_ROL_BASE) {
    // La clave sale de la lista fija de roles base, no de datos externos.
    // Upsert: la migración que añade el rol Usuario (ADR-099) puede haberlo creado ya.
    await cliente.rol.upsert({
      where: { clave },
      // eslint-disable-next-line security/detect-object-injection
      create: { clave, ...ROLES_BASE[clave] },
      update: {},
    });
  }

  await cliente.configuracionAuditoria.create({
    data: {
      id: 1,
      tamanoEscala: 5,
      organoAprobador: 'Consejo de Vigilancia',
      firmaElabora: 'Jefe de Auditoría Interna',
      firmaAprueba: 'Presidente del Consejo de Vigilancia',
    },
  });
  await cliente.puntoEscalaRiesgo.createMany({
    data: [
      ...ESCALA_IMPACTO.map((punto) => ({ eje: 'impacto', ...punto })),
      ...ESCALA_PROBABILIDAD.map((punto) => ({ eje: 'probabilidad', ...punto })),
    ],
  });
  await cliente.nivelRiesgo.createMany({
    data: NIVELES_RIESGO.map((nivel, orden) => ({ ...nivel, orden })),
  });
  await cliente.definicionIndicador.createMany({
    data: INDICADORES.map((indicador) => ({ ...indicador, tipo: 'automatico' })),
  });
  await cliente.reglaAlerta.createMany({
    data: REGLAS_ALERTA.map((regla) => ({
      clave: regla.clave,
      dias: regla.dias,
      rolesCopia: regla.rolesCopia,
      asuntoPlantilla: regla.asunto,
      cuerpoPlantilla: regla.cuerpo,
    })),
  });

  await cliente.configuracionSistema.create({
    data: { clave: 'zona_horaria', valor: opciones.zonaHoraria ?? 'America/Guayaquil' },
  });
  await cliente.configuracionSistema.create({
    data: {
      clave: 'autenticacion',
      valor: {
        cuentasLocales: true,
        ldap: { habilitado: false },
        politicaDobleFactor: opciones.politicaDobleFactor ?? 'roles_auditoria_y_administrador',
        inactividadMinutos: 30,
      },
    },
  });
}
