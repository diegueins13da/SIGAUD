import { verify } from '@node-rs/argon2';
import { ESTADOS_HALLAZGO, ESTADOS_INFORME } from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../../soporte-pruebas/base-datos.js';
import { sumarDias } from './contexto.js';
import { ACTIVIDADES_2027, UNIDADES_2027, totalHoras } from './datos-plan-2027.js';
import { CONTRASENA_DEMO } from './personas.js';
import { sembrarDemostracion, type ResumenSemilla } from './semilla.js';

const HOY = new Date('2026-11-10T00:00:00Z');

let baseDatos: BaseDatosPrueba;
let resumen: ResumenSemilla;

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  resumen = await sembrarDemostracion(baseDatos.prisma, HOY);
}, 120_000);

afterAll(async () => {
  await baseDatos.eliminar();
});

describe('semilla de demostración (04 §7)', () => {
  it('carga la cooperativa ficticia con su configuración por defecto', async () => {
    const { prisma } = baseDatos;
    const organizacion = await prisma.organizacion.findUniqueOrThrow({ where: { id: 1 } });
    expect(organizacion).toMatchObject({
      nombre: 'COAC Horizonte Andino Ltda.',
      siglaEnteControl: 'SEPS',
    });
    const configuracion = await prisma.configuracionAuditoria.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(configuracion).toMatchObject({
      tamanoEscala: 5,
      organoAprobador: 'Consejo de Vigilancia',
      plazoDiasAlto: 90,
      plazoDiasMedio: 180,
      plazoDiasBajo: 365,
      fechaLimiteEnvio: '15/12',
    });
    const niveles = await prisma.nivelRiesgo.findMany({ orderBy: { desdePuntaje: 'asc' } });
    expect(niveles.map((nivel) => [nivel.nombre, nivel.desdePuntaje])).toEqual([
      ['Bajo', 1],
      ['Medio', 5],
      ['Alto', 10],
      ['Crítico', 16],
    ]);
    expect(await prisma.puntoEscalaRiesgo.count()).toBe(10);
    expect(await prisma.actividadNormativa.count()).toBe(4);
    expect(await prisma.definicionIndicador.count()).toBe(6);
    expect(await prisma.reglaAlerta.count()).toBe(8);
  });

  it('crea los usuarios de demostración con un solo rol cada uno y contraseña "demo"', async () => {
    const { prisma } = baseDatos;
    expect(resumen.usuarios).toBe(13);
    expect(await prisma.rol.count()).toBe(6);
    expect(await prisma.rolUsuario.count()).toBe(13);

    const jefa = await prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'pvega' },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(jefa.rolUsuario?.rol.clave).toBe('jefatura_auditoria');
    expect(jefa.hashContrasena).toMatch(/^\$argon2id\$/);
    expect(await verify(jefa.hashContrasena ?? '', CONTRASENA_DEMO)).toBe(true);

    for (const [nombreUsuario, clave] of [
      ['amolina', 'auditor'],
      ['crios', 'auditado'],
      ['gerencia', 'gerencia'],
      ['consejo', 'organo_aprobador'],
      ['admin', 'administrador'],
    ] as const) {
      const usuario = await prisma.usuario.findUniqueOrThrow({
        where: { nombreUsuario },
        include: { rolUsuario: { include: { rol: true } } },
      });
      expect(usuario.rolUsuario?.rol.clave, nombreUsuario).toBe(clave);
    }
  });

  it('crea el equipo de auditoría, 6 cargos con su titular y una suplencia vigente', async () => {
    const { prisma } = baseDatos;
    expect((await prisma.integranteEquipoAuditoria.findMany()).map((i) => i.codigo).sort()).toEqual(
      ['A1', 'A2', 'A3', 'AI'],
    );
    expect(resumen.cargos).toBe(6);
    const titularesVigentes = await prisma.titularCargo.findMany({ where: { hasta: null } });
    expect(titularesVigentes).toHaveLength(6);
    const suplencia = await prisma.suplencia.findFirstOrThrow();
    expect(suplencia.desde.getTime()).toBeLessThanOrEqual(HOY.getTime());
    expect(suplencia.hasta.getTime()).toBeGreaterThanOrEqual(HOY.getTime());
  });
});

