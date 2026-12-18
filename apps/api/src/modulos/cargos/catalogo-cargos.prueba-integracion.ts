import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaAreaSugerida, RespuestaCargo, RespuestaUsuario } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { areaDePrueba } from '../../soporte-pruebas/fabricas.js';

/** Catálogo de áreas sugeridas y vinculación de cargos con cuentas de usuario (ADR-069). */

const CARGOS = '/api/v1/administracion/cargos';
const USUARIOS = '/api/v1/administracion/usuarios';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
let admin: Conexion;
let jefatura: Conexion;

async function usuarios(): Promise<RespuestaUsuario[]> {
  return (await entorno.peticion('GET', USUARIOS, admin)).cuerpo.datos as RespuestaUsuario[];
}

async function cargos(): Promise<RespuestaCargo[]> {
  return (await entorno.peticion('GET', CARGOS, admin)).cuerpo.datos as RespuestaCargo[];
}

async function idDe(nombreUsuario: string): Promise<string> {
  const usuario = (await usuarios()).find((u) => u.nombreUsuario === nombreUsuario);
  if (!usuario) throw new Error(`No existe ${nombreUsuario}`);
  return usuario.id;
}

/** Un Auditado representa un área (A-04, ADR-075): si no se indica, se crea un cargo para la cuenta. */
async function crearAuditado(nombreUsuario: string, extra: object = {}) {
  // Si la prueba indica su área (`cargoId` o `areaSugeridaId`), no se crea otra.
  const tieneArea = 'cargoId' in extra || 'areaSugeridaId' in extra;
  const cargoId = tieneArea
    ? undefined
    : (
        (
          await entorno.peticion('POST', '/api/v1/administracion/cargos', admin, {
            area: `Área ${nombreUsuario}`,
          })
        ).cuerpo.datos as { id: string }
      ).id;
  return entorno.peticion('POST', USUARIOS, admin, {
    nombreUsuario,
    cargo: 'Auditor de pruebas',
    telefono: '022345678',
    areaPertenenciaId: AREA_PRUEBA,
    oficina: 'Matriz',
    nombreCompleto: `Persona ${nombreUsuario}`,
    correo: `${nombreUsuario}@ejemplo.test`,
    rol: 'usuario',
    ...(cargoId ? { cargoId } : {}),
    ...extra,
  });
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
  admin = await entorno.ingresar('admin');
  jefatura = await entorno.ingresar('pvega');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('catálogo de áreas sugeridas', () => {
  it('solo lo consulta el Administrador', async () => {
    expect((await entorno.peticion('GET', `${CARGOS}/areas-sugeridas`, jefatura)).estado).toBe(403);
    expect((await entorno.peticion('GET', `${CARGOS}/areas-sugeridas`, admin)).estado).toBe(200);
  });

  it('trae las áreas habituales ordenadas y marca las que ya tienen cargo', async () => {
    const respuesta = await entorno.peticion('GET', `${CARGOS}/areas-sugeridas`, admin);
    const areas = respuesta.cuerpo.datos as RespuestaAreaSugerida[];
    expect(areas.length).toBeGreaterThanOrEqual(20);
    expect(areas[0]?.nombre).toBe('Gerencia General');
    const por = (nombre: string) => areas.find((a) => a.nombre === nombre);
    // La demostración tiene el cargo «Contador General»: cubre la sugerencia «Contabilidad».
    expect(por('Contabilidad')?.existe).toBe(true);
    // «Jefatura de TI» (puesto «Jefe de Tecnología») y «Jefatura de Cobranzas» (puesto «Jefa de Cobranzas») ya cubren
    // «Tecnología de la Información» y «Cobranzas»: no se ofrece una segunda área para lo mismo.
    expect(por('Tecnología de la Información')?.existe).toBe(true);
    expect(por('Cobranzas')?.existe).toBe(true);
    expect(por('Tesorería')?.existe).toBe(false);
    expect(por('Tesorería')?.descripcion).not.toBe('');
  });

  it('al crear el cargo, la sugerencia deja de ofrecerse (aunque cambien mayúsculas o tildes)', async () => {
    const creado = await entorno.peticion('POST', CARGOS, admin, { area: 'TESORERIA' });
    expect(creado.estado).toBe(201);
    const areas = (await entorno.peticion('GET', `${CARGOS}/areas-sugeridas`, admin)).cuerpo
      .datos as RespuestaAreaSugerida[];
    expect(areas.find((a) => a.nombre === 'Tesorería')?.existe).toBe(true);
  });
});

describe('titular elegido de la lista de cuentas', () => {
  it('usa el nombre y el correo de la cuenta, no los que mande el cliente', async () => {
    expect((await crearAuditado('mtorres')).estado).toBe(201);
    const usuarioId = await idDe('mtorres');
    const creado = await entorno.peticion('POST', CARGOS, admin, {
      area: 'Marketing',
      titular: {
        nombre: 'Otro Nombre',
        correo: 'otro.correo@ejemplo.test',
        usuarioId,
        desde: '2027-03-10',
      },
    });
    expect(creado.estado).toBe(201);
    const cargo = (await cargos()).find((c) => c.area === 'Marketing');
    expect(cargo?.titular?.nombre).toBe('Persona mtorres');
    expect(cargo?.titular?.correo).toBe('mtorres@ejemplo.test');
    // El área aparece en la lista de usuarios.
    // La cuenta trae también su propia área (A-04); la de Marketing se suma.
    expect((await usuarios()).find((u) => u.id === usuarioId)?.areas).toContain('Marketing');
  });

  it('cualquier persona activa con correo puede responder por un área, de cualquier rol, y su rol no cambia (ADR-099)', async () => {
    const auditorId = await idDe('amolina');
    const respuesta = await entorno.peticion('POST', CARGOS, admin, {
      area: 'Planificación',
      titular: { nombre: 'x', correo: 'x@ejemplo.test', usuarioId: auditorId, desde: '2027-03-10' },
    });
    expect(respuesta.estado).toBe(201);
    const persona = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { id: auditorId },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(persona.rolUsuario?.rol.clave).toBe('auditor');
  });
  it('rechaza una cuenta desactivada como titular o suplente', async () => {
    expect((await crearAuditado('inactivo1')).estado).toBe(201);
    const usuarioId = await idDe('inactivo1');
    // Un Auditado con área no se da de baja (ADR-097): la cuenta se desactiva directamente en la base de la prueba.
    await entorno.baseDatos.prisma.usuario.update({
      where: { id: usuarioId },
      data: { activo: false },
    });
    const cargoId = (await cargos())[0]?.id ?? '';
    const suplente = await entorno.peticion('POST', `${CARGOS}/${cargoId}/suplencias`, admin, {
      nombre: 'x',
      correo: 'x@ejemplo.test',
      usuarioId,
      desde: '2027-03-11',
      hasta: '2027-03-20',
    });
    expect(suplente.estado).toBe(422);
    expect(suplente.cuerpo.error.codigo).toBe('PERSONA_SIN_CUENTA_ACTIVA');
  });

  it('no admite a una persona escrita a mano: las áreas solo relacionan con una cuenta (ADR-071)', async () => {
    const aMano = {
      nombre: 'Persona Externa',
      correo: 'externa@ejemplo.test',
      desde: '2027-03-10',
    };
    const creado = await entorno.peticion('POST', CARGOS, admin, {
      area: 'Secretaría General',
      titular: aMano,
    });
    expect(creado.estado).toBe(400);
    const cargoId = (await cargos())[0]?.id ?? '';
    expect(
      (await entorno.peticion('POST', `${CARGOS}/${cargoId}/cambio-titular`, admin, aMano)).estado,
    ).toBe(400);
    expect(
      (
        await entorno.peticion('POST', `${CARGOS}/${cargoId}/suplencias`, admin, {
          ...aMano,
          hasta: '2027-03-20',
        })
      ).estado,
    ).toBe(400);
  });
});

describe('jefe del área elegido de las cuentas (ADR-071)', () => {
  it('toma el nombre y el correo de la cuenta, de cualquier rol, y se puede cambiar o quitar', async () => {
    const jefa = await entorno.peticion('GET', USUARIOS, admin);
    const gerencia = (jefa.cuerpo.datos as RespuestaUsuario[]).find(
      (u) => u.nombreUsuario === 'gerencia',
    );
    expect(gerencia?.rol.claveBase).toBe('gerencia');
    const creado = await entorno.peticion('POST', CARGOS, admin, {
      area: 'Jefe de prueba',
      jefeUsuarioId: gerencia?.id,
    });
    expect(creado.estado).toBe(201);
    const id = (creado.cuerpo.datos as { id: string }).id;
    let cargo = (await cargos()).find((c) => c.id === id);
    expect(cargo?.nombreJefe).toBe(gerencia?.nombreCompleto);
    expect(cargo?.correoJefe).toBe(gerencia?.correo);

    const quitado = await entorno.peticion('PATCH', `${CARGOS}/${id}`, admin, {
      jefeUsuarioId: null,
      version: cargo?.version,
    });
    expect(quitado.estado).toBe(204);
    cargo = (await cargos()).find((c) => c.id === id);
    expect(cargo?.nombreJefe).toBeNull();
    expect(cargo?.correoJefe).toBeNull();
  });

  it('rechaza una cuenta desactivada o que no existe', async () => {
    expect((await crearAuditado('jefebaja')).estado).toBe(201);
    const id = await idDe('jefebaja');
    await entorno.baseDatos.prisma.usuario.update({ where: { id }, data: { activo: false } });
    for (const jefeUsuarioId of [id, '00000000-0000-4000-8000-000000000000']) {
      const respuesta = await entorno.peticion('POST', CARGOS, admin, {
        area: `Jefe inválido ${jefeUsuarioId.slice(0, 4)}`,
        jefeUsuarioId,
      });
      expect(respuesta.estado).toBe(422);
      expect(respuesta.cuerpo.error.codigo).toBe('JEFE_NO_VALIDO');
    }
  });
});

describe('los datos de una persona se escriben una vez y se mantienen al día en las áreas (ADR-071)', () => {
  it('al cambiar el nombre y el correo de la persona se actualizan su área, su suplencia y los cargos que jefatura', async () => {
    expect((await crearAuditado('cambiante')).estado).toBe(201);
    expect((await crearAuditado('suplente1')).estado).toBe(201);
    const persona = await idDe('cambiante');
    const suplente = await idDe('suplente1');
    const area = (
      await entorno.peticion('POST', CARGOS, admin, {
        area: 'Área que se mantiene',
        jefeUsuarioId: persona,
        titular: { usuarioId: persona, desde: '2027-03-01' },
      })
    ).cuerpo.datos as { id: string };
    await entorno.peticion('POST', `${CARGOS}/${area.id}/suplencias`, admin, {
      usuarioId: suplente,
      desde: '2027-03-10',
      hasta: '2027-03-31',
    });

    const antes = (await usuarios()).find((u) => u.id === persona);
    const cambio = await entorno.peticion('PATCH', `${USUARIOS}/${persona}`, admin, {
      version: antes?.version,
      nombreCompleto: 'Persona Cambiada',
      correo: 'cambiada@ejemplo.test',
    });
    expect(cambio.estado).toBe(204);
    const cargo = (await cargos()).find((c) => c.id === area.id);
    expect(cargo?.titular).toMatchObject({
      nombre: 'Persona Cambiada',
      correo: 'cambiada@ejemplo.test',
    });
    expect(cargo?.nombreJefe).toBe('Persona Cambiada');
    expect(cargo?.correoJefe).toBe('cambiada@ejemplo.test');

    // La suplente también se mantiene al día.
    const suplenteAntes = (await usuarios()).find((u) => u.id === suplente);
    await entorno.peticion('PATCH', `${USUARIOS}/${suplente}`, admin, {
      version: suplenteAntes?.version,
      nombreCompleto: 'Suplente Cambiada',
    });
    const conSuplente = (await cargos()).find((c) => c.id === area.id);
    expect(conSuplente?.suplencias[0]?.nombre).toBe('Suplente Cambiada');
  });
});

describe('área al crear una persona', () => {
  it('queda como titular de un área que todavía no tiene titular', async () => {
    const cargo = await entorno.peticion('POST', CARGOS, admin, { area: 'Inversiones' });
    const cargoId = (cargo.cuerpo.datos as { id: string }).id;
    expect((await crearAuditado('inversionista', { cargoId })).estado).toBe(201);
    const creada = (await cargos()).find((c) => c.id === cargoId);
    expect(creada?.titular?.nombre).toBe('Persona inversionista');
    expect(creada?.titular?.correo).toBe('inversionista@ejemplo.test');
    expect((await usuarios()).find((u) => u.nombreUsuario === 'inversionista')?.areas).toEqual([
      'Inversiones',
    ]);
    // Queda en la bitácora.
    const bitacora = await entorno.baseDatos.prisma.bitacora.findFirst({
      where: { accion: 'cargo.titular_asignado', entidadId: cargoId },
    });
    expect(bitacora).not.toBeNull();
  });

  it('no reemplaza al titular de un área que ya lo tiene: eso se hace con «Cambiar titular»', async () => {
    const cargoId = (await cargos()).find((c) => c.area === 'Marketing')?.id ?? '';
    const respuesta = await crearAuditado('segundo', { cargoId });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('CARGO_CON_TITULAR');
    // Nada quedó a medias: la cuenta tampoco se creó.
    expect((await usuarios()).some((u) => u.nombreUsuario === 'segundo')).toBe(false);
  });

  it('un área puede tener como responsable a una persona de otro rol: el rol de Auditor no cambia (ADR-099)', async () => {
    const cargo = await entorno.peticion('POST', CARGOS, admin, { area: 'Proyectos' });
    const cargoId = (cargo.cuerpo.datos as { id: string }).id;
    const respuesta = await entorno.peticion('POST', USUARIOS, admin, {
      nombreUsuario: 'otroauditor',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Otro Auditor',
      correo: 'otroauditor@ejemplo.test',
      rol: 'auditor',
      cargoId,
    });
    expect(respuesta.estado).toBe(201);
    const persona = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'otroauditor' },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(persona.rolUsuario?.rol.clave).toBe('auditor');
  });

  it('no se puede crear con el rol Auditado a mano: lo da el área (ADR-099)', async () => {
    const respuesta = await entorno.peticion('POST', USUARIOS, admin, {
      nombreUsuario: 'manualauditado',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Auditado Manual',
      correo: 'manual@ejemplo.test',
      rol: 'auditado',
    });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('ROL_AUDITADO_DERIVADO');
  });
  it('un área que no existe responde 404 y no crea la cuenta', async () => {
    const respuesta = await crearAuditado('fantasma', {
      cargoId: '00000000-0000-4000-8000-000000000000',
    });
    expect(respuesta.estado).toBe(404);
    expect((await usuarios()).some((u) => u.nombreUsuario === 'fantasma')).toBe(false);
  });
});

