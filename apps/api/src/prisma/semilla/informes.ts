import type { OrigenInforme } from '@sigaud/shared';
import { fecha, momento, sha256De, sumarDias, type ContextoSemilla } from './contexto.js';

interface PapelDatos {
  readonly nombre: string;
  readonly tipo: 'sharepoint' | 'nas';
  readonly revisado: boolean;
}

interface InformeDatos {
  readonly codigo: string;
  readonly asunto: string;
  readonly origen: OrigenInforme;
  readonly estado: 'borrador' | 'en_revision' | 'devuelto' | 'emitido';
  /** Código de la actividad del PAAR 2026 a la que corresponde. */
  readonly actividad: string;
  /** Usuario dueño del informe: quien lo creó. */
  readonly dueno: string;
  /** Día de emisión, relativo a "hoy" (negativo = hace N días) o fecha fija. */
  readonly emitido?: string | number;
  readonly notaDevolucion?: string;
  readonly papeles: readonly PapelDatos[];
  readonly acuseGerencia?: boolean;
  readonly acuseOrgano?: boolean;
}

const INFORMES: readonly InformeDatos[] = [
  {
    codigo: 'INF2026-1',
    asunto: 'Prevención de lavado de activos',
    origen: 'INF',
    estado: 'emitido',
    actividad: 'U3',
    dueno: 'amolina',
    emitido: '2026-03-18',
    papeles: [
      { nombre: 'Programa de trabajo.xlsx', tipo: 'sharepoint', revisado: true },
      { nombre: 'Análisis de alertas.xlsx', tipo: 'nas', revisado: true },
    ],
    acuseGerencia: true,
    acuseOrgano: true,
  },
  {
    codigo: 'INF2026-2',
    asunto: 'Plan de recuperación y continuidad',
    origen: 'INF',
    estado: 'emitido',
    actividad: 'N1',
    dueno: 'amolina',
    emitido: '2026-02-12',
    papeles: [
      { nombre: 'Pruebas de restauración.pdf', tipo: 'nas', revisado: true },
      { nombre: 'Matriz de continuidad.xlsx', tipo: 'sharepoint', revisado: true },
    ],
    acuseGerencia: true,
    acuseOrgano: true,
  },
  {
    codigo: 'INF2026-3',
    asunto: 'Seguridad de los canales digitales',
    origen: 'INF',
    estado: 'en_revision',
    actividad: 'N2',
    dueno: 'amolina',
    papeles: [
      { nombre: 'Pruebas de acceso.pdf', tipo: 'sharepoint', revisado: true },
      { nombre: 'Revisión de configuraciones.xlsx', tipo: 'sharepoint', revisado: false },
    ],
  },
  {
    codigo: 'INF2026-4',
    asunto: 'Crédito: analítica del core',
    origen: 'INF',
    estado: 'borrador',
    actividad: 'U1',
    dueno: 'amolina',
    papeles: [{ nombre: 'Extracción de cartera.xlsx', tipo: 'sharepoint', revisado: false }],
  },
  {
    codigo: 'INT2026-1',
    asunto: 'Contabilidad y estados financieros',
    origen: 'INT',
    estado: 'emitido',
    actividad: 'U8',
    dueno: 'rparedes',
    emitido: '2026-02-20',
    papeles: [
      { nombre: 'Conciliaciones.xlsx', tipo: 'nas', revisado: true },
      { nombre: 'Provisiones.xlsx', tipo: 'sharepoint', revisado: true },
    ],
    acuseGerencia: true,
    acuseOrgano: true,
  },
  {
    codigo: 'INT2026-2',
    asunto: 'Captaciones y depósitos a plazo',
    origen: 'INT',
    estado: 'emitido',
    actividad: 'U5',
    dueno: 'rparedes',
    emitido: '2026-06-10',
    papeles: [
      { nombre: 'Muestra de depósitos.xlsx', tipo: 'sharepoint', revisado: true },
      { nombre: 'Cuentas inactivas.pdf', tipo: 'sharepoint', revisado: true },
    ],
    acuseGerencia: true,
    acuseOrgano: false,
  },
  {
    codigo: 'INT2026-3',
    asunto: 'Tesorería y liquidez',
    origen: 'INT',
    estado: 'emitido',
    actividad: 'U6',
    dueno: 'pvega',
    emitido: -13,
    papeles: [
      { nombre: 'Brechas de liquidez.xlsx', tipo: 'sharepoint', revisado: true },
      { nombre: 'Custodia de inversiones.pdf', tipo: 'sharepoint', revisado: true },
    ],
    acuseGerencia: false,
    acuseOrgano: false,
  },
  {
    codigo: 'INT2026-4',
    asunto: 'Recuperación y cobranza (avance)',
    origen: 'INT',
    estado: 'devuelto',
    actividad: 'U2',
    dueno: 'mcastillo',
    notaDevolucion:
      'Falta sustentar la muestra de reprogramaciones sucesivas y la antigüedad de mora.',
    papeles: [{ nombre: 'Antigüedad de mora.xlsx', tipo: 'sharepoint', revisado: false }],
  },
  {
    codigo: 'INT2026-5',
    asunto: 'Gestión integral de riesgos',
    origen: 'INT',
    estado: 'borrador',
    actividad: 'U7',
    dueno: 'mcastillo',
    papeles: [],
  },
];

