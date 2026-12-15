import type { Prisma } from '@prisma/client';
import type { EstadoHallazgo, RiesgoHallazgo } from '@sigaud/shared';
import { momento, sha256De, sumarDias, type ContextoSemilla } from './contexto.js';
import type { InformeSembrado } from './informes.js';

/**
 * Cómo llega un hallazgo a su estado. Cada perfil crea los registros relacionados que ese estado
 * tendría en un uso real: plan de acción, entregable, evidencias, reprogramaciones, etc.
 */
type Perfil =
  | 'esperando'
  | 'plan_auditor'
  | 'plan_jefatura'
  | 'plan_devuelto'
  | 'discrepancia'
  | 'desestimado'
  | 'riesgo_gerencia'
  | 'en_curso'
  | 'evidencia_auditor'
  | 'evidencia_jefatura'
  | 'completado'
  | 'riesgo_aprobado'
  | 'riesgo_conocido';

interface EvidenciaDatos {
  readonly nombre: string;
  /** Archivo guardado en el NAS (con huella SHA-256) en lugar de un enlace a SharePoint. */
  readonly nas?: boolean;
  /** Cantidad de versiones del mismo archivo (RF-46). */
  readonly versiones?: number;
}

interface ReprogramacionDatos {
  readonly desdeDias: number;
  readonly hastaDias: number;
  readonly nivel: 'auditor' | 'jefatura' | 'gerencia';
  readonly estado: 'pendiente' | 'aprobada';
  readonly motivo: string;
}

interface HallazgoDatos {
  readonly informe: string;
  readonly numero: string;
  readonly titulo: string;
  readonly condicion: string;
  readonly criterio: string;
  readonly causaRaiz: string;
  readonly recomendacion: string;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  readonly perfil: Perfil;
  readonly estado: EstadoHallazgo;
  /** Fecha compromiso, en días respecto a "hoy" (negativo = ya venció). */
  readonly compromisoDias?: number;
  readonly avance?: number;
  /** Cuántos días atrás se cerró (solo perfiles cerrados). */
  readonly cerradoHaceDias?: number;
  readonly evidencias?: readonly EvidenciaDatos[];
  readonly reprogramaciones?: readonly ReprogramacionDatos[];
  readonly verificacion?: 'pendiente' | 'reincidente';
  readonly reincidenciaDe?: string;
}

const USUARIO_TITULAR: Record<string, string> = {
  'Jefatura de TI': 'crios',
  'Gerencia de Negocios': 'enavarrete',
  'Jefatura de Cobranzas': 'gortiz',
  'Gerencia Financiera': 'psalazar',
  'Oficial de Cumplimiento': 'vchavez',
  'Contador General': 'fyanez',
};

const NOMBRE_TITULAR: Record<string, string> = {
  'Jefatura de TI': 'Carolina Ríos',
  'Gerencia de Negocios': 'Esteban Navarrete',
  'Jefatura de Cobranzas': 'Gabriela Ortiz',
  'Gerencia Financiera': 'Patricio Salazar',
  'Oficial de Cumplimiento': 'Verónica Chávez',
  'Contador General': 'Fernando Yánez',
};

