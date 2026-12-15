import type { Prisma } from '@prisma/client';
import { fecha, momento, sumarDias, type ContextoSemilla } from './contexto.js';
import {
  ACTIVIDADES_2027,
  BRECHAS_2027,
  CAPACIDAD_2027,
  CODIGOS_EQUIPO,
  CONTEXTO_2027,
  HORAS_ADICIONALES_2027,
  OBJETIVOS_2027,
  UNIDADES_2027,
  totalHoras,
  type CodigoEquipo,
} from './datos-plan-2027.js';

function usuarioDe(contexto: ContextoSemilla, nombreUsuario: string): string {
  const id = contexto.usuarios[nombreUsuario];
  if (!id) throw new Error(`Usuario no sembrado: ${nombreUsuario}`);
  return id;
}

/** PAAR 2027 en borrador, tal como quedaría tras importar el Excel de ejemplo (F-01, CA-01.1). */
export async function sembrarPlan2027(contexto: ContextoSemilla): Promise<void> {
  const { prisma, hoy, integrantes } = contexto;
  const autor = usuarioDe(contexto, 'amolina');

  const plan = await prisma.planAuditoria.create({
    data: {
      anio: 2027,
      estado: 'borrador',
      origen: 'importacion:PAAR_ejemplo.xlsx',
      contexto: CONTEXTO_2027.map((par) => ({ ...par })),
      objetivos: [...OBJETIVOS_2027],
      brechas: [...BRECHAS_2027],
      creadoPor: autor,
      creadoEn: momento(sumarDias(hoy, -12)),
    },
  });

  await prisma.capacidadPlan.create({ data: { planId: plan.id, ...CAPACIDAD_2027 } });
  await prisma.horasAdicionalesPlan.createMany({
    data: CODIGOS_EQUIPO.map((codigo) => ({
      planId: plan.id,
      integranteId: integrantes[codigo],
      horasSeguimiento: HORAS_ADICIONALES_2027[codigo].seguimiento,
      horasInformes: HORAS_ADICIONALES_2027[codigo].informes,
    })),
  });
  await prisma.unidadAuditable.createMany({
    data: UNIDADES_2027.map((unidad) => ({ planId: plan.id, ...unidad })),
  });

  // Las normativas del plan vienen del catálogo: así el catálogo sabe cuáles ya están en el plan.
  const catalogo = new Map(
    (await prisma.actividadNormativa.findMany()).map((item) => [item.nombre, item.id]),
  );
  for (const datos of ACTIVIDADES_2027) {
    const actividad = await prisma.actividadPlan.create({
      data: {
        planId: plan.id,
        ...(datos.tipo === 'normativa' && catalogo.has(datos.nombre)
          ? { actividadNormativaId: catalogo.get(datos.nombre) ?? null }
          : {}),
        codigoUnidad: datos.codigoUnidad,
        codigo: datos.codigo,
        nombre: datos.nombre,
        objetivo: datos.objetivo,
        tipo: datos.tipo,
        meses: [...datos.meses],
        textoPeriodo: datos.textoPeriodo,
        creadoPor: autor,
      },
    });
    await prisma.horasActividad.createMany({
      data: CODIGOS_EQUIPO.filter((codigo) => datos.horas[codigo] > 0).map((codigo) => ({
        actividadId: actividad.id,
        integranteId: integrantes[codigo],
        horas: datos.horas[codigo],
      })),
    });
  }

  await prisma.importacion.create({
    data: {
      tipo: 'plan_completo',
      nombreArchivo: 'PAAR_ejemplo.xlsx',
      resumen: {
        unidades: UNIDADES_2027.length,
        actividades: ACTIVIDADES_2027.length,
        horas: totalHoras(ACTIVIDADES_2027),
      },
      advertencias: [
        { actividad: 'N2', mensaje: 'Según calendario SEPS: la actividad queda sin meses' },
      ],
      creadoPor: autor,
      creadoEn: momento(sumarDias(hoy, -12)),
    },
  });

  await prisma.cambioPlan.createMany({
    data: [
      {
        planId: plan.id,
        ocurridoEn: momento(sumarDias(hoy, -12)),
        actorId: autor,
        nombreActor: 'Andrés Molina',
        rolActor: 'auditor',
        accion: 'importado',
        objeto: 'Plan 2027',
        despues: `${UNIDADES_2027.length} unidades y ${ACTIVIDADES_2027.length} actividades desde PAAR_ejemplo.xlsx`,
        faseBorrador: true,
      },
    ],
  });
}