describe('cargar el área desde el catálogo al crear o editar a una persona (ADR-072)', () => {
  async function sugerida(nombre: string): Promise<RespuestaAreaSugerida> {
    const areas = (await entorno.peticion('GET', `${CARGOS}/areas-sugeridas`, admin)).cuerpo
      .datos as RespuestaAreaSugerida[];
    const encontrada = areas.find((a) => a.nombre === nombre);
    if (!encontrada) throw new Error(`No hay sugerencia ${nombre}`);
    return encontrada;
  }

  it('crea el cargo y deja a la persona como titular, todo en la misma operación', async () => {
    const area = await sugerida('Archivo y Gestión Documental');
    expect(area.existe).toBe(false);
    const respuesta = await crearAuditado('conarchivo', { areaSugeridaId: area.id });
    expect(respuesta.estado).toBe(201);
    const cargo = (await cargos()).find((c) => c.area === area.nombre);
    expect(cargo?.denominacion).toBe(area.denominacion);
    expect(cargo?.titular?.nombre).toBe('Persona conarchivo');
    expect((await usuarios()).find((u) => u.nombreUsuario === 'conarchivo')?.areas).toEqual([
      area.nombre,
    ]);
    // La sugerencia deja de ofrecerse y queda constancia de cómo nació el cargo.
    expect((await sugerida(area.nombre)).existe).toBe(true);
    const creado = await entorno.baseDatos.prisma.bitacora.findFirst({
      where: { accion: 'cargo.creado', entidadId: cargo?.id ?? '' },
    });
    expect(creado).not.toBeNull();
  });

  it('si el área ya tiene titular no la reemplaza y no crea la cuenta ni un cargo repetido', async () => {
    const area = await sugerida('Archivo y Gestión Documental');
    const respuesta = await crearAuditado('otroarchivo', { areaSugeridaId: area.id });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('CARGO_CON_TITULAR');
    expect((await usuarios()).some((u) => u.nombreUsuario === 'otroarchivo')).toBe(false);
    expect((await cargos()).filter((c) => c.area === area.nombre)).toHaveLength(1);
  });

  it('si la cuenta no se puede crear, no queda el cargo creado a medias', async () => {
    const area = await sugerida('Asesoría Jurídica');
    const respuesta = await entorno.peticion('POST', USUARIOS, admin, {
      nombreUsuario: 'amolina',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Auditor Jurídico',
      correo: 'juridicoauditor@ejemplo.test',
      rol: 'auditor',
      areaSugeridaId: area.id,
    });
    expect(respuesta.estado).toBe(409);
    expect((await cargos()).some((c) => c.area === area.nombre)).toBe(false);
  });
  it('un área sugerida que no existe responde 404 y no crea la cuenta', async () => {
    const respuesta = await crearAuditado('sinsugerida', {
      areaSugeridaId: '00000000-0000-4000-8000-000000000000',
    });
    expect(respuesta.estado).toBe(404);
    expect((await usuarios()).some((u) => u.nombreUsuario === 'sinsugerida')).toBe(false);
  });

  it('también al editar: suma un área del catálogo a una persona que ya existe', async () => {
    expect((await crearAuditado('editarcatalogo')).estado).toBe(201);
    const area = await sugerida('Seguridad y Salud Ocupacional');
    const persona = (await usuarios()).find((u) => u.nombreUsuario === 'editarcatalogo');
    const respuesta = await entorno.peticion('PATCH', `${USUARIOS}/${persona?.id ?? ''}`, admin, {
      version: persona?.version,
      areaSugeridaId: area.id,
    });
    expect(respuesta.estado).toBe(204);
    const cargo = (await cargos()).find((c) => c.area === area.nombre);
    expect(cargo?.titular?.nombre).toBe('Persona editarcatalogo');
  });
});