const HALLAZGOS: readonly HallazgoDatos[] = [
  // ── INF2026-1 · Prevención de lavado de activos ──
  {
    informe: 'INF2026-1',
    numero: '01',
    riesgo: 'alto',
    area: 'Oficial de Cumplimiento',
    perfil: 'en_curso',
    estado: 'en_curso',
    compromisoDias: -26,
    avance: 40,
    titulo: 'Alertas de operaciones inusuales sin análisis oportuno',
    condicion: 'El 38 % de las alertas del primer trimestre se analizó después de 15 días.',
    criterio: 'La política interna exige analizar cada alerta en un máximo de 5 días hábiles.',
    causaRaiz: 'No hay un responsable suplente cuando el Oficial de Cumplimiento está ausente.',
    recomendacion: 'Definir suplentes y un tablero de alertas con vencimientos.',
    evidencias: [{ nombre: 'Procedimiento de alertas v2.pdf' }],
  },
  {
    informe: 'INF2026-1',
    numero: '02',
    riesgo: 'medio',
    area: 'Oficial de Cumplimiento',
    perfil: 'plan_auditor',
    estado: 'plan_por_aprobar_auditor',
    compromisoDias: 60,
    titulo: 'Matriz de riesgo de clientes desactualizada',
    condicion: 'La matriz se actualizó por última vez hace 26 meses.',
    criterio: 'La norma exige revisar la matriz al menos cada 12 meses.',
    causaRaiz: 'No existe un calendario de revisión con responsable.',
    recomendacion: 'Actualizar la matriz y programar revisiones anuales.',
  },
  {
    informe: 'INF2026-1',
    numero: '03',
    riesgo: 'bajo',
    area: 'Oficial de Cumplimiento',
    perfil: 'completado',
    estado: 'completado',
    compromisoDias: -30,
    cerradoHaceDias: 41,
    titulo: 'Capacitaciones sin registro de asistencia',
    condicion: 'Dos de las cuatro capacitaciones del año no tienen lista de asistencia.',
    criterio: 'El manual de prevención exige conservar la asistencia de cada capacitación.',
    causaRaiz: 'El registro se llevaba en correos personales.',
    recomendacion: 'Centralizar los registros de capacitación.',
    evidencias: [{ nombre: 'Registro de capacitaciones 2026.xlsx' }],
  },
  // ── INF2026-2 · Plan de recuperación y continuidad ──
  {
    informe: 'INF2026-2',
    numero: '01',
    riesgo: 'alto',
    area: 'Jefatura de TI',
    perfil: 'evidencia_jefatura',
    estado: 'evidencia_por_aprobar_jefatura',
    compromisoDias: 25,
    avance: 100,
    titulo: 'Respaldos sin pruebas de restauración',
    condicion:
      'Los respaldos de la base del core no se han restaurado en pruebas durante 2025 y 2026.',
    criterio: 'La Res. SEPS 2023-008 exige pruebas de restauración al menos cada año.',
    causaRaiz: 'No hay un entorno de pruebas disponible para restaurar.',
    recomendacion: 'Habilitar un entorno de pruebas y documentar la restauración anual.',
    evidencias: [
      { nombre: 'Acta de prueba de restauración.pdf' },
      { nombre: 'Bitácora de restauración.xlsx', nas: true },
    ],
  },
  {
    informe: 'INF2026-2',
    numero: '02',
    riesgo: 'alto',
    area: 'Jefatura de TI',
    perfil: 'completado',
    estado: 'completado',
    compromisoDias: 160,
    cerradoHaceDias: 204,
    verificacion: 'pendiente',
    titulo: 'Plan de continuidad sin simulacro anual',
    condicion: 'El plan de continuidad no se ha probado con un simulacro en los últimos 24 meses.',
    criterio: 'El plan de recuperación exige un simulacro anual con acta.',
    causaRaiz: 'El simulacro no estaba incluido en el plan operativo de TI.',
    recomendacion: 'Incluir el simulacro anual en el plan operativo y registrar sus resultados.',
    evidencias: [{ nombre: 'Informe del simulacro 2026.pdf', nas: true }],
  },
  {
    informe: 'INF2026-2',
    numero: '03',
    riesgo: 'medio',
    area: 'Jefatura de TI',
    perfil: 'plan_devuelto',
    estado: 'plan_devuelto',
    compromisoDias: 90,
    titulo: 'Usuarios genéricos sin responsable asignado',
    condicion: 'Existen 14 usuarios genéricos activos en el core sin un responsable.',
    criterio: 'La política de accesos prohíbe cuentas sin responsable identificable.',
    causaRaiz: 'Las cuentas se crearon para pruebas de la migración y no se retiraron.',
    recomendacion: 'Retirar o asignar responsable a cada cuenta genérica.',
  },
  // ── INT2026-1 · Contabilidad y estados financieros ──
  {
    informe: 'INT2026-1',
    numero: '01',
    riesgo: 'medio',
    area: 'Contador General',
    perfil: 'en_curso',
    estado: 'en_curso',
    compromisoDias: 8,
    avance: 70,
    titulo: 'Conciliaciones bancarias con partidas antiguas',
    condicion: 'Tres conciliaciones tienen partidas pendientes con más de 90 días.',
    criterio: 'El manual contable exige depurar las partidas en un máximo de 60 días.',
    causaRaiz: 'No hay un seguimiento mensual de las partidas pendientes.',
    recomendacion: 'Implementar un reporte mensual de partidas antiguas.',
    evidencias: [{ nombre: 'Conciliaciones depuradas octubre.xlsx' }],
  },
  {
    informe: 'INT2026-1',
    numero: '02',
    riesgo: 'bajo',
    area: 'Contador General',
    perfil: 'discrepancia',
    estado: 'discrepancia',
    titulo: 'Provisión por intereses calculada con tasa promedio',
    condicion:
      'La provisión de intereses por cobrar se calcula con la tasa promedio y no por operación.',
    criterio: 'El catálogo de cuentas exige calcular la provisión por operación.',
    causaRaiz: 'El módulo contable del core no calcula por operación.',
    recomendacion: 'Calcular la provisión por operación.',
  },
  {
    informe: 'INT2026-1',
    numero: '03',
    riesgo: 'medio',
    area: 'Contador General',
    perfil: 'desestimado',
    estado: 'desestimado',
    titulo: 'Diferencia en la cuenta de cobros anticipados',
    condicion: 'Existe una diferencia de USD 1.240 en la cuenta de cobros anticipados.',
    criterio: 'Los saldos deben conciliarse con el auxiliar de socios.',
    causaRaiz: 'Diferencia por cierre en distinta fecha.',
    recomendacion: 'Conciliar la cuenta con el auxiliar de socios.',
  },
  {
    informe: 'INT2026-1',
    numero: '04',
    riesgo: 'alto',
    area: 'Contador General',
    perfil: 'riesgo_gerencia',
    estado: 'riesgo_por_aprobar_gerencia',
    titulo: 'Un solo usuario aprueba asientos manuales de cierre',
    condicion: 'Los asientos manuales de cierre los registra y aprueba la misma persona.',
    criterio: 'La segregación de funciones exige separar el registro y la aprobación.',
    causaRaiz: 'El área contable tiene solo dos personas con acceso.',
    recomendacion: 'Separar el registro y la aprobación de asientos manuales.',
  },
  {
    informe: 'INT2026-1',
    numero: '05',
    riesgo: 'alto',
    area: 'Contador General',
    perfil: 'completado',
    estado: 'completado',
    compromisoDias: -250,
    cerradoHaceDias: 225,
    verificacion: 'reincidente',
    titulo: 'Falta de segregación en la revisión de conciliaciones',
    condicion: 'Quien prepara las conciliaciones también las revisa.',
    criterio: 'El manual contable exige que un tercero revise las conciliaciones.',
    causaRaiz: 'No existía un revisor asignado.',
    recomendacion: 'Asignar un revisor independiente y documentar la revisión.',
    evidencias: [{ nombre: 'Matriz de revisores.pdf' }],
  },
  {
    informe: 'INT2026-1',
    numero: '05-R',
    riesgo: 'alto',
    area: 'Contador General',
    perfil: 'esperando',
    estado: 'esperando_respuesta',
    reincidenciaDe: '05',
    titulo: 'Reincidencia: falta de segregación en la revisión de conciliaciones',
    condicion:
      'En la verificación posterior se encontró que el revisor asignado no firma las conciliaciones.',
    criterio: 'El manual contable exige la firma del revisor en cada conciliación.',
    causaRaiz: 'El procedimiento no define la evidencia de la revisión.',
    recomendacion: 'Exigir la firma del revisor y verificar su cumplimiento mensual.',
  },
  // ── INT2026-2 · Captaciones y depósitos a plazo ──
  {
    informe: 'INT2026-2',
    numero: '01',
    riesgo: 'alto',
    area: 'Gerencia de Negocios',
    perfil: 'riesgo_conocido',
    estado: 'riesgo_asumido',
    titulo: 'Depósitos a plazo renovados automáticamente sin consentimiento escrito',
    condicion: 'El 12 % de las renovaciones no tiene el consentimiento escrito del socio.',
    criterio: 'La norma de captaciones exige el consentimiento del depositante.',
    causaRaiz: 'La renovación automática se configuró en el core sin esa validación.',
    recomendacion: 'Exigir el consentimiento escrito en cada renovación.',
  },
  {
    informe: 'INT2026-2',
    numero: '02',
    riesgo: 'medio',
    area: 'Gerencia de Negocios',
    perfil: 'plan_jefatura',
    estado: 'plan_por_aprobar_jefatura',
    compromisoDias: 300,
    titulo: 'Cuentas inactivas sin gestión',
    condicion: '1.480 cuentas llevan más de 24 meses inactivas sin proceso de gestión.',
    criterio: 'La política de captaciones exige gestionar las cuentas inactivas a los 12 meses.',
    causaRaiz: 'No hay un reporte periódico de cuentas inactivas.',
    recomendacion: 'Generar un reporte trimestral y gestionar las cuentas.',
  },
  {
    informe: 'INT2026-2',
    numero: '03',
    riesgo: 'bajo',
    area: 'Gerencia de Negocios',
    perfil: 'evidencia_auditor',
    estado: 'evidencia_por_validar_auditor',
    compromisoDias: 5,
    avance: 100,
    titulo: 'Política de tasas de captación sin fecha de vigencia',
    condicion: 'El documento de tasas vigente no indica desde qué fecha rige.',
    criterio: 'Las políticas deben indicar su fecha de aprobación y vigencia.',
    causaRaiz: 'La plantilla de políticas no incluye la fecha de vigencia.',
    recomendacion: 'Actualizar la política e incluir la fecha de vigencia.',
    evidencias: [{ nombre: 'Política de tasas vigente.pdf', nas: true, versiones: 2 }],
  },
  {
    informe: 'INT2026-2',
    numero: '04',
    riesgo: 'medio',
    area: 'Gerencia de Negocios',
    perfil: 'en_curso',
    estado: 'en_curso',
    compromisoDias: 12,
    avance: 30,
    reprogramaciones: [
      {
        desdeDias: 12,
        hastaDias: 57,
        nivel: 'auditor',
        estado: 'pendiente',
        motivo: 'El proveedor del core entrega el módulo en enero',
      },
    ],
    titulo: 'Límites de concentración de depósitos sin monitoreo',
    condicion: 'No se monitorea la concentración de los 20 mayores depositantes.',
    criterio: 'Las normas de liquidez exigen monitorear la concentración.',
    causaRaiz: 'El core no tiene un reporte de concentración.',
    recomendacion: 'Implementar el reporte y los límites de alerta.',
  },
  {
    informe: 'INT2026-2',
    numero: '05',
    riesgo: 'alto',
    area: 'Gerencia de Negocios',
    perfil: 'en_curso',
    estado: 'en_curso',
    compromisoDias: 5,
    avance: 55,
    reprogramaciones: [
      {
        desdeDias: -120,
        hastaDias: -60,
        nivel: 'auditor',
        estado: 'aprobada',
        motivo: 'Cambio de proveedor de la herramienta',
      },
      {
        desdeDias: -60,
        hastaDias: 5,
        nivel: 'jefatura',
        estado: 'aprobada',
        motivo: 'Retraso en la migración del core',
      },
      {
        desdeDias: 5,
        hastaDias: 60,
        nivel: 'gerencia',
        estado: 'pendiente',
        motivo: 'La salida de la app absorbe al equipo técnico',
      },
    ],
    titulo: 'Depósitos de alto valor sin validación de origen de fondos',
    condicion:
      'Los depósitos mayores a USD 10.000 no siempre tienen la declaración de origen de fondos.',
    criterio: 'La norma de prevención exige la declaración en operaciones sobre USD 10.000.',
    causaRaiz: 'El sistema no bloquea la operación sin la declaración.',
    recomendacion: 'Bloquear la operación hasta registrar la declaración.',
  },
  // ── INT2026-3 · Tesorería y liquidez (emitido hace 13 días) ──
  {
    informe: 'INT2026-3',
    numero: '01',
    riesgo: 'alto',
    area: 'Gerencia Financiera',
    perfil: 'en_curso',
    estado: 'en_curso',
    compromisoDias: 120,
    avance: 10,
    titulo: 'Límites de liquidez sin aprobación del Consejo',
    condicion:
      'Los límites de brecha de liquidez vigentes no tienen aprobación del Consejo de Administración.',
    criterio: 'Las normas de liquidez exigen aprobación formal de los límites.',
    causaRaiz: 'Los límites se actualizaron por correo sin acta.',
    recomendacion: 'Aprobar los límites en sesión y registrar el acta.',
  },
  {
    informe: 'INT2026-3',
    numero: '02',
    riesgo: 'medio',
    area: 'Gerencia Financiera',
    perfil: 'esperando',
    estado: 'esperando_respuesta',
    titulo: 'Inversiones sin custodia independiente confirmada',
    condicion: 'Dos inversiones no tienen la confirmación de custodia del depositario.',
    criterio: 'La política de inversiones exige la confirmación anual de custodia.',
    causaRaiz: 'El procedimiento no define quién solicita la confirmación.',
    recomendacion: 'Solicitar las confirmaciones y definir un responsable.',
  },
  {
    informe: 'INT2026-3',
    numero: '03',
    riesgo: 'alto',
    area: 'Gerencia Financiera',
    perfil: 'riesgo_aprobado',
    estado: 'riesgo_asumido',
    titulo: 'Concentración de inversiones en una sola entidad',
    condicion: 'El 34 % del portafolio está colocado en una entidad financiera.',
    criterio: 'La política de inversiones limita la concentración al 25 %.',
    causaRaiz: 'La entidad ofrece la mejor tasa del mercado local.',
    recomendacion: 'Diversificar el portafolio hasta el límite.',
  },
  {
    informe: 'INT2026-3',
    numero: '04',
    riesgo: 'medio',
    area: 'Gerencia Financiera',
    perfil: 'completado',
    estado: 'completado',
    compromisoDias: -2,
    cerradoHaceDias: 3,
    titulo: 'Flujo de caja proyectado sin escenarios de estrés',
    condicion: 'El flujo de caja proyectado no incluye escenarios de estrés.',
    criterio: 'Las normas de liquidez exigen pruebas de estrés al menos semestrales.',
    causaRaiz: 'No existía una metodología para las pruebas.',
    recomendacion: 'Adoptar una metodología de pruebas de estrés.',
    evidencias: [{ nombre: 'Metodología de estrés.pdf' }],
  },
  // ── Informes aún no emitidos ──
  {
    informe: 'INF2026-3',
    numero: '01',
    riesgo: 'medio',
    area: 'Jefatura de TI',
    perfil: 'esperando',
    estado: 'esperando_respuesta',
    titulo: 'Configuraciones de seguridad de la app sin línea base',
    condicion:
      'No existe una línea base documentada de configuraciones de seguridad de la app móvil.',
    criterio: 'La Res. SEPS 2023-008 exige configuraciones documentadas y revisadas.',
    causaRaiz: 'La app se desarrolló sin un estándar de configuración.',
    recomendacion: 'Documentar la línea base y revisarla en cada versión.',
  },
  {
    informe: 'INF2026-4',
    numero: '01',
    riesgo: 'bajo',
    area: 'Gerencia de Negocios',
    perfil: 'esperando',
    estado: 'esperando_respuesta',
    titulo: 'Campos obligatorios vacíos en la cartera migrada',
    condicion: 'El 0,4 % de las operaciones migradas no tiene fecha de nacimiento del deudor.',
    criterio: 'La calificación de cartera exige la información completa del deudor.',
    causaRaiz: 'La migración no validó los campos obligatorios.',
    recomendacion: 'Completar los datos faltantes y agregar validaciones.',
  },
];