interface ActividadDatos2026 {
  readonly codigoUnidad: string | null;
  readonly codigo: string;
  readonly nombre: string;
  readonly tipo: 'basada_en_riesgo' | 'normativa' | 'continua';
  readonly estado:
    | 'ejecutada'
    | 'en_ejecucion'
    | 'inicio_por_aprobar'
    | 'planificada'
    | 'reprogramada'
    | 'cancelada';
  readonly meses: readonly number[];
  readonly horas: Partial<Record<CodigoEquipo, number>>;
  readonly horasReales?: number;
  /** Área del cargo a quien se notifica el inicio del trabajo. */
  readonly areaNotificada?: string;
  /** Usuario que inicia el trabajo. */
  readonly inicia?: string;
}

const ACTIVIDADES_2026: readonly ActividadDatos2026[] = [
  {
    codigoUnidad: 'U3',
    codigo: 'U3',
    nombre: 'Prevención de lavado de activos',
    tipo: 'normativa',
    estado: 'ejecutada',
    meses: [1, 2, 3],
    horas: { A3: 480 },
    horasReales: 497,
    areaNotificada: 'Oficial de Cumplimiento',
    inicia: 'amolina',
  },
  {
    codigoUnidad: null,
    codigo: 'N1',
    nombre: 'Plan de recuperación y continuidad',
    tipo: 'normativa',
    estado: 'ejecutada',
    meses: [3, 4],
    horas: { A3: 260 },
    horasReales: 248,
    areaNotificada: 'Jefatura de TI',
    inicia: 'amolina',
  },
  {
    codigoUnidad: 'U8',
    codigo: 'U8',
    nombre: 'Contabilidad y EE. FF.',
    tipo: 'basada_en_riesgo',
    estado: 'ejecutada',
    meses: [1, 2],
    horas: { A1: 220 },
    horasReales: 231,
    areaNotificada: 'Contador General',
    inicia: 'rparedes',
  },
  {
    codigoUnidad: 'U5',
    codigo: 'U5',
    nombre: 'Captaciones y depósitos a plazo',
    tipo: 'basada_en_riesgo',
    estado: 'ejecutada',
    meses: [4, 5],
    horas: { A1: 180 },
    horasReales: 175,
    areaNotificada: 'Gerencia de Negocios',
    inicia: 'rparedes',
  },
  {
    codigoUnidad: 'U6',
    codigo: 'U6',
    nombre: 'Tesorería y liquidez',
    tipo: 'basada_en_riesgo',
    estado: 'ejecutada',
    meses: [6, 7],
    horas: { AI: 60, A2: 240 },
    horasReales: 288,
    areaNotificada: 'Gerencia Financiera',
    inicia: 'pvega',
  },
  {
    codigoUnidad: 'U2',
    codigo: 'U2',
    nombre: 'Recuperación y cobranza',
    tipo: 'basada_en_riesgo',
    estado: 'en_ejecucion',
    meses: [9, 10, 11],
    horas: { A2: 340, A1: 80 },
    areaNotificada: 'Jefatura de Cobranzas',
    inicia: 'mcastillo',
  },
  {
    codigoUnidad: null,
    codigo: 'N2',
    nombre: 'Seguridad de los canales digitales',
    tipo: 'continua',
    estado: 'en_ejecucion',
    meses: [8, 9, 10],
    horas: { A3: 300 },
    areaNotificada: 'Jefatura de TI',
    inicia: 'amolina',
  },
  {
    codigoUnidad: 'U7',
    codigo: 'U7',
    nombre: 'Gestión integral de riesgos',
    tipo: 'basada_en_riesgo',
    estado: 'en_ejecucion',
    meses: [10, 11],
    horas: { A2: 200, AI: 40 },
    areaNotificada: 'Gerencia Financiera',
    inicia: 'mcastillo',
  },
  {
    codigoUnidad: 'U1',
    codigo: 'U1',
    nombre: 'Crédito: analítica del core',
    tipo: 'basada_en_riesgo',
    estado: 'en_ejecucion',
    meses: [9, 10],
    horas: { A3: 150, A1: 200 },
    areaNotificada: 'Gerencia de Negocios',
    inicia: 'amolina',
  },
  {
    codigoUnidad: 'U9',
    codigo: 'U9',
    nombre: 'Talento humano y nómina',
    tipo: 'basada_en_riesgo',
    estado: 'inicio_por_aprobar',
    meses: [11],
    horas: { A2: 140 },
    areaNotificada: 'Contador General',
    inicia: 'mcastillo',
  },
  {
    codigoUnidad: 'U10',
    codigo: 'U10',
    nombre: 'Adquisiciones y proveedores',
    tipo: 'basada_en_riesgo',
    estado: 'planificada',
    meses: [12],
    horas: { A2: 220 },
  },
  {
    codigoUnidad: null,
    codigo: 'N3',
    nombre: 'Conducta de mercado',
    tipo: 'normativa',
    estado: 'reprogramada',
    meses: [12],
    horas: { A2: 200 },
  },
  {
    codigoUnidad: 'U11',
    codigo: 'U11',
    nombre: 'Gobierno cooperativo y ética',
    tipo: 'basada_en_riesgo',
    estado: 'cancelada',
    meses: [4],
    horas: {},
  },
];

