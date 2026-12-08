import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DatosDelTraspaso, PrevisualizacionTraspaso, RespuestaCargo } from '@sigaud/shared';
import { crearCargo, crearHallazgo } from '../../soporte-pruebas/fabricas.js';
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
    nombreCompleto: nombre,
    correo,
    rol: 'auditado',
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
  it('solo el Administrador administra los cargos', async () => {
    expect((await entorno.peticion('GET', RUTA, nuevaConexion())).estado).toBe(401);
    for (const conexion of [jefatura, auditor]) {
      expect((await entorno.peticion('GET', RUTA, conexion)).estado).toBe(403);
      expect((await entorno.peticion('POST', RUTA, conexion, { area: 'X' })).estado).toBe(403);
    }
    expect((await entorno.peticion('GET', RUTA, admin)).estado).toBe(200);
  });
});

describe('cargos: alta, edición y baja (RF-60, RF-63)', () => {
  it('crea un cargo con su titular y lo deja en el listado', async () => {
    const id = await nuevoCargo('Tesorería');
    const cargo = await leer(id);
    expect(cargo.titular?.nombre).toBe('Luis Andrade');
    expect(cargo.titular?.confirmado).toBe(true);
    expect(cargo.hallazgosAbiertos).toBe(0);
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

  it('elimina un cargo sin hallazgos y bloquea el que los tiene', async () => {
    const vacio = await nuevoCargo('Archivo');
    const sinMotivo = await entorno.peticion('DELETE', `${RUTA}/${vacio}`, admin, {});
    expect(sinMotivo.estado).toBe(400);
    const baja = await entorno.peticion('DELETE', `${RUTA}/${vacio}`, admin, {
      motivo: 'Área fusionada',
    });
    expect(baja.estado).toBe(204);
    const listado = (await entorno.peticion('GET', RUTA, admin)).cuerpo.datos as RespuestaCargo[];
    expect(listado.some((c) => c.id === vacio)).toBe(false);

    const conHallazgos = await crearCargo(entorno.baseDatos.prisma);
    await crearHallazgo(entorno.baseDatos.prisma, { cargoId: conHallazgos.id });
    const bloqueada = await entorno.peticion('DELETE', `${RUTA}/${conHallazgos.id}`, admin, {
      motivo: 'Prueba',
    });
    expect(bloqueada.estado).toBe(422);
    expect(bloqueada.cuerpo.error.codigo).toBe('CARGO_CON_HALLAZGOS');
  });
});

describe('cambio de titular (F-09)', () => {
  it('cierra al titular anterior, avisa en cada hallazgo abierto, encola el correo y lo deja en la bitácora', async () => {
    const id = await nuevoCargo('Riesgos');
    const prisma = entorno.baseDatos.prisma;
    const abierto = await crearHallazgo(prisma, { cargoId: id });
    const cerrado = await crearHallazgo(prisma, { cargoId: id });
    await prisma.hallazgo.update({ where: { id: cerrado.id }, data: { estado: 'completado' } });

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
    expect(correo?.html).toContain('/traspaso/');

    expect(
      await prisma.bitacora.count({ where: { accion: 'cargo.titular_cambiado', entidadId: id } }),
    ).toBe(1);
    const cargo = await leer(id);
    expect(cargo.titular?.nombre).toBe('Marta Paredes');
    expect(cargo.titular?.confirmado).toBe(false);
  });
});

describe('enlace de traspaso (público)', () => {
  async function conEnlace(area: string): Promise<{ id: string; token: string }> {
    const id = await nuevoCargo(area);
    await entorno.peticion('POST', `${RUTA}/${id}/cambio-titular`, admin, titularNuevo());
    const correo = await entorno.baseDatos.prisma.mensajeSalida.findFirst({
      orderBy: { creadoEn: 'desc' },
    });
    const token = /\/traspaso\/([\w-]+)/.exec(correo?.html ?? '')?.[1];
    if (!token) throw new Error('El correo no trae el enlace');
    return { id, token };
  }

  it('muestra el traspaso y lo confirma sin sesión; confirmar dos veces no cambia nada', async () => {
    const { id, token } = await conEnlace('Crédito');
    const sinSesion = nuevaConexion();
    const ver = await entorno.peticion('GET', `/api/v1/traspaso/${token}`, sinSesion);
    expect(ver.estado).toBe(200);
    const datos = ver.cuerpo.datos as DatosDelTraspaso;
    expect(datos.cargo).toBe('Crédito');
    expect(datos.confirmado).toBe(false);

    expect(
      (await entorno.peticion('POST', `/api/v1/traspaso/${token}/confirmar`, sinSesion)).estado,
    ).toBe(204);
    expect(
      (await entorno.peticion('POST', `/api/v1/traspaso/${token}/confirmar`, sinSesion)).estado,
    ).toBe(204);
    expect((await leer(id)).titular?.confirmado).toBe(true);
    const confirmaciones = await entorno.baseDatos.prisma.bitacora.count({
      where: { accion: 'cargo.traspaso_confirmado', entidadId: id },
    });
    expect(confirmaciones).toBe(1);
  });

  it('un enlace inventado o vencido responde 404', async () => {
    const { token } = await conEnlace('Servicios');
    expect(
      (await entorno.peticion('GET', '/api/v1/traspaso/inventado', nuevaConexion())).estado,
    ).toBe(404);
    reloj.avanzarDias(16);
    expect(
      (await entorno.peticion('GET', `/api/v1/traspaso/${token}`, nuevaConexion())).estado,
    ).toBe(404);
    expect(
      (await entorno.peticion('POST', `/api/v1/traspaso/${token}/confirmar`, nuevaConexion()))
        .estado,
    ).toBe(404);
    reloj.avanzarDias(-16);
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
