import type { PrismaClient } from '@prisma/client';
import { momento, sumarDias, type ContextoSemilla } from './contexto.js';
import { cargarConfiguracionPorDefecto } from '../configuracion-por-defecto.js';
import { sembrarConfiguracion } from './configuracion.js';
import { AREA_POR_INFORME, sembrarHallazgos } from './hallazgos.js';
import { USUARIO_DUENO_POR_INFORME, sembrarEncuestas, sembrarInformes } from './informes.js';
import { sembrarPersonas } from './personas.js';
import { sembrarPlan2026, sembrarPlan2027 } from './planes.js';

export interface ResumenSemilla {
  readonly usuarios: number;
  readonly cargos: number;
  readonly planes: number;
  readonly informes: number;
  readonly hallazgos: number;
}

/**
 * Carga la cooperativa ficticia **COAC Horizonte Andino Ltda.** (04 §7): configuración por defecto,
 * usuarios de demostración, el PAAR 2026 aprobado y el PAAR 2027 en borrador, nueve informes y
 * hallazgos en todos los estados. Todos los datos son inventados.
 *
 * `hoy` es la fecha de referencia: los vencimientos de los hallazgos se calculan respecto a ella.
 */
export async function sembrarDemostracion(
  prisma: PrismaClient,
  hoy: Date = new Date(),
): Promise<ResumenSemilla> {
  const fechaReferencia = new Date(
    Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()),
  );
  const contexto: ContextoSemilla = {
    prisma,
    hoy: fechaReferencia,
    usuarios: {},
    integrantes: { JA: '', A1: '', A2: '', AI: '' },
    cargos: {},
  };

  // En la demostración el doble factor es opcional para que todos ingresen solo con la contraseña "demo".
  await cargarConfiguracionPorDefecto(prisma, { politicaDobleFactor: 'opcional' });
  await sembrarPersonas(contexto);
  await sembrarConfiguracion(contexto);
  await sembrarPlan2027(contexto);
  const actividades2026 = await sembrarPlan2026(contexto);
  const informes = await sembrarInformes(contexto, actividades2026);
  await sembrarEncuestas(contexto, informes, AREA_POR_INFORME);
  await sembrarHallazgos(contexto, informes, USUARIO_DUENO_POR_INFORME);
  await sembrarNotificaciones(contexto);
  await sembrarBitacora(contexto);

  const [usuarios, cargos, planes, informesTotal, hallazgos] = await Promise.all([
    prisma.usuario.count(),
    prisma.cargo.count(),
    prisma.planAuditoria.count(),
    prisma.informeAuditoria.count(),
    prisma.hallazgo.count(),
  ]);
  return { usuarios, cargos, planes, informes: informesTotal, hallazgos };
}

/** Avisos dentro de la aplicación (campana) para que cada usuario de demostración vea algo pendiente. */
async function sembrarNotificaciones(contexto: ContextoSemilla): Promise<void> {
  const { prisma, hoy, usuarios } = contexto;
  const para = (nombreUsuario: string): string => {
    const id = usuarios[nombreUsuario];
    if (!id) throw new Error(`Usuario no sembrado: ${nombreUsuario}`);
    return id;
  };
  await prisma.notificacion.createMany({
    data: [
      {
        usuarioId: para('psalazar'),
        tipo: 'informe_emitido',
        titulo: 'Informe INT2026-3: presente su plan de acción',
        cuerpo: 'Tiene hallazgos a su cargo que esperan su respuesta.',
        enlace: '/hallazgos?estado=esperando_respuesta',
        creadoEn: momento(sumarDias(hoy, -13)),
      },
      {
        usuarioId: para('pvega'),
        tipo: 'solicitud_aprobacion',
        titulo: 'Solicitudes de cambio al PAAR 2026 por aprobar',
        cuerpo: 'Hay dos solicitudes pendientes.',
        enlace: '/plan/2026/cambios',
        creadoEn: momento(sumarDias(hoy, -1)),
      },
      {
        usuarioId: para('gerencia'),
        tipo: 'solicitud_aprobacion',
        titulo: 'Riesgo asumido por aprobar: INT2026-1-04',
        cuerpo: 'El área propone asumir el riesgo.',
        enlace: '/hallazgos/INT2026-1-04',
        creadoEn: momento(sumarDias(hoy, -20)),
      },
      {
        usuarioId: para('consejo'),
        tipo: 'riesgo_por_conocer',
        titulo: 'Riesgo asumido por conocer: INT2026-3-03',
        cuerpo: 'Registre el número de acta en que lo conoció.',
        enlace: '/hallazgos/INT2026-3-03',
        creadoEn: momento(sumarDias(hoy, -6)),
      },
    ],
  });
}

/** Entradas de la bitácora con el encadenamiento de hashes que calcula la base de datos (08 §7). */
async function sembrarBitacora(contexto: ContextoSemilla): Promise<void> {
  const { prisma, hoy, usuarios } = contexto;
  await prisma.bitacora.create({
    data: {
      accion: 'plan.aprobado',
      entidad: 'planes_auditoria',
      entidadId: '2026',
      antes: { estado: 'borrador' },
      despues: { estado: 'aprobado', numeroActa: 'CV-061-2025' },
      actorId: usuarios.pvega ?? null,
      nombreActor: 'Paola Vega',
      rolActor: 'jefatura_auditoria',
      ocurridoEn: momento(new Date('2025-12-09T00:00:00Z')),
    },
  });
  await prisma.bitacora.create({
    data: {
      accion: 'semilla.demo_cargada',
      entidad: 'organizacion',
      entidadId: '1',
      despues: {
        cooperativa: 'COAC Horizonte Andino Ltda.',
        fechaReferencia: hoy.toISOString().slice(0, 10),
      },
      ocurridoEn: momento(hoy),
    },
  });
}
