import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../soporte-pruebas/base-datos.js';
import {
  crearCargo,
  crearEntregable,
  crearHallazgo,
  crearInforme,
  crearUsuario,
} from '../soporte-pruebas/fabricas.js';

let baseDatos: BaseDatosPrueba;

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
}, 60_000);

afterAll(async () => {
  await baseDatos.eliminar();
});

interface ResultadoVerificacion {
  valida: boolean;
  revisadas: bigint;
  id_roto: bigint | null;
}

/** Ejecuta la función `bitacora_verificar()` que recorre la cadena de hashes. */
async function verificarCadena(): Promise<ResultadoVerificacion> {
  const filas = await baseDatos.prisma.$queryRaw<
    ResultadoVerificacion[]
  >`SELECT * FROM bitacora_verificar()`;
  const fila = filas[0];
  if (!fila) throw new Error('bitacora_verificar() no devolvió filas');
  return fila;
}

describe('bitácora: cadena de hashes (08 §7)', () => {
  it('encadena cada fila con la anterior y la verificación es correcta', async () => {
    const primera = await baseDatos.prisma.bitacora.create({
      data: { accion: 'configuracion.actualizada', entidad: 'organizacion' },
    });
    const segunda = await baseDatos.prisma.bitacora.create({
      data: {
        accion: 'informe.emitido',
        entidad: 'informes_auditoria',
        entidadId: 'X',
        despues: { estado: 'emitido' },
      },
    });
    expect(primera.hashAnterior).toBe('0'.repeat(64));
    expect(primera.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(segunda.hashAnterior).toBe(primera.hash);
    expect(await verificarCadena()).toMatchObject({ valida: true, id_roto: null });
  });

  it('ignora el hash enviado por la aplicación', async () => {
    const fila = await baseDatos.prisma.bitacora.create({
      data: { accion: 'usuario.desactivado', hashAnterior: 'a'.repeat(64), hash: 'b'.repeat(64) },
    });
    expect(fila.hash).not.toBe('b'.repeat(64));
    expect(await verificarCadena()).toMatchObject({ valida: true });
  });

  it('mantiene una única cadena con inserciones simultáneas', async () => {
    const antes = (await verificarCadena()).revisadas;
    await Promise.all(
      Array.from({ length: 20 }, (_, indice) =>
        baseDatos.prisma.bitacora.create({ data: { accion: `prueba.simultanea.${indice}` } }),
      ),
    );
    const despues = await verificarCadena();
    expect(despues.valida).toBe(true);
    expect(despues.revisadas - antes).toBe(20n);
  });

  it('detecta una manipulación hecha con permisos de administrador', async () => {
    const victima = await baseDatos.prisma.bitacora.create({
      data: { accion: 'ingreso.correcto' },
    });
    await baseDatos.prisma.$executeRawUnsafe(
      'ALTER TABLE bitacora DISABLE TRIGGER bitacora_solo_lectura',
    );
    try {
      await baseDatos.prisma
        .$executeRaw`UPDATE bitacora SET accion = 'ingreso.fallido' WHERE id = ${victima.id}`;
    } finally {
      await baseDatos.prisma.$executeRawUnsafe(
        'ALTER TABLE bitacora ENABLE TRIGGER bitacora_solo_lectura',
      );
    }
    const resultado = await verificarCadena();
    expect(resultado.valida).toBe(false);
    expect(resultado.id_roto).toBe(victima.id);
  });
});

describe('tablas de solo inserción (CA-S.4)', () => {
  it('la bitácora rechaza UPDATE, DELETE y TRUNCATE', async () => {
    const fila = await baseDatos.prisma.bitacora.create({
      data: { accion: 'prueba.solo_lectura' },
    });
    await expect(
      baseDatos.prisma.$executeRaw`UPDATE bitacora SET accion = 'x' WHERE id = ${fila.id}`,
    ).rejects.toThrow(/solo inserción/);
    await expect(
      baseDatos.prisma.$executeRaw`DELETE FROM bitacora WHERE id = ${fila.id}`,
    ).rejects.toThrow(/solo inserción/);
    await expect(baseDatos.prisma.$executeRawUnsafe('TRUNCATE bitacora')).rejects.toThrow(
      /solo inserción/,
    );
  });

  it('el historial del plan, los eventos del hallazgo y los accesos a evidencias rechazan UPDATE y DELETE', async () => {
    const plan = await baseDatos.prisma.planAuditoria.create({ data: { anio: 2030 } });
    const cambio = await baseDatos.prisma.cambioPlan.create({
      data: {
        planId: plan.id,
        nombreActor: 'Jefatura',
        rolActor: 'jefatura_auditoria',
        accion: 'aprobado',
        objeto: 'plan',
      },
    });
    const hallazgo = await crearHallazgo(baseDatos.prisma);
    const evento = await baseDatos.prisma.eventoHallazgo.create({
      data: { hallazgoId: hallazgo.id, nombreActor: 'Auditor', tipo: 'creado' },
    });
    const usuario = await crearUsuario(baseDatos.prisma);
    const acceso = await baseDatos.prisma.accesoEvidencia.create({
      data: { evidenciaId: hallazgo.id, usuarioId: usuario.id },
    });

    for (const [tabla, id] of [
      ['historial_cambios_plan', cambio.id],
      ['eventos_hallazgo', evento.id],
      ['accesos_evidencia', acceso.id],
    ] as const) {
      await expect(
        baseDatos.prisma.$executeRawUnsafe(
          `UPDATE ${tabla} SET id = id WHERE id::text = $1`,
          String(id),
        ),
      ).rejects.toThrow(/solo inserción/);
      await expect(
        baseDatos.prisma.$executeRawUnsafe(`DELETE FROM ${tabla} WHERE id::text = $1`, String(id)),
      ).rejects.toThrow(/solo inserción/);
    }
  });
});

describe('restricciones de datos', () => {
  it('SoD-1: no permite dos usuarios activos con el mismo nombre completo', async () => {
    await crearUsuario(baseDatos.prisma, { nombreCompleto: 'Carolina Ríos' });
    await expect(
      crearUsuario(baseDatos.prisma, { nombreCompleto: 'carolina ríos' }),
    ).rejects.toThrow();
    const inactivo = await crearUsuario(baseDatos.prisma, { nombreCompleto: 'Otra Persona' });
    await baseDatos.prisma.usuario.update({ where: { id: inactivo.id }, data: { activo: false } });
    await expect(
      crearUsuario(baseDatos.prisma, { nombreCompleto: 'Otra Persona' }),
    ).resolves.toBeDefined();
  });

  it('el nombre de usuario es único sin distinguir mayúsculas', async () => {
    await baseDatos.prisma.usuario.create({
      data: { nombreUsuario: 'amolina', nombreCompleto: 'A Molina' },
    });
    await expect(
      baseDatos.prisma.usuario.create({
        data: { nombreUsuario: 'AMolina', nombreCompleto: 'Otra M' },
      }),
    ).rejects.toThrow();
  });

  it('un cargo solo puede tener un titular vigente', async () => {
    const cargo = await crearCargo(baseDatos.prisma);
    const base = { cargoId: cargo.id, nombreTitular: 'Titular', correoTitular: 't@ejemplo.test' };
    await baseDatos.prisma.titularCargo.create({
      data: { ...base, desde: new Date('2026-01-01') },
    });
    await expect(
      baseDatos.prisma.titularCargo.create({ data: { ...base, desde: new Date('2026-06-01') } }),
    ).rejects.toThrow();
  });

  it('rechaza estados fuera de la enumeración y avances fuera de 0 a 100', async () => {
    const hallazgo = await crearHallazgo(baseDatos.prisma);
    await expect(
      baseDatos.prisma.hallazgo.update({
        where: { id: hallazgo.id },
        data: { estado: 'inventado' },
      }),
    ).rejects.toThrow();
    await expect(
      baseDatos.prisma.hallazgo.update({
        where: { id: hallazgo.id },
        data: { porcentajeAvance: 120 },
      }),
    ).rejects.toThrow();
  });

  it('el origen del hallazgo debe coincidir con el del informe', async () => {
    const informe = await crearInforme(baseDatos.prisma, { origen: 'INT' });
    await expect(
      crearHallazgo(baseDatos.prisma, { informeId: informe.id, origen: 'INF' }),
    ).rejects.toThrow(/origen/);
    await expect(
      crearHallazgo(baseDatos.prisma, { informeId: informe.id, origen: 'INT' }),
    ).resolves.toBeDefined();
  });

  it('solo hay un plan de acción vigente y una reprogramación pendiente por hallazgo', async () => {
    const hallazgo = await crearHallazgo(baseDatos.prisma);
    const usuario = await crearUsuario(baseDatos.prisma);
    const plan = { hallazgoId: hallazgo.id, postura: 'acepta', enviadoPor: usuario.id };
    const primero = await baseDatos.prisma.planAccion.create({ data: plan });
    await expect(baseDatos.prisma.planAccion.create({ data: plan })).rejects.toThrow();
    await baseDatos.prisma.planAccion.update({
      where: { id: primero.id },
      data: { estado: 'devuelto' },
    });
    await expect(baseDatos.prisma.planAccion.create({ data: plan })).resolves.toBeDefined();

    const reprogramacion = {
      hallazgoId: hallazgo.id,
      fechaOrigen: new Date('2027-01-01'),
      fechaNueva: new Date('2027-03-01'),
      motivo: 'Falta de recursos',
      nivel: 'auditor',
      solicitadoPor: usuario.id,
    };
    await baseDatos.prisma.reprogramacion.create({ data: reprogramacion });
    await expect(
      baseDatos.prisma.reprogramacion.create({ data: reprogramacion }),
    ).rejects.toThrow();
  });

  it('los roles personalizados exigen un rol base válido', async () => {
    await expect(
      baseDatos.prisma.rol.create({ data: { clave: 'personalizado_comite', nombre: 'Comité' } }),
    ).rejects.toThrow();
    await expect(
      baseDatos.prisma.rol.create({
        data: { clave: 'personalizado_comite', nombre: 'Comité', claveRolBase: 'organo_aprobador' },
      }),
    ).resolves.toBeDefined();
    await expect(
      baseDatos.prisma.rol.create({
        data: { clave: 'auditor', nombre: 'Auditor', claveRolBase: 'organo_aprobador' },
      }),
    ).rejects.toThrow();
  });

  it('las actividades solo admiten meses de 1 a 12', async () => {
    const plan = await baseDatos.prisma.planAuditoria.create({ data: { anio: 2031 } });
    const datos = { planId: plan.id, codigo: 'U1', nombre: 'Crédito', tipo: 'basada_en_riesgo' };
    await expect(
      baseDatos.prisma.actividadPlan.create({ data: { ...datos, meses: [3, 4, 13] } }),
    ).rejects.toThrow();
    await expect(
      baseDatos.prisma.actividadPlan.create({ data: { ...datos, meses: [3, 4, 5] } }),
    ).resolves.toBeDefined();
  });

  it('una solicitud de la dirección exige quién la pidió; en los demás tipos no se admite (ADR-028)', async () => {
    const plan = await baseDatos.prisma.planAuditoria.create({ data: { anio: 2041 } });
    const base = { planId: plan.id, nombre: 'Revisión pedida por Gerencia', meses: [6] };
    await expect(
      baseDatos.prisma.actividadPlan.create({
        data: { ...base, codigo: 'S1', tipo: 'solicitud_direccion' },
      }),
    ).rejects.toThrow();
    await expect(
      baseDatos.prisma.actividadPlan.create({
        data: {
          ...base,
          codigo: 'S2',
          tipo: 'solicitud_direccion',
          solicitadaPor: 'Gerencia General',
          fechaSolicitud: new Date('2041-01-15'),
        },
      }),
    ).resolves.toBeDefined();
    await expect(
      baseDatos.prisma.actividadPlan.create({
        data: { ...base, codigo: 'S3', tipo: 'normativa', solicitadaPor: 'Gerencia General' },
      }),
    ).rejects.toThrow();
  });

  it('los niveles de cobertura obligatoria valen de 1 a n² y por defecto 2 (ADR-028)', async () => {
    const configuracion = await baseDatos.prisma.configuracionAuditoria.findUnique({
      where: { id: 1 },
    });
    expect(configuracion?.nivelesCoberturaObligatoria ?? 2).toBe(2);
    await expect(
      baseDatos.prisma.configuracionAuditoria.update({
        where: { id: 1 },
        data: { nivelesCoberturaObligatoria: 0 },
      }),
    ).rejects.toThrow();
  });
});

describe('borrados prohibidos (04 §4)', () => {
  it('un cargo con hallazgos no se elimina, ni lógicamente', async () => {
    const cargo = await crearCargo(baseDatos.prisma);
    await crearHallazgo(baseDatos.prisma, { cargoId: cargo.id });
    await expect(
      baseDatos.prisma.cargo.update({ where: { id: cargo.id }, data: { eliminadoEn: new Date() } }),
    ).rejects.toThrow(/tiene hallazgos/);
    await expect(baseDatos.prisma.cargo.delete({ where: { id: cargo.id } })).rejects.toThrow();
  });

  it('un informe emitido no se elimina, pero uno en borrador sí', async () => {
    const emitido = await crearInforme(baseDatos.prisma, { estado: 'emitido' });
    await expect(
      baseDatos.prisma.informeAuditoria.update({
        where: { id: emitido.id },
        data: { eliminadoEn: new Date() },
      }),
    ).rejects.toThrow(/no se puede eliminar/);
    const borrador = await crearInforme(baseDatos.prisma);
    await expect(
      baseDatos.prisma.informeAuditoria.update({
        where: { id: borrador.id },
        data: { eliminadoEn: new Date() },
      }),
    ).resolves.toBeDefined();
  });

  it('un papel de trabajo con visto bueno no se quita', async () => {
    const informe = await crearInforme(baseDatos.prisma);
    const usuario = await crearUsuario(baseDatos.prisma);
    const papel = await baseDatos.prisma.papelTrabajo.create({
      data: {
        informeId: informe.id,
        nombre: 'Papel',
        tipo: 'sharepoint',
        url: 'https://coac.sharepoint.com/x',
        subidoPor: usuario.id,
        revisadoPor: usuario.id,
        revisadoEn: new Date(),
      },
    });
    await expect(
      baseDatos.prisma.papelTrabajo.update({
        where: { id: papel.id },
        data: { eliminadoEn: new Date() },
      }),
    ).rejects.toThrow(/papel de trabajo revisado/);
  });

  it('una evidencia de un entregable aprobado no se quita; la de uno en preparación sí', async () => {
    const usuario = await crearUsuario(baseDatos.prisma);
    const hallazgoAprobado = await crearHallazgo(baseDatos.prisma);
    const aprobado = await crearEntregable(baseDatos.prisma, hallazgoAprobado.id, 'aprobado');
    const bloqueada = await baseDatos.prisma.evidencia.create({
      data: {
        entregableId: aprobado.id,
        tipo: 'sharepoint',
        url: 'https://coac.sharepoint.com/e',
        nombreMostrado: 'politica.pdf',
        nombreBase: 'politica.pdf',
        subidoPor: usuario.id,
      },
    });
    await expect(
      baseDatos.prisma.evidencia.update({
        where: { id: bloqueada.id },
        data: { eliminadoEn: new Date() },
      }),
    ).rejects.toThrow(/entregable aprobado/);

    const hallazgoAbierto = await crearHallazgo(baseDatos.prisma);
    const abierto = await crearEntregable(baseDatos.prisma, hallazgoAbierto.id);
    const quitable = await baseDatos.prisma.evidencia.create({
      data: {
        entregableId: abierto.id,
        tipo: 'sharepoint',
        url: 'https://coac.sharepoint.com/e2',
        nombreMostrado: 'acta.pdf',
        nombreBase: 'acta.pdf',
        subidoPor: usuario.id,
      },
    });
    await expect(
      baseDatos.prisma.evidencia.update({
        where: { id: quitable.id },
        data: { eliminadoEn: new Date() },
      }),
    ).resolves.toBeDefined();
  });

  it('un plan aprobado no se elimina', async () => {
    const plan = await baseDatos.prisma.planAuditoria.create({
      data: { anio: 2032, estado: 'aprobado' },
    });
    await expect(
      baseDatos.prisma.planAuditoria.update({
        where: { id: plan.id },
        data: { eliminadoEn: new Date() },
      }),
    ).rejects.toThrow(/solo se puede eliminar en borrador/);
  });
});