const CODIGOS_UNIDADES_2026 = ['U1', 'U2', 'U3', 'U5', 'U6', 'U7', 'U8', 'U9', 'U10', 'U11'];

/**
 * PAAR 2026 aprobado, enviado al ente de control y en ejecución, con actividades en todos los
 * estados, solicitudes de cambio y su historial. Devuelve el identificador de cada actividad por código.
 */
export async function sembrarPlan2026(contexto: ContextoSemilla): Promise<Record<string, string>> {
  const { prisma, hoy, integrantes } = contexto;
  const jefatura = usuarioDe(contexto, 'pvega');

  const plan = await prisma.planAuditoria.create({
    data: {
      anio: 2026,
      estado: 'enviado',
      numeroActaAprobacion: 'CV-061-2025',
      aprobadoEn: momento(fecha('2025-12-09')),
      aprobadoPor: jefatura,
      enviadoEn: fecha('2025-12-12'),
      origen: 'en_blanco',
      contexto: [
        { etiqueta: 'Segmento', valor: '2' },
        { etiqueta: 'Aprobación', valor: 'Consejo de Vigilancia; acta CV-061-2025' },
      ],
      objetivos: ['Cumplir el 100 % de las actividades normativas de la SEPS.'],
      creadoPor: jefatura,
      creadoEn: momento(fecha('2025-11-20')),
    },
  });

  await prisma.capacidadPlan.create({ data: { planId: plan.id, ...CAPACIDAD_2027 } });
  await prisma.unidadAuditable.createMany({
    data: UNIDADES_2027.filter((unidad) => CODIGOS_UNIDADES_2026.includes(unidad.codigo)).map(
      (unidad) => ({ planId: plan.id, ...unidad }),
    ),
  });

  const actividades: Record<string, string> = {};
  for (const datos of ACTIVIDADES_2026) {
    const actividad = await prisma.actividadPlan.create({
      data: {
        planId: plan.id,
        codigoUnidad: datos.codigoUnidad,
        codigo: datos.codigo,
        nombre: datos.nombre,
        tipo: datos.tipo,
        estado: datos.estado,
        meses: [...datos.meses],
        ...(datos.horasReales !== undefined ? { horasReales: datos.horasReales } : {}),
        creadoPor: jefatura,
      },
    });
    actividades[datos.codigo] = actividad.id;

    const horas = CODIGOS_EQUIPO.flatMap((codigo) => {
      const cantidad = datos.horas[codigo];
      return cantidad
        ? [{ actividadId: actividad.id, integranteId: integrantes[codigo], horas: cantidad }]
        : [];
    });
    await prisma.horasActividad.createMany({ data: horas });

    // Inicio formal del trabajo: programa, aviso al área y declaración de independencia (F-02).
    if (datos.inicia && datos.areaNotificada && datos.estado !== 'planificada') {
      const aprobado =
        (datos.estado === 'ejecutada' || datos.estado === 'en_ejecucion') &&
        datos.inicia !== 'pvega';
      await prisma.inicioActividad.create({
        data: {
          actividadId: actividad.id,
          referenciaPrograma: `Programa de auditoría ${datos.codigo} 2026.pdf`,
          cargoNotificadoId: contexto.cargos[datos.areaNotificada] ?? null,
          independenciaDeclaradaPor: usuarioDe(contexto, datos.inicia),
          declaradaEn: momento(sumarDias(hoy, -60)),
          // Lo que inicia la Jefatura no necesita aprobación; lo de un Auditor lo aprueba la Jefatura.
          ...(aprobado ? { aprobadoPor: jefatura, aprobadoEn: momento(sumarDias(hoy, -59)) } : {}),
        },
      });
    }
  }

  await sembrarCambios2026(contexto, plan.id, actividades);
  return actividades;
}