describe('PAAR 2027 en borrador (F-01, CA-01.1)', () => {
  it('tiene 12 unidades y 15 actividades que suman 4 650 horas', async () => {
    const { prisma } = baseDatos;
    const plan = await prisma.planAuditoria.findFirstOrThrow({
      where: { anio: 2027, eliminadoEn: null },
    });
    expect(plan.estado).toBe('borrador');
    expect(await prisma.unidadAuditable.count({ where: { planId: plan.id } })).toBe(12);
    expect(await prisma.actividadPlan.count({ where: { planId: plan.id } })).toBe(15);
    const horas = await prisma.horasActividad.aggregate({
      where: { actividad: { planId: plan.id } },
      _sum: { horas: true },
    });
    expect(horas._sum.horas).toBe(4650);
    expect(totalHoras(ACTIVIDADES_2027)).toBe(4650);
    expect(UNIDADES_2027).toHaveLength(12);
  });

  it('deja una actividad normativa sin meses ("Según calendario SEPS")', async () => {
    const actividad = await baseDatos.prisma.actividadPlan.findFirstOrThrow({
      where: { plan: { anio: 2027 }, codigo: 'N2' },
    });
    expect(actividad.meses).toEqual([]);
    expect(actividad.textoPeriodo).toBe('Según calendario SEPS');
  });

  it('cuadra con la capacidad del plan: 5 668 horas disponibles y todas asignadas', async () => {
    const { prisma } = baseDatos;
    const capacidad = await prisma.capacidadPlan.findFirstOrThrow({
      where: { plan: { anio: 2027 } },
    });
    const bruta = capacidad.personas * capacidad.diasLaborables * capacidad.horasPorDia;
    // El Excel de ejemplo redondea a la decena las horas de administración y de reserva (748,8 → 750).
    // La regla definitiva de redondeo se fija en el cálculo de capacidad de T-401.
    const aDecena = (horas: number): number => Math.round(horas / 10) * 10;
    const disponible =
      bruta -
      capacidad.personas * capacidad.horasCapacitacion -
      aDecena((bruta * capacidad.porcentajeAdministracion) / 100) -
      aDecena((bruta * capacidad.porcentajeReserva) / 100);
    expect(disponible).toBe(5668);
    const adicionales = await prisma.horasAdicionalesPlan.aggregate({
      where: { plan: { anio: 2027 } },
      _sum: { horasSeguimiento: true, horasInformes: true },
    });
    expect(
      4650 + (adicionales._sum.horasSeguimiento ?? 0) + (adicionales._sum.horasInformes ?? 0),
    ).toBe(5668);
  });
});

describe('PAAR 2026 aprobado y en ejecución (F-02, F-03)', () => {
  it('está aprobado con acta y enviado, con actividades en todos los estados', async () => {
    const { prisma } = baseDatos;
    const plan = await prisma.planAuditoria.findFirstOrThrow({
      where: { anio: 2026, eliminadoEn: null },
    });
    expect(plan).toMatchObject({ estado: 'enviado', numeroActaAprobacion: 'CV-061-2025' });
    const estados = (await prisma.actividadPlan.findMany({ where: { planId: plan.id } })).map(
      (a) => a.estado,
    );
    for (const estado of [
      'ejecutada',
      'en_ejecucion',
      'inicio_por_aprobar',
      'planificada',
      'reprogramada',
      'cancelada',
    ]) {
      expect(estados, estado).toContain(estado);
    }
  });

  it('tiene solicitudes de cambio pendientes y aplicadas con su historial inmutable', async () => {
    const { prisma } = baseDatos;
    const solicitudes = await prisma.solicitudCambioPlan.findMany();
    expect(solicitudes.filter((s) => s.estado === 'pendiente')).toHaveLength(2);
    expect(solicitudes.filter((s) => s.estado === 'aplicada')).toHaveLength(2);
    const conPendiente = await prisma.actividadPlan.findMany({
      where: { solicitudPendienteId: { not: null } },
    });
    // La reprogramación de U10 y el alta N4: el alta existe como actividad aparte, sin contar hasta aprobarse.
    expect(conPendiente.map((actividad) => actividad.codigo).sort()).toEqual(['N4', 'U10']);
    expect(
      await prisma.cambioPlan.count({ where: { plan: { anio: 2026 } } }),
    ).toBeGreaterThanOrEqual(6);
  });
});