function usuarioDe(contexto: ContextoSemilla, nombreUsuario: string): string {
  const id = contexto.usuarios[nombreUsuario];
  if (!id) throw new Error(`Usuario no sembrado: ${nombreUsuario}`);
  return id;
}

const NOMBRE_DUENO: Record<string, string> = {
  pvega: 'Paola Vega',
  rparedes: 'Rosa Paredes',
  mcastillo: 'Mauricio Castillo',
  amolina: 'Andrés Molina',
};

/**
 * Hallazgos en los 12 estados (RF-50), con los registros que cada estado implica. Los hallazgos
 * de riesgo alto cerrados tienen verificación posterior; uno resultó reincidente (RF-49).
 */
export async function sembrarHallazgos(
  contexto: ContextoSemilla,
  informes: Record<string, InformeSembrado>,
  codigoUsuarioPorInforme: Record<string, string>,
): Promise<Record<string, string>> {
  const { prisma, hoy } = contexto;
  const jefatura = usuarioDe(contexto, 'pvega');
  const gerencia = usuarioDe(contexto, 'gerencia');
  const identificadores: Record<string, string> = {};

  for (const datos of HALLAZGOS) {
    const informe = informes[datos.informe];
    const cargoId = contexto.cargos[datos.area];
    const usuarioDueno = codigoUsuarioPorInforme[datos.informe];
    const titularUsuario = USUARIO_TITULAR[datos.area];
    if (!informe || !cargoId || !usuarioDueno || !titularUsuario) {
      throw new Error(`Datos incompletos para el hallazgo ${datos.informe}-${datos.numero}`);
    }
    const duenoId = usuarioDe(contexto, usuarioDueno);
    const titularId = usuarioDe(contexto, titularUsuario);
    const codigo = `${datos.informe}-${datos.numero}`;
    const base = informe.emitidoEn ?? sumarDias(hoy, -5);

    const compromiso =
      datos.compromisoDias === undefined ? undefined : sumarDias(hoy, datos.compromisoDias);
    const cerradoEl =
      datos.cerradoHaceDias === undefined ? undefined : sumarDias(hoy, -datos.cerradoHaceDias);
    const reprogramacionesAprobadas = (datos.reprogramaciones ?? []).filter(
      (r) => r.estado === 'aprobada',
    );
    const primerOrigen = reprogramacionesAprobadas[0] ?? datos.reprogramaciones?.[0];
    const reincidenciaDeId = datos.reincidenciaDe
      ? identificadores[`${datos.informe}-${datos.reincidenciaDe}`]
      : undefined;

    const responsable = await prisma.titularCargo.findFirst({
      where: { cargoId, hasta: null },
      orderBy: { desde: 'desc' },
      select: { id: true },
    });
    const hallazgo = await prisma.hallazgo.create({
      data: {
        codigo,
        informeId: informe.id,
        titularId: responsable?.id ?? null,
        origen: informe.origen,
        titulo: datos.titulo,
        condicion: datos.condicion,
        criterio: datos.criterio,
        causaRaiz: datos.causaRaiz,
        recomendacion: datos.recomendacion,
        riesgo: datos.riesgo,
        cargoId,
        levantadoPor: duenoId,
        nombreLevantadoPor: NOMBRE_DUENO[usuarioDueno] ?? usuarioDueno,
        estado: datos.estado,
        porcentajeAvance: datos.avance ?? (datos.perfil === 'completado' ? 100 : 0),
        cantidadReprogramaciones: reprogramacionesAprobadas.length,
        ...(compromiso ? { fechaCompromiso: compromiso } : {}),
        ...(primerOrigen
          ? { fechaCompromisoOriginal: sumarDias(hoy, primerOrigen.desdeDias) }
          : compromiso
            ? { fechaCompromisoOriginal: compromiso }
            : {}),
        ...(cerradoEl ? { cerradoEl } : {}),
        ...(reincidenciaDeId ? { reincidenciaDeId } : {}),
        creadoPor: duenoId,
        creadoEn: sumarDias(base, -3),
      },
    });
    identificadores[codigo] = hallazgo.id;

    await sembrarRegistrosRelacionados({
      contexto,
      datos,
      hallazgoId: hallazgo.id,
      cargoId,
      base,
      duenoId,
      nombreDueno: NOMBRE_DUENO[usuarioDueno] ?? usuarioDueno,
      titularId,
      jefatura,
      gerencia,
      compromiso,
      cerradoEl,
    });
  }

  await sembrarVerificaciones(contexto, identificadores, codigoUsuarioPorInforme);
  return identificadores;
}