/** Solicitudes de cambio al plan aprobado y el historial inmutable del PAAR 2026 (F-03, RF-18, RF-19). */
async function sembrarCambios2026(
  contexto: ContextoSemilla,
  planId: string,
  actividades: Record<string, string>,
): Promise<void> {
  const { prisma, hoy } = contexto;
  const jefatura = usuarioDe(contexto, 'pvega');
  const idActividad = (codigo: string): string => {
    const id = actividades[codigo];
    if (!id) throw new Error(`Actividad 2026 no sembrada: ${codigo}`);
    return id;
  };

  const solicitudes: Prisma.SolicitudCambioPlanUncheckedCreateInput[] = [
    {
      planId,
      tipo: 'reprogramar',
      actividadId: idActividad('N3'),
      datos: { mesOrigen: 6, mesDestino: 12 },
      motivo: 'La salida de la app móvil concentra al equipo en el primer semestre',
      estado: 'aplicada',
      solicitadoPor: usuarioDe(contexto, 'mcastillo'),
      solicitadoEn: momento(sumarDias(hoy, -75)),
      resueltoPor: jefatura,
      resueltoEn: momento(sumarDias(hoy, -74)),
    },
    {
      planId,
      tipo: 'cancelar',
      actividadId: idActividad('U11'),
      datos: {},
      motivo:
        'Se traslada al PAAR 2027 porque el Reglamento de Buen Gobierno aún se está adecuando',
      estado: 'aplicada',
      solicitadoPor: usuarioDe(contexto, 'rparedes'),
      solicitadoEn: momento(sumarDias(hoy, -150)),
      resueltoPor: jefatura,
      resueltoEn: momento(sumarDias(hoy, -149)),
    },
    {
      planId,
      tipo: 'reprogramar',
      actividadId: idActividad('U10'),
      datos: { mesOrigen: 12, mesDestino: 3, meses: [3] },
      motivo: 'Los contratos de la migración se firman en enero; se audita después',
      estado: 'pendiente',
      solicitadoPor: usuarioDe(contexto, 'mcastillo'),
      solicitadoEn: momento(sumarDias(hoy, -2)),
    },
    {
      planId,
      tipo: 'agregar',
      datos: {
        nombre: 'Revisión especial de reprogramaciones sucesivas',
        tipo: 'continua',
        meses: [11, 12],
      },
      motivo: 'La mora por inundaciones exige revisar las reprogramaciones de crédito',
      estado: 'pendiente',
      solicitadoPor: usuarioDe(contexto, 'rparedes'),
      solicitadoEn: momento(sumarDias(hoy, -1)),
    },
  ];

  const creadas = [];
  for (const solicitud of solicitudes)
    creadas.push(await prisma.solicitudCambioPlan.create({ data: solicitud }));

  // La actividad con un cambio pendiente queda marcada para mostrarla "por aprobar" en el cronograma.
  const reprogramacionPendiente = creadas[2];
  if (reprogramacionPendiente) {
    await prisma.actividadPlan.update({
      where: { id: idActividad('U10') },
      data: { solicitudPendienteId: reprogramacionPendiente.id },
    });
  }

  // El alta pendiente existe como actividad «no planificada» enlazada a su solicitud: no suma horas hasta que se apruebe.
  const altaPendiente = creadas[3];
  if (altaPendiente) {
    const actividad = await prisma.actividadPlan.create({
      data: {
        planId,
        codigo: 'N4',
        nombre: 'Revisión especial de reprogramaciones sucesivas',
        tipo: 'continua',
        meses: [11, 12],
        noPlanificada: true,
        solicitudPendienteId: altaPendiente.id,
        creadoPor: usuarioDe(contexto, 'rparedes'),
      },
    });
    await prisma.horasActividad.create({
      data: { actividadId: actividad.id, integranteId: contexto.integrantes.A1, horas: 120 },
    });
    await prisma.solicitudCambioPlan.update({
      where: { id: altaPendiente.id },
      data: { actividadId: actividad.id },
    });
  }

  const [reprogramada, cancelada, pendienteReprogramar, pendienteAgregar] = creadas;
  await prisma.cambioPlan.createMany({
    data: [
      {
        planId,
        ocurridoEn: momento(fecha('2025-12-09')),
        actorId: jefatura,
        nombreActor: 'Paola Vega',
        rolActor: 'jefatura_auditoria',
        accion: 'aprobado',
        objeto: 'Plan 2026',
        antes: 'Borrador',
        despues: 'Aprobado (acta CV-061-2025)',
      },
      {
        planId,
        ocurridoEn: momento(fecha('2025-12-12')),
        actorId: jefatura,
        nombreActor: 'Paola Vega',
        rolActor: 'jefatura_auditoria',
        accion: 'enviado',
        objeto: 'Plan 2026',
        despues: 'Enviado a la SEPS el 12/12/2025',
      },
      {
        planId,
        ocurridoEn: momento(sumarDias(hoy, -74)),
        actorId: jefatura,
        nombreActor: 'Paola Vega',
        rolActor: 'jefatura_auditoria',
        accion: 'reprogramado',
        objeto: 'Actividad N3',
        antes: 'Junio',
        despues: 'Diciembre',
        motivo: `${solicitudes[0]?.motivo ?? ''} (solicitado por Mauricio Castillo)`,
        ...(reprogramada ? { solicitudCambioId: reprogramada.id } : {}),
      },
      {
        planId,
        ocurridoEn: momento(sumarDias(hoy, -149)),
        actorId: jefatura,
        nombreActor: 'Paola Vega',
        rolActor: 'jefatura_auditoria',
        accion: 'cancelado',
        objeto: 'Actividad U11',
        antes: 'Planificada (abril)',
        despues: 'Cancelada',
        motivo: `${solicitudes[1]?.motivo ?? ''} (solicitado por Rosa Paredes)`,
        ...(cancelada ? { solicitudCambioId: cancelada.id } : {}),
      },
      {
        planId,
        ocurridoEn: momento(sumarDias(hoy, -2)),
        actorId: usuarioDe(contexto, 'mcastillo'),
        nombreActor: 'Mauricio Castillo',
        rolActor: 'auditor',
        accion: 'solicitado',
        objeto: 'Actividad U10',
        antes: 'Diciembre',
        despues: 'Marzo (pendiente de aprobación)',
        motivo: solicitudes[2]?.motivo ?? '',
        ...(pendienteReprogramar ? { solicitudCambioId: pendienteReprogramar.id } : {}),
      },
      {
        planId,
        ocurridoEn: momento(sumarDias(hoy, -1)),
        actorId: usuarioDe(contexto, 'rparedes'),
        nombreActor: 'Rosa Paredes',
        rolActor: 'auditor',
        accion: 'solicitado',
        objeto: 'Actividad nueva N4',
        despues: 'Revisión especial de reprogramaciones sucesivas (pendiente de aprobación)',
        motivo: solicitudes[3]?.motivo ?? '',
        ...(pendienteAgregar ? { solicitudCambioId: pendienteAgregar.id } : {}),
      },
    ],
  });
}
