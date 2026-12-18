import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrevisualizacionTraspaso, RespuestaCargo } from '@sigaud/shared';
import { crearCargo, crearHallazgo, areaDePrueba } from '../../soporte-pruebas/fabricas.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/administracion/cargos';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
let admin: Conexion;
let jefatura: Conexion;
let auditor: Conexion;

/** Las personas se escriben una sola vez, en Usuarios: los cargos solo las eligen por su cuenta (ADR-071). */
interface Cuenta {
  id: string;
  nombre: string;
  correo: string;
}
let luis: Cuenta;
let marta: Cuenta;
let ana: Cuenta;

async function crearCuenta(nombreUsuario: string, nombre: string): Promise<Cuenta> {
  const correo = `${nombreUsuario}@ejemplo.test`;
  // Un Auditado representa un área (A-04, ADR-075): se crea el cargo y se asigna a la cuenta.
  const area = await entorno.peticion('POST', RUTA, admin, { area: `Área ${nombreUsuario}` });
  const respuesta = await entorno.peticion('POST', '/api/v1/administracion/usuarios', admin, {
    nombreUsuario,
    cargo: 'Auditor de pruebas',
    telefono: '022345678',
    areaPertenenciaId: AREA_PRUEBA,
    oficina: 'Matriz',
    nombreCompleto: nombre,
    correo,
    rol: 'usuario',
    cargoId: (area.cuerpo.datos as { id: string }).id,
  });
  expect(respuesta.estado).toBe(201);
  return { id: (respuesta.cuerpo.datos as { id: string }).id, nombre, correo };
}

const titularNuevo = () => ({ usuarioId: marta.id, desde: '2027-03-10' });

/** Crea un cargo con titular desde la API y devuelve su id. */
async function nuevoCargo(area: string, extra: object = {}): Promise<string> {
  const respuesta = await entorno.peticion('POST', RUTA, admin, {
    area,
    denominacion: 'Jefatura',
    titular: { usuarioId: luis.id, desde: '2026-01-01' },
    ...extra,
  });
  expect(respuesta.estado).toBe(201);
  return (respuesta.cuerpo.datos as { id: string }).id;
}