describe('un solo titular por área (ADR-072)', () => {
  it('no admite dos áreas con el mismo nombre aunque cambien mayúsculas, tildes o espacios', async () => {
    const primera = await entorno.peticion('POST', CARGOS, admin, { area: 'Fideicomisos' });
    expect(primera.estado).toBe(201);
    for (const variante of ['FIDEICOMISOS', 'fideicomisos ', ' Fideicomisos']) {
      const repetida = await entorno.peticion('POST', CARGOS, admin, { area: variante });
      expect(repetida.estado).toBe(409);
      expect(repetida.cuerpo.error.codigo).toBe('DUPLICADO');
    }
  });

  it('al renombrar un área tampoco se admite un nombre que coincida con otra sin importar mayúsculas o tildes', async () => {
    const nombre = `Contabilidad renombre ${Date.now()}`;
    await entorno.peticion('POST', CARGOS, admin, { area: nombre });
    const otra = await entorno.peticion('POST', CARGOS, admin, {
      area: `Tesorería renombre ${Date.now()}`,
    });
    expect(otra.estado).toBe(201);
    const id = (otra.cuerpo.datos as { id: string }).id;
    const version = (await cargos()).find((c) => c.id === id)?.version;
    const repetida = await entorno.peticion('PATCH', `${CARGOS}/${id}`, admin, {
      area: nombre.toUpperCase(),
      version,
    });
    expect(repetida.estado).toBe(409);
    expect(repetida.cuerpo.error.codigo).toBe('DUPLICADO');
    const cambio = await entorno.peticion('PATCH', `${CARGOS}/${id}`, admin, {
      area: `Otra área renombre ${Date.now()}`,
      version,
    });
    expect(cambio.estado).toBe(204);
  });

  it('una persona nueva no puede quedar titular de «Tecnología de la Información» si «Jefatura de TI» ya tiene titular', async () => {
    const areas = (await entorno.peticion('GET', `${CARGOS}/areas-sugeridas`, admin)).cuerpo
      .datos as RespuestaAreaSugerida[];
    const tecnologia = areas.find((a) => a.nombre === 'Tecnología de la Información');
    const antes = (await cargos()).length;
    const respuesta = await crearAuditado('segundoti', { areaSugeridaId: tecnologia?.id });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('CARGO_CON_TITULAR');
    // No se creó una segunda área de tecnología ni la cuenta.
    expect((await cargos()).length).toBe(antes);
    expect((await usuarios()).some((u) => u.nombreUsuario === 'segundoti')).toBe(false);
  });

  it('la base de datos tampoco deja dos titulares vigentes en la misma área', async () => {
    expect((await crearAuditado('titular1')).estado).toBe(201);
    expect((await crearAuditado('titular2')).estado).toBe(201);
    const [uno, dos] = [await idDe('titular1'), await idDe('titular2')];
    const area = (
      await entorno.peticion('POST', CARGOS, admin, {
        area: 'Área de un solo titular',
        titular: { usuarioId: uno, desde: '2027-03-01' },
      })
    ).cuerpo.datos as { id: string };
    await expect(
      entorno.baseDatos.prisma.titularCargo.create({
        data: {
          cargoId: area.id,
          nombreTitular: 'Otro',
          correoTitular: 'otro@ejemplo.test',
          usuarioId: dos,
          desde: new Date('2027-03-10T00:00:00Z'),
        },
      }),
    ).rejects.toThrow();
  });
});