describe('informes y hallazgos', () => {
  it('tiene 9 informes y cubre todos los estados del informe', async () => {
    const informes = await baseDatos.prisma.informeAuditoria.findMany();
    expect(resumen.informes).toBe(9);
    expect([...new Set(informes.map((i) => i.estado))].sort()).toEqual([...ESTADOS_INFORME].sort());
    expect(informes.filter((i) => i.origen === 'INF')).toHaveLength(4);
  });

  it('los informes emitidos cumplen los requisitos de emisión (RF-34)', async () => {
    const { prisma } = baseDatos;
    const emitidos = await prisma.informeAuditoria.findMany({
      where: { estado: 'emitido' },
      include: { papelesTrabajo: true, reunionCierre: true, distribuciones: true },
    });
    expect(emitidos).toHaveLength(5);
    for (const informe of emitidos) {
      expect(
        informe.papelesTrabajo.every((papel) => papel.revisadoEn !== null),
        informe.codigo,
      ).toBe(true);
      expect(informe.reunionCierre, informe.codigo).not.toBeNull();
      expect(informe.distribuciones.map((d) => d.destinatario).sort(), informe.codigo).toEqual([
        'gerencia',
        'organo_aprobador',
      ]);
    }
  });

  it('tiene 23 hallazgos que cubren los 12 estados', async () => {
    const hallazgos = await baseDatos.prisma.hallazgo.findMany();
    expect(resumen.hallazgos).toBe(23);
    expect([...new Set(hallazgos.map((h) => h.estado))].sort()).toEqual(
      [...ESTADOS_HALLAZGO].sort(),
    );
  });

  it('incluye hallazgos vencidos y por vencer respecto a la fecha de referencia', async () => {
    const hallazgos = await baseDatos.prisma.hallazgo.findMany({ where: { estado: 'en_curso' } });
    const vencidos = hallazgos.filter((h) => h.fechaCompromiso && h.fechaCompromiso < HOY);
    const porVencer = hallazgos.filter(
      (h) =>
        h.fechaCompromiso && h.fechaCompromiso >= HOY && h.fechaCompromiso <= sumarDias(HOY, 15),
    );
    expect(vencidos.length).toBeGreaterThanOrEqual(1);
    expect(porVencer.length).toBeGreaterThanOrEqual(1);
  });

  it('respeta la escalera de reprogramaciones (RF-48)', async () => {
    const hallazgo = await baseDatos.prisma.hallazgo.findUniqueOrThrow({
      where: { codigo: 'INT2026-2-05' },
      include: { reprogramaciones: { orderBy: { fechaOrigen: 'asc' } } },
    });
    expect(hallazgo.cantidadReprogramaciones).toBe(2);
    expect(hallazgo.reprogramaciones.map((r) => [r.nivel, r.estado])).toEqual([
      ['auditor', 'aprobada'],
      ['jefatura', 'aprobada'],
      ['gerencia', 'pendiente'],
    ]);
    expect(hallazgo.fechaCompromisoOriginal?.getTime()).toBeLessThan(
      hallazgo.fechaCompromiso?.getTime() ?? 0,
    );
  });

  it('un hallazgo reincidente quedó vinculado al original con el sufijo -R (RF-49)', async () => {
    const { prisma } = baseDatos;
    const original = await prisma.hallazgo.findUniqueOrThrow({
      where: { codigo: 'INT2026-1-05' },
      include: { verificacionPosterior: true },
    });
    const reincidencia = await prisma.hallazgo.findUniqueOrThrow({
      where: { codigo: 'INT2026-1-05-R' },
    });
    expect(reincidencia.reincidenciaDeId).toBe(original.id);
    expect(original.verificacionPosterior).toMatchObject({
      resultado: 'reincidente',
      hallazgoNuevoId: reincidencia.id,
    });
  });

  it('los hallazgos de riesgo alto cerrados tienen verificación posterior; una ya venció', async () => {
    const { prisma } = baseDatos;
    const verificaciones = await prisma.verificacionPosterior.findMany({
      where: { resultado: null },
    });
    expect(verificaciones).toHaveLength(1);
    expect(verificaciones[0]?.venceEl.getTime()).toBeLessThan(HOY.getTime());
  });

  it('el riesgo asumido tiene sus tres etapas: por aprobar, aprobado y conocido por el órgano', async () => {
    const estados = (await baseDatos.prisma.riesgoAsumido.findMany()).map((r) => r.estado).sort();
    expect(estados).toEqual(['aprobado', 'conocido', 'pendiente_gerencia']);
  });

  it('las evidencias en el NAS guardan su huella SHA-256 y versiones', async () => {
    const evidencias = await baseDatos.prisma.evidencia.findMany({ where: { tipo: 'nas' } });
    expect(evidencias.length).toBeGreaterThanOrEqual(3);
    expect(evidencias.every((e) => /^[0-9a-f]{64}$/.test(e.sha256 ?? ''))).toBe(true);
    expect(evidencias.some((e) => e.version === 2)).toBe(true);
  });
});

describe('integridad de la bitácora', () => {
  it('la cadena de hashes de la bitácora sembrada es válida', async () => {
    const filas = await baseDatos.prisma.$queryRaw<{ valida: boolean; revisadas: bigint }[]>`
      SELECT valida, revisadas FROM bitacora_verificar()`;
    expect(filas[0]?.valida).toBe(true);
    expect(Number(filas[0]?.revisadas)).toBeGreaterThanOrEqual(2);
  });
});