async function leer(id: string): Promise<RespuestaCargo> {
  const respuesta = await entorno.peticion('GET', RUTA, admin);
  const cargo = (respuesta.cuerpo.datos as RespuestaCargo[]).find((c) => c.id === id);
  if (!cargo) throw new Error('El cargo no aparece en el listado');
  return cargo;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
  admin = await entorno.ingresar('admin');
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  luis = await crearCuenta('landrade', 'Luis Andrade');
  marta = await crearCuenta('mparedes', 'Marta Paredes');
  ana = await crearCuenta('azambrano', 'Ana Zambrano');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('cargos: permisos', () => {
  it('solo el Administrador administra áreas y responsables; la Jefatura no entra (ADR-096, ADR-101)', async () => {
    expect((await entorno.peticion('GET', RUTA, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', RUTA, auditor)).estado).toBe(403);
    for (const conexion of [jefatura, auditor]) {
      expect((await entorno.peticion('POST', RUTA, conexion, { area: 'X' })).estado).toBe(403);
    }
    expect((await entorno.peticion('GET', RUTA, jefatura)).estado).toBe(403);
    expect((await entorno.peticion('GET', RUTA, admin)).estado).toBe(200);
  });
});

describe('cargos: alta, edición y baja (RF-60, RF-63)', () => {
  it('crea un cargo con su responsable, que solo recibe aviso y no tiene que aceptar nada', async () => {
    const id = await nuevoCargo('Tesorería');
    const cargo = await leer(id);
    expect(cargo.titular?.nombre).toBe('Luis Andrade');
    expect(cargo.hallazgosAbiertos).toBe(0);
    expect(cargo).not.toHaveProperty('titular.confirmado');
  });

  it('rechaza dos cargos con la misma área', async () => {
    await nuevoCargo('Cartera');
    const repetido = await entorno.peticion('POST', RUTA, admin, { area: 'Cartera' });
    expect(repetido.estado).toBe(409);
  });

  it('edita con control de versión', async () => {
    const id = await nuevoCargo('Contabilidad');
    const { version } = await leer(id);
    const bien = await entorno.peticion('PATCH', `${RUTA}/${id}`, admin, {
      denominacion: 'Contador General',
      version,
    });
    expect(bien.estado).toBe(204);
    const viejo = await entorno.peticion('PATCH', `${RUTA}/${id}`, admin, {
      denominacion: 'Otro puesto',
      version,
    });
    expect(viejo.estado).toBe(409);
    expect((await leer(id)).denominacion).toBe('Contador General');
  });

  it('elimina un área local sin hallazgos, aunque tenga responsable, y conserva el historial', async () => {
    const creada = await entorno.peticion('POST', RUTA, admin, { area: 'Archivo' });
    const vacio = (creada.cuerpo.datos as { id: string }).id;
    const sinMotivo = await entorno.peticion('DELETE', `${RUTA}/${vacio}`, admin, {});
    expect(sinMotivo.estado).toBe(400);
    const baja = await entorno.peticion('DELETE', `${RUTA}/${vacio}`, admin, {
      motivo: 'Área fusionada',
    });
    expect(baja.estado).toBe(204);
    const listado = (await entorno.peticion('GET', RUTA, admin)).cuerpo.datos as RespuestaCargo[];
    expect(listado.some((c) => c.id === vacio)).toBe(false);

    // Con responsable y suplencia: se eliminan; el responsable y la suplencia quedan terminados, no borrados.
    const conResponsable = await nuevoCargo('Compras');
    await entorno.peticion('POST', `${RUTA}/${conResponsable}/suplencias`, admin, {
      usuarioId: ana.id,
      desde: '2027-03-15',
      hasta: '2027-03-31',
    });
    const prisma = entorno.baseDatos.prisma;
    const titularAntes = await prisma.titularCargo.findFirstOrThrow({
      where: { cargoId: conResponsable },
    });
    const bajaConResponsable = await entorno.peticion(
      'DELETE',
      `${RUTA}/${conResponsable}`,
      admin,
      {
        motivo: 'Área fusionada con Tesorería',
      },
    );
    expect(bajaConResponsable.estado).toBe(204);
    const titular = await prisma.titularCargo.findUniqueOrThrow({
      where: { id: titularAntes.id },
    });
    expect(titular.hasta).not.toBeNull();
    expect(
      await prisma.suplencia.count({ where: { cargoId: conResponsable, terminadaEn: null } }),
    ).toBe(0);
    expect(
      (await prisma.cargo.findUniqueOrThrow({ where: { id: conResponsable } })).eliminadoEn,
    ).not.toBeNull();
  });

  it('un área con hallazgos no se elimina nunca: ni vigentes, ni cerrados, ni eliminados lógicamente', async () => {
    const prisma = entorno.baseDatos.prisma;
    const vigente = await crearCargo(prisma);
    await crearHallazgo(prisma, { cargoId: vigente.id });
    const bloqueada = await entorno.peticion('DELETE', `${RUTA}/${vigente.id}`, admin, {
      motivo: 'Prueba',
    });
    expect(bloqueada.estado).toBe(422);
    expect(bloqueada.cuerpo.error.codigo).toBe('CARGO_CON_HALLAZGOS');

    const cerrado = await crearCargo(prisma);
    const hallazgoCerrado = await crearHallazgo(prisma, { cargoId: cerrado.id });
    await prisma.hallazgo.update({
      where: { id: hallazgoCerrado.id },
      data: { estado: 'completado' },
    });
    expect(
      (await entorno.peticion('DELETE', `${RUTA}/${cerrado.id}`, admin, { motivo: 'Prueba' }))
        .estado,
    ).toBe(422);

    const borrado = await crearCargo(prisma);
    const hallazgoBorrado = await crearHallazgo(prisma, { cargoId: borrado.id });
    await prisma.hallazgo.update({
      where: { id: hallazgoBorrado.id },
      data: { eliminadoEn: new Date() },
    });
    expect(
      (await entorno.peticion('DELETE', `${RUTA}/${borrado.id}`, admin, { motivo: 'Prueba' }))
        .estado,
    ).toBe(422);
  });

  it('un área que viene del directorio no se elimina, aunque no tenga relaciones', async () => {
    const creada = await entorno.peticion('POST', RUTA, admin, { area: 'Área del directorio' });
    expect(creada.estado).toBe(201);
    const id = (creada.cuerpo.datos as { id: string }).id;
    await entorno.baseDatos.prisma.cargo.update({ where: { id }, data: { origen: 'directorio' } });
    const respuesta = await entorno.peticion('DELETE', `${RUTA}/${id}`, admin, {
      motivo: 'Prueba',
    });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('CARGO_DEL_DIRECTORIO');
  });
});

describe('cambio de responsable (F-09, ADR-090)', () => {
  it('reasigna los hallazgos abiertos al nuevo responsable y deja los cerrados con el anterior', async () => {
    const id = await nuevoCargo('Riesgos');
    const prisma = entorno.baseDatos.prisma;
    const anterior = await prisma.titularCargo.findFirstOrThrow({
      where: { cargoId: id, hasta: null },
    });
    const abierto = await crearHallazgo(prisma, { cargoId: id });
    const cerrado = await crearHallazgo(prisma, { cargoId: id });
    await prisma.hallazgo.update({
      where: { id: cerrado.id },
      data: { estado: 'completado', titularId: anterior.id },
    });

    const vista = await entorno.peticion(
      'POST',
      `${RUTA}/${id}/cambio-titular/previsualizar`,
      admin,
      titularNuevo(),
    );
    expect(vista.estado).toBe(200);
    const previa = vista.cuerpo.datos as PrevisualizacionTraspaso;
    expect(previa.destinatarios).toEqual([marta.correo]);
    expect(previa.hallazgos.map((h) => h.codigo)).toEqual([abierto.codigo]);

    const antes = await prisma.mensajeSalida.count();
    const cambio = await entorno.peticion(
      'POST',
      `${RUTA}/${id}/cambio-titular`,
      admin,
      titularNuevo(),
    );
    expect(cambio.estado).toBe(204);

    const titulares = await prisma.titularCargo.findMany({
      where: { cargoId: id },
      orderBy: { desde: 'asc' },
    });
    expect(titulares).toHaveLength(2);
    expect(titulares[0]?.hasta?.toISOString().slice(0, 10)).toBe('2027-03-09');
    expect(titulares[1]?.hasta).toBeNull();

    const eventos = await prisma.eventoHallazgo.findMany({ where: { tipo: 'titular_cambiado' } });
    expect(eventos.map((e) => e.hallazgoId)).toContain(abierto.id);
    expect(eventos.map((e) => e.hallazgoId)).not.toContain(cerrado.id);

    expect(await prisma.mensajeSalida.count()).toBe(antes + 1);
    const correo = await prisma.mensajeSalida.findFirst({ orderBy: { creadoEn: 'desc' } });
    expect(correo?.destinatarios).toEqual([marta.correo]);
    // El aviso solo informa: no lleva enlace ni pide confirmar nada.
    expect(correo?.html).not.toContain('/traspaso/');

    // Una por el titular del alta (nuevoCargo) y otra por este cambio.
    expect(
      await prisma.bitacora.count({ where: { accion: 'cargo.titular_cambiado', entidadId: id } }),
    ).toBe(2);
    const cargo = await leer(id);
    expect(cargo.titular?.nombre).toBe('Marta Paredes');
    expect(cargo).not.toHaveProperty('titular.confirmado');

    const nuevo = await prisma.titularCargo.findFirstOrThrow({
      where: { cargoId: id, hasta: null },
    });
    expect((await prisma.hallazgo.findUniqueOrThrow({ where: { id: abierto.id } })).titularId).toBe(
      nuevo.id,
    );
    expect((await prisma.hallazgo.findUniqueOrThrow({ where: { id: cerrado.id } })).titularId).toBe(
      anterior.id,
    );
  });

  it('no existe enlace público de confirmación: el traspaso ya no pide aceptación', async () => {
    const id = await nuevoCargo('Servicios');
    await entorno.peticion('POST', `${RUTA}/${id}/cambio-titular`, admin, titularNuevo());
    expect(
      (await entorno.peticion('GET', '/api/v1/traspaso/inventado', nuevaConexion())).estado,
    ).toBe(404);
  });
});

describe('suplencias (F-10, RF-62)', () => {
  const suplente = () => ({ usuarioId: ana.id });

  it('registra una suplencia, rechaza el solape y la fecha invertida, y se puede terminar', async () => {
    const id = await nuevoCargo('Operaciones');
    const crear = await entorno.peticion('POST', `${RUTA}/${id}/suplencias`, admin, {
      ...suplente(),
      desde: '2027-03-15',
      hasta: '2027-03-31',
    });
    expect(crear.estado).toBe(201);
    const suplenciaId = (crear.cuerpo.datos as { id: string }).id;

    const solapada = await entorno.peticion('POST', `${RUTA}/${id}/suplencias`, admin, {
      ...suplente(),
      desde: '2027-03-31',
      hasta: '2027-04-10',
    });
    expect(solapada.estado).toBe(422);
    expect(solapada.cuerpo.error.codigo).toBe('SUPLENCIA_SOLAPADA');

    const invertida = await entorno.peticion('POST', `${RUTA}/${id}/suplencias`, admin, {
      ...suplente(),
      desde: '2027-05-10',
      hasta: '2027-05-01',
    });
    expect(invertida.estado).toBe(422);
    expect(invertida.cuerpo.error.codigo).toBe('PERIODO_INVALIDO');

    const cargo = await leer(id);
    expect(cargo.suplencias).toHaveLength(1);
    expect(cargo.suplencias[0]?.estado).toBe('proxima');

    expect(
      (await entorno.peticion('DELETE', `/api/v1/administracion/suplencias/${suplenciaId}`, admin))
        .estado,
    ).toBe(204);
    expect((await leer(id)).suplencias).toHaveLength(0);
    const fila = await entorno.baseDatos.prisma.suplencia.findUnique({
      where: { id: suplenciaId },
    });
    expect(fila?.terminadaEn).not.toBeNull();
    expect(
      (await entorno.peticion('DELETE', `/api/v1/administracion/suplencias/${suplenciaId}`, admin))
        .estado,
    ).toBe(404);
  });
});