export interface InformeSembrado {
  readonly id: string;
  readonly codigo: string;
  readonly origen: OrigenInforme;
  /** Momento de la emisión; `undefined` si el informe aún no se emite. */
  readonly emitidoEn: Date | undefined;
  readonly duenoId: string;
}

function usuarioDe(contexto: ContextoSemilla, nombreUsuario: string): string {
  const id = contexto.usuarios[nombreUsuario];
  if (!id) throw new Error(`Usuario no sembrado: ${nombreUsuario}`);
  return id;
}

/**
 * Informes en todos los estados (RF-31), con sus papeles de trabajo, reunión de cierre,
 * distribución con acuse y encuesta de satisfacción (RF-32 a RF-37).
 */
export async function sembrarInformes(
  contexto: ContextoSemilla,
  actividades: Record<string, string>,
): Promise<Record<string, InformeSembrado>> {
  const { prisma, hoy } = contexto;
  const jefatura = usuarioDe(contexto, 'pvega');
  const resultado: Record<string, InformeSembrado> = {};

  for (const datos of INFORMES) {
    const duenoId = usuarioDe(contexto, datos.dueno);
    const emitidoEn =
      datos.emitido === undefined
        ? undefined
        : momento(
            typeof datos.emitido === 'number'
              ? sumarDias(hoy, datos.emitido)
              : fecha(datos.emitido),
          );
    const actividadId = actividades[datos.actividad];
    if (!actividadId) throw new Error(`Actividad no sembrada: ${datos.actividad}`);
    const anioInforme = emitidoEn ?? sumarDias(hoy, -30);

    const informe = await prisma.informeAuditoria.create({
      data: {
        codigo: datos.codigo,
        asunto: datos.asunto,
        origen: datos.origen,
        estado: datos.estado,
        actividadId,
        carpetaNas: `2026/${datos.codigo}`,
        ...(datos.notaDevolucion ? { notaDevolucion: datos.notaDevolucion } : {}),
        ...(emitidoEn ? { emitidoEn, emitidoPor: jefatura } : {}),
        creadoPor: duenoId,
        creadoEn: sumarDias(anioInforme, -20),
      },
    });

    // La actividad se cierra con el informe emitido (F-02).
    if (datos.estado === 'emitido') {
      await prisma.actividadPlan.update({
        where: { id: actividadId },
        data: { informeId: informe.id },
      });
    }

    for (const papel of datos.papeles) {
      const rutaRelativa = `2026/${datos.codigo}/02_Papeles de trabajo/${papel.nombre}`;
      const archivo =
        papel.tipo === 'nas'
          ? await prisma.archivo.create({
              data: {
                almacenamiento: 'nas',
                rutaRelativa,
                nombreOriginal: papel.nombre,
                tipoMime: 'application/octet-stream',
                tamanoBytes: 184_320n,
                sha256: sha256De(rutaRelativa),
                creadoPor: duenoId,
              },
            })
          : undefined;
      await prisma.papelTrabajo.create({
        data: {
          informeId: informe.id,
          nombre: papel.nombre,
          tipo: papel.tipo,
          subidoPor: duenoId,
          subidoEn: sumarDias(anioInforme, -10),
          ...(archivo
            ? { archivoId: archivo.id }
            : {
                url: `https://horizonteandino.sharepoint.com/sites/auditoria/${datos.codigo}/${encodeURIComponent(papel.nombre)}`,
              }),
          // El visto bueno lo da la Jefatura; en sus propios informes lo da quien revisa el trabajo.
          ...(papel.revisado
            ? { revisadoPor: jefatura, revisadoEn: sumarDias(anioInforme, -6) }
            : {}),
        },
      });
    }

    if (datos.estado === 'emitido' && emitidoEn) {
      await prisma.reunionCierre.create({
        data: {
          informeId: informe.id,
          realizadaEl: sumarDias(emitidoEn, -5),
          numeroActa: `RC-${datos.codigo}`,
          asistentes: 'Jefatura de Auditoría, auditor responsable y titular del área auditada',
          respuestaEscrita: datos.origen === 'INF',
        },
      });
      await prisma.distribucionInforme.createMany({
        data: [
          {
            informeId: informe.id,
            destinatario: 'gerencia',
            ...(datos.acuseGerencia
              ? { acuseDadoPor: usuarioDe(contexto, 'gerencia'), acuseEn: sumarDias(emitidoEn, 2) }
              : {}),
          },
          {
            informeId: informe.id,
            destinatario: 'organo_aprobador',
            ...(datos.acuseOrgano
              ? { acuseDadoPor: usuarioDe(contexto, 'consejo'), acuseEn: sumarDias(emitidoEn, 5) }
              : {}),
          },
        ],
      });
    }

    resultado[datos.codigo] = {
      id: informe.id,
      codigo: datos.codigo,
      origen: datos.origen,
      emitidoEn,
      duenoId,
    };
  }
  return resultado;
}