interface ParametrosRelacionados {
  readonly contexto: ContextoSemilla;
  readonly datos: HallazgoDatos;
  readonly hallazgoId: string;
  readonly cargoId: string;
  readonly base: Date;
  readonly duenoId: string;
  readonly nombreDueno: string;
  readonly titularId: string;
  readonly jefatura: string;
  readonly gerencia: string;
  readonly compromiso: Date | undefined;
  readonly cerradoEl: Date | undefined;
}

async function sembrarRegistrosRelacionados(p: ParametrosRelacionados): Promise<void> {
  const { prisma, hoy } = p.contexto;
  const { datos, hallazgoId, base } = p;
  const nombreTitular = NOMBRE_TITULAR[datos.area] ?? datos.area;
  const eventos: Prisma.EventoHallazgoUncheckedCreateInput[] = [];
  const evento = (
    tipo: string,
    dias: number,
    actorId: string | null,
    actorNombre: string,
    datosEvento: Prisma.InputJsonValue = {},
  ): void => {
    eventos.push({
      hallazgoId,
      ocurridoEn: momento(sumarDias(base, dias)),
      actorId,
      nombreActor: actorNombre,
      tipo,
      datos: datosEvento,
    });
  };
  evento('creado', -3, p.duenoId, p.nombreDueno);
  const perfilEmitido = datos.informe !== 'INF2026-3' && datos.informe !== 'INF2026-4';
  if (perfilEmitido) evento('notificado', 0, null, 'Sistema', { correo: datos.area });

  const tienePlan = !['esperando'].includes(datos.perfil);
  const respondio = tienePlan;

  // Plan de acción, discrepancia o solicitud de riesgo asumido (RF-41).
  if (respondio) {
    const aceptado = ['en_curso', 'evidencia_auditor', 'evidencia_jefatura', 'completado'].includes(
      datos.perfil,
    );
    const postura =
      datos.perfil === 'discrepancia' || datos.perfil === 'desestimado'
        ? 'discrepa'
        : datos.perfil.startsWith('riesgo_')
          ? 'asume_riesgo'
          : 'acepta';
    const estado =
      aceptado || (datos.perfil.startsWith('riesgo_') && datos.perfil !== 'riesgo_gerencia')
        ? 'aprobado'
        : datos.perfil === 'plan_auditor' || datos.perfil === 'riesgo_gerencia'
          ? 'pendiente_auditor'
          : datos.perfil === 'plan_jefatura'
            ? 'pendiente_jefatura'
            : datos.perfil === 'plan_devuelto'
              ? 'devuelto'
              : datos.perfil === 'discrepancia'
                ? 'discrepancia_abierta'
                : 'discrepancia_aceptada';
    const revisado = [
      'aprobado',
      'pendiente_jefatura',
      'devuelto',
      'discrepancia_aceptada',
    ].includes(estado);
    await prisma.planAccion.create({
      data: {
        hallazgoId,
        postura,
        estado,
        ...(postura === 'acepta'
          ? {
              accion: `Implementar la recomendación del hallazgo ${datos.informe}-${datos.numero}`,
              ejecutor: nombreTitular,
              fechaPropuesta: p.compromiso ?? sumarDias(hoy, 90),
              excedePlazo: datos.perfil === 'plan_jefatura',
            }
          : {
              argumento:
                postura === 'discrepa'
                  ? 'El área considera que el control existe y está documentado en el manual vigente.'
                  : 'El costo de corregirlo supera el riesgo; la Gerencia asume la exposición.',
            }),
        ...(estado === 'devuelto'
          ? { notaRevision: 'Indique un responsable y una fecha por cada acción.' }
          : {}),
        enviadoPor: p.titularId,
        enviadoEn: momento(sumarDias(base, 4)),
        ...(revisado ? { revisadoPor: p.duenoId, revisadoEn: momento(sumarDias(base, 6)) } : {}),
      },
    });
    evento(
      postura === 'acepta'
        ? 'plan_enviado'
        : postura === 'discrepa'
          ? 'discrepancia_enviada'
          : 'riesgo_propuesto',
      4,
      p.titularId,
      nombreTitular,
    );
    if (estado === 'aprobado' && postura === 'acepta')
      evento('plan_aprobado', 6, p.duenoId, p.nombreDueno);
    if (estado === 'devuelto') evento('plan_devuelto', 6, p.duenoId, p.nombreDueno);
    if (estado === 'discrepancia_aceptada')
      evento('descargo_aceptado', 8, p.duenoId, p.nombreDueno);
  }

  // Riesgo asumido: lo aprueba la Gerencia y lo conoce el órgano aprobador (RF-44, SoD-7).
  if (datos.perfil.startsWith('riesgo_')) {
    const estadoRiesgo =
      datos.perfil === 'riesgo_gerencia'
        ? 'pendiente_gerencia'
        : datos.perfil === 'riesgo_aprobado'
          ? 'aprobado'
          : 'conocido';
    const decidida = estadoRiesgo !== 'pendiente_gerencia';
    await prisma.riesgoAsumido.create({
      data: {
        hallazgoId,
        justificacion:
          'El costo de la corrección supera el riesgo residual y existen controles compensatorios.',
        estado: estadoRiesgo,
        solicitadoPor: p.titularId,
        solicitadoEn: momento(sumarDias(base, 4)),
        ...(decidida ? { decididoPor: p.gerencia, decididoEn: momento(sumarDias(base, 7)) } : {}),
        ...(estadoRiesgo === 'conocido'
          ? { actaOrgano: 'CV-074-2026', conocidoEn: momento(sumarDias(base, 20)) }
          : {}),
      },
    });
    if (decidida) evento('riesgo_aprobado', 7, p.gerencia, 'Gerencia General');
    if (estadoRiesgo === 'conocido')
      evento('riesgo_conocido', 20, null, 'Consejo de Vigilancia', { acta: 'CV-074-2026' });
  }

  // Entregable esperado y sus evidencias (RF-45, RF-46).
  const estadoEntregable =
    datos.perfil === 'evidencia_auditor'
      ? 'enviado'
      : datos.perfil === 'evidencia_jefatura'
        ? 'pendiente_jefatura'
        : datos.perfil === 'completado'
          ? 'aprobado'
          : 'en_preparacion';
  const entregable = await prisma.entregableHallazgo.create({
    data: {
      hallazgoId,
      descripcion: `Evidencia de la implementación de: ${datos.titulo}`,
      estado: estadoEntregable,
      ...(['pendiente_jefatura', 'aprobado'].includes(estadoEntregable)
        ? { validadoPor: p.duenoId, validadoEn: momento(sumarDias(p.cerradoEl ?? hoy, -2)) }
        : {}),
      // La Jefatura aprueba el cierre de los hallazgos de riesgo alto (Q-10).
      ...(estadoEntregable === 'aprobado' && datos.riesgo === 'alto' && p.duenoId !== p.jefatura
        ? { aprobadoPor: p.jefatura, aprobadoEn: momento(sumarDias(p.cerradoEl ?? hoy, -1)) }
        : {}),
    },
  });

  for (const [indice, evidencia] of (datos.evidencias ?? []).entries()) {
    const versiones = evidencia.versiones ?? 1;
    for (let version = 1; version <= versiones; version += 1) {
      const rutaRelativa = `2026/${datos.informe}/03_Evidencias/${datos.informe}-${datos.numero}/${evidencia.nombre}`;
      const archivo = evidencia.nas
        ? await prisma.archivo.create({
            data: {
              almacenamiento: 'nas',
              rutaRelativa:
                version === 1 ? rutaRelativa : rutaRelativa.replace(/(\.\w+)$/, `_v${version}$1`),
              nombreOriginal: evidencia.nombre,
              tipoMime: 'application/pdf',
              tamanoBytes: BigInt(120_000 + indice * 1_000 + version * 10),
              sha256: sha256De(`${rutaRelativa}#${version}`),
              creadoPor: p.titularId,
            },
          })
        : undefined;
      await prisma.evidencia.create({
        data: {
          entregableId: entregable.id,
          tipo: archivo ? 'nas' : 'sharepoint',
          ...(archivo
            ? { archivoId: archivo.id, sha256: archivo.sha256, tamanoBytes: archivo.tamanoBytes }
            : {
                url: `https://horizonteandino.sharepoint.com/sites/auditoria/${datos.informe}/${encodeURIComponent(evidencia.nombre)}`,
              }),
          nombreMostrado: evidencia.nombre,
          nombreBase: evidencia.nombre,
          version,
          subidoPor: p.titularId,
          subidoEn: momento(sumarDias(p.cerradoEl ?? hoy, -4 + version)),
        },
      });
    }
    evento('evidencia_subida', 30 + indice, p.titularId, nombreTitular, {
      archivo: evidencia.nombre,
    });
  }
  if (estadoEntregable !== 'en_preparacion')
    evento('evidencias_enviadas', 40, p.titularId, nombreTitular);
  if (estadoEntregable === 'aprobado') evento('cerrado', 45, p.jefatura, 'Cierre aprobado');

  // Reprogramaciones escalonadas: 1.ª el auditor, 2.ª la Jefatura, 3.ª o más la Gerencia (RF-48).
  for (const reprogramacion of datos.reprogramaciones ?? []) {
    const decididoPor =
      reprogramacion.nivel === 'auditor'
        ? p.duenoId
        : reprogramacion.nivel === 'jefatura'
          ? p.jefatura
          : p.gerencia;
    await prisma.reprogramacion.create({
      data: {
        hallazgoId,
        fechaOrigen: sumarDias(hoy, reprogramacion.desdeDias),
        fechaNueva: sumarDias(hoy, reprogramacion.hastaDias),
        motivo: reprogramacion.motivo,
        nivel: reprogramacion.nivel,
        estado: reprogramacion.estado,
        solicitadoPor: p.titularId,
        solicitadoEn: momento(sumarDias(hoy, reprogramacion.desdeDias - 5)),
        ...(reprogramacion.estado === 'aprobada'
          ? {
              decididoPor,
              decididoEn: momento(sumarDias(hoy, reprogramacion.desdeDias - 3)),
              notaDecision: 'Se aprueba con la nueva fecha.',
            }
          : {}),
      },
    });
    evento(
      reprogramacion.estado === 'aprobada' ? 'reprogramado' : 'reprogramacion_solicitada',
      50,
      p.titularId,
      nombreTitular,
      { nivel: reprogramacion.nivel },
    );
  }

  if (eventos.length > 0) await prisma.eventoHallazgo.createMany({ data: eventos });
}