/** Encuesta de satisfacción al área auditada, que se envía al emitir el informe (RF-35). */
export async function sembrarEncuestas(
  contexto: ContextoSemilla,
  informes: Record<string, InformeSembrado>,
  areaPorInforme: Record<string, string>,
): Promise<void> {
  const { prisma } = contexto;
  for (const [codigo, area] of Object.entries(areaPorInforme)) {
    const informe = informes[codigo];
    const cargoId = contexto.cargos[area];
    if (!informe?.emitidoEn || !cargoId) continue;
    const respondida = codigo === 'INF2026-1';
    await prisma.encuesta.create({
      data: {
        informeId: informe.id,
        cargoId,
        ...(respondida
          ? {
              claridad: 5,
              utilidad: 4,
              conducta: 5,
              comentario:
                'Las recomendaciones fueron claras y el equipo respetó los tiempos del área.',
              respondidaPor: contexto.usuarios.vchavez ?? null,
              respondidaEn: sumarDias(informe.emitidoEn, 4),
            }
          : {}),
      },
    });
  }
}

/** Usuario dueño de cada informe (quien lo creó), por código de informe. */
export const USUARIO_DUENO_POR_INFORME: Readonly<Record<string, string>> = Object.fromEntries(
  INFORMES.map((informe) => [informe.codigo, informe.dueno]),
);