/** Verificación posterior de los hallazgos de riesgo alto cerrados (RF-49, F-08). */
async function sembrarVerificaciones(
  contexto: ContextoSemilla,
  identificadores: Record<string, string>,
  codigoUsuarioPorInforme: Record<string, string>,
): Promise<void> {
  const { prisma, hoy } = contexto;
  for (const datos of HALLAZGOS) {
    if (!datos.verificacion || datos.cerradoHaceDias === undefined) continue;
    const codigo = `${datos.informe}-${datos.numero}`;
    const hallazgoId = identificadores[codigo];
    const usuarioDueno = codigoUsuarioPorInforme[datos.informe];
    if (!hallazgoId || !usuarioDueno) continue;
    const cerradoEl = sumarDias(hoy, -datos.cerradoHaceDias);
    const venceEl = sumarDias(cerradoEl, 180);
    if (datos.verificacion === 'pendiente') {
      await prisma.verificacionPosterior.create({ data: { hallazgoId, venceEl } });
    } else {
      const nuevoId = identificadores[`${datos.informe}-${datos.numero}-R`];
      await prisma.verificacionPosterior.create({
        data: {
          hallazgoId,
          venceEl,
          resultado: 'reincidente',
          nota: 'El revisor asignado no firma las conciliaciones.',
          verificadoPor: usuarioDe(contexto, usuarioDueno),
          verificadoEn: momento(sumarDias(hoy, -1)),
          ...(nuevoId ? { hallazgoNuevoId: nuevoId } : {}),
        },
      });
    }
  }
}

/** Área (cargo) a la que se dirige cada informe, según sus hallazgos; la usa la encuesta de satisfacción. */
export const AREA_POR_INFORME: Readonly<Record<string, string>> = Object.fromEntries(
  HALLAZGOS.map((hallazgo) => [hallazgo.informe, hallazgo.area]),
);
