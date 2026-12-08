import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaCargo, RespuestaResponsabilidades, RespuestaUsuario } from '@sigaud/shared';
import { crearHallazgo } from '../../soporte-pruebas/fabricas.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

/** Dar de baja a una persona que es titular de áreas: el reemplazo se resuelve en la misma operación (ADR-070). */

const CARGOS = '/api/v1/administracion/cargos';
const USUARIOS = '/api/v1/administracion/usuarios';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let admin: Conexion;
let contador = 0;

const usuarios = async (): Promise<RespuestaUsuario[]> =>
  (await entorno.peticion('GET', USUARIOS, admin)).cuerpo.datos as RespuestaUsuario[];
const cargos = async (): Promise<RespuestaCargo[]> =>
  (await entorno.peticion('GET', CARGOS, admin)).cuerpo.datos as RespuestaCargo[];

async function persona(nombreUsuario: string): Promise<RespuestaUsuario> {
  const encontrada = (await usuarios()).find((u) => u.nombreUsuario === nombreUsuario);
  if (!encontrada) throw new Error(`No existe ${nombreUsuario}`);
  return encontrada;
}

/** Crea una cuenta de Auditado y devuelve su identificador. */
async function nuevoAuditado(): Promise<{ id: string; nombreUsuario: string }> {
  contador += 1;
  const nombreUsuario = `baja${String(contador)}`;
  // Un Auditado representa un área (A-04, ADR-075): se crea el cargo primero y se asigna a la cuenta.
  const area = await entorno.peticion('POST', CARGOS, admin, { area: `Área ${nombreUsuario}` });
  const cargoId = (area.cuerpo.datos as { id: string }).id;
  const respuesta = await entorno.peticion('POST', USUARIOS, admin, {
    nombreUsuario,
    nombreCompleto: `Persona ${nombreUsuario}`,
    correo: `${nombreUsuario}@ejemplo.test`,
    rol: 'auditado',
    cargoId,
  });
  expect(respuesta.estado).toBe(201);
  return { id: (respuesta.cuerpo.datos as { id: string }).id, nombreUsuario };
}

/** Crea un área con la persona como titular y, si se pide, con un hallazgo abierto. */
async function nuevaArea(titularId: string, conHallazgo: boolean): Promise<string> {
  contador += 1;
  const respuesta = await entorno.peticion('POST', CARGOS, admin, {
    area: `Área de baja ${String(contador)}`,
    titular: { nombre: 'x', correo: 'x@ejemplo.test', usuarioId: titularId, desde: '2027-03-01' },
  });
  expect(respuesta.estado).toBe(201);
  const id = (respuesta.cuerpo.datos as { id: string }).id;
  if (conHallazgo) await crearHallazgo(entorno.baseDatos.prisma, { cargoId: id });
  return id;
}

const cargoPorId = async (id: string): Promise<RespuestaCargo | undefined> =>
  (await cargos()).find((c) => c.id === id);

async function reautenticar(): Promise<void> {
  reloj.avanzarMinutos(1);
  await entorno.peticion('POST', '/api/v1/autenticacion/reautenticar', admin, {
    contrasena: 'demo',
  });
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  admin = await entorno.ingresar('admin');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('responsabilidades de una persona', () => {
  it('lista las áreas de las que es titular y cuáles exigen reemplazo', async () => {
    const a = await nuevoAuditado();
    const conHallazgos = await nuevaArea(a.id, true);
    const sinHallazgos = await nuevaArea(a.id, false);
    const respuesta = await entorno.peticion('GET', `${USUARIOS}/${a.id}/responsabilidades`, admin);
    expect(respuesta.estado).toBe(200);
    const datos = respuesta.cuerpo.datos as RespuestaResponsabilidades;
    // Tres áreas: el Auditado trae la suya (se crea con la cuenta, A-04) y las dos de la prueba.
    expect(datos.areas).toHaveLength(3);
    expect(datos.areas.find((x) => x.cargoId === conHallazgos)).toMatchObject({
      hallazgosAbiertos: 1,
      obligatorio: true,
    });
    expect(datos.areas.find((x) => x.cargoId === sinHallazgos)).toMatchObject({
      hallazgosAbiertos: 0,
      obligatorio: false,
    });
    expect(datos.suplencias).toBe(0);
  });

  it('una persona sin áreas no tiene nada que resolver', async () => {
    // Un Auditado siempre tiene área (A-04); una persona sin áreas es, p. ej., un auditor.
    const creada = await entorno.peticion('POST', USUARIOS, admin, {
      nombreUsuario: 'sinarea',
      nombreCompleto: 'Persona sin área',
      correo: 'sinarea@ejemplo.test',
      rol: 'auditor',
    });
    const id = (creada.cuerpo.datos as { id: string }).id;
    const datos = (await entorno.peticion('GET', `${USUARIOS}/${id}/responsabilidades`, admin))
      .cuerpo.datos as RespuestaResponsabilidades;
    expect(datos).toEqual({ areas: [], suplencias: 0 });
  });
});

describe('desactivar a un titular', () => {
  it('con hallazgos abiertos exige reemplazo y no cambia nada', async () => {
    const a = await nuevoAuditado();
    const area = await nuevaArea(a.id, true);
    const respuesta = await entorno.peticion('POST', `${USUARIOS}/${a.id}/deshabilitar`, admin, {
      motivo: 'Se va',
    });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('REEMPLAZO_REQUERIDO');
    expect((await persona(a.nombreUsuario)).activo).toBe(true);
    expect((await cargoPorId(area))?.titular?.nombre).toBe(`Persona ${a.nombreUsuario}`);
  });

  it('con reemplazo: traspasa los hallazgos, avisa al nuevo titular y desactiva la cuenta', async () => {
    const a = await nuevoAuditado();
    const b = await nuevoAuditado();
    const area = await nuevaArea(a.id, true);
    const correosAntes = await entorno.baseDatos.prisma.mensajeSalida.count();
    const respuesta = await entorno.peticion('POST', `${USUARIOS}/${a.id}/deshabilitar`, admin, {
      motivo: 'Renunció',
      reemplazos: [{ cargoId: area, usuarioId: b.id }],
    });
    expect(respuesta.estado).toBe(204);
    expect((await persona(a.nombreUsuario)).activo).toBe(false);
    const cargo = await cargoPorId(area);
    expect(cargo?.titular?.nombre).toBe(`Persona ${b.nombreUsuario}`);
    expect(cargo?.titular?.confirmado).toBe(false);
    // Cada hallazgo abierto deja constancia del cambio y el nuevo titular recibe el aviso.
    const eventos = await entorno.baseDatos.prisma.eventoHallazgo.count({
      where: { tipo: 'titular_cambiado', hallazgo: { cargoId: area } },
    });
    expect(eventos).toBe(1);
    expect(await entorno.baseDatos.prisma.mensajeSalida.count()).toBeGreaterThan(correosAntes);
    // La persona ya no representa ninguna área.
    expect((await persona(a.nombreUsuario)).areas).toEqual([]);
  });

  it('el reemplazo no puede ser la misma persona ni alguien que no sea Auditado, y no queda nada a medias', async () => {
    const a = await nuevoAuditado();
    const area = await nuevaArea(a.id, true);
    const consigo = await entorno.peticion('POST', `${USUARIOS}/${a.id}/deshabilitar`, admin, {
      motivo: 'x',
      reemplazos: [{ cargoId: area, usuarioId: a.id }],
    });
    expect(consigo.cuerpo.error.codigo).toBe('REEMPLAZO_INVALIDO');
    const auditor = (await usuarios()).find((u) => u.nombreUsuario === 'amolina');
    const aOtroRol = await entorno.peticion('POST', `${USUARIOS}/${a.id}/deshabilitar`, admin, {
      motivo: 'x',
      reemplazos: [{ cargoId: area, usuarioId: auditor?.id ?? '' }],
    });
    expect(aOtroRol.estado).toBe(422);
    expect(aOtroRol.cuerpo.error.codigo).toBe('PERSONA_NO_ES_AUDITADO');
    expect((await persona(a.nombreUsuario)).activo).toBe(true);
    expect((await cargoPorId(area))?.titular?.nombre).toBe(`Persona ${a.nombreUsuario}`);
  });

  it('un área sin hallazgos abiertos puede quedar sin titular', async () => {
    const a = await nuevoAuditado();
    const area = await nuevaArea(a.id, false);
    const respuesta = await entorno.peticion('POST', `${USUARIOS}/${a.id}/deshabilitar`, admin, {
      motivo: 'Se va',
    });
    expect(respuesta.estado).toBe(204);
    expect((await cargoPorId(area))?.titular).toBeNull();
    const retiro = await entorno.baseDatos.prisma.bitacora.findFirst({
      where: { accion: 'cargo.titular_retirado', entidadId: area },
    });
    expect(retiro).not.toBeNull();
  });

  it('termina sus suplencias vigentes', async () => {
    const titular = await nuevoAuditado();
    const suplente = await nuevoAuditado();
    const area = await nuevaArea(titular.id, false);
    const suplencia = await entorno.peticion('POST', `${CARGOS}/${area}/suplencias`, admin, {
      nombre: 'x',
      correo: 'x@ejemplo.test',
      usuarioId: suplente.id,
      desde: '2027-03-10',
      hasta: '2027-03-31',
    });
    expect(suplencia.estado).toBe(201);
    expect((await cargoPorId(area))?.suplencias).toHaveLength(1);
    const datos = (
      await entorno.peticion('GET', `${USUARIOS}/${suplente.id}/responsabilidades`, admin)
    ).cuerpo.datos as RespuestaResponsabilidades;
    expect(datos.suplencias).toBe(1);
    const baja = await entorno.peticion('POST', `${USUARIOS}/${suplente.id}/deshabilitar`, admin, {
      motivo: 'Se va',
    });
    expect(baja.estado).toBe(204);
    expect((await cargoPorId(area))?.suplencias).toHaveLength(0);
  });
});

describe('eliminar a un titular', () => {
  it('con reemplazo pasa el área y la cuenta desaparece sin dejar referencias colgando', async () => {
    const a = await nuevoAuditado();
    const b = await nuevoAuditado();
    const area = await nuevaArea(a.id, true);
    const sinReemplazo = await entorno.peticion('DELETE', `${USUARIOS}/${a.id}`, admin, {
      motivo: 'Error de carga',
    });
    // Puede pedir confirmar la identidad antes de evaluar la regla.
    if (sinReemplazo.estado === 403) await reautenticar();
    const sin = await entorno.peticion('DELETE', `${USUARIOS}/${a.id}`, admin, {
      motivo: 'Error de carga',
    });
    expect(sin.estado).toBe(422);
    expect(sin.cuerpo.error.codigo).toBe('REEMPLAZO_REQUERIDO');

    const con = await entorno.peticion('DELETE', `${USUARIOS}/${a.id}`, admin, {
      motivo: 'Error de carga',
      reemplazos: [{ cargoId: area, usuarioId: b.id }],
    });
    expect(con.estado).toBe(204);
    expect((await usuarios()).some((u) => u.id === a.id)).toBe(false);
    expect((await cargoPorId(area))?.titular?.nombre).toBe(`Persona ${b.nombreUsuario}`);
    // El titular anterior se conserva con su nombre, pero ya no apunta a una cuenta inexistente.
    const anteriores = await entorno.baseDatos.prisma.titularCargo.findMany({
      where: { cargoId: area, hasta: { not: null } },
    });
    expect(anteriores).toHaveLength(1);
    expect(anteriores[0]?.usuarioId).toBeNull();
    expect(anteriores[0]?.nombreTitular).toBe(`Persona ${a.nombreUsuario}`);
  });
});

describe('asignar un área al editar una persona', () => {
  it('suma un área sin titular a las que ya representa', async () => {
    const a = await nuevoAuditado();
    const libre = (
      await entorno.peticion('POST', CARGOS, admin, { area: `Libre ${String(++contador)}` })
    ).cuerpo.datos as { id: string };
    const antes = await persona(a.nombreUsuario);
    const respuesta = await entorno.peticion('PATCH', `${USUARIOS}/${a.id}`, admin, {
      version: antes.version,
      cargoId: libre.id,
    });
    expect(respuesta.estado).toBe(204);
    expect((await cargoPorId(libre.id))?.titular?.nombre).toBe(`Persona ${a.nombreUsuario}`);
    // Dos áreas: la que trae la cuenta al crearse (A-04) y la que se suma ahora.
    expect((await persona(a.nombreUsuario)).areas).toHaveLength(2);
  });

  it('no reemplaza a un titular existente', async () => {
    const a = await nuevoAuditado();
    const b = await nuevoAuditado();
    const ocupada = await nuevaArea(b.id, false);
    const antes = await persona(a.nombreUsuario);
    const respuesta = await entorno.peticion('PATCH', `${USUARIOS}/${a.id}`, admin, {
      version: antes.version,
      cargoId: ocupada,
    });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('CARGO_CON_TITULAR');
  });

  it('solo para una cuenta con el rol de Auditado', async () => {
    const auditor = await persona('amolina');
    const libre = (
      await entorno.peticion('POST', CARGOS, admin, { area: `Libre ${String(++contador)}` })
    ).cuerpo.datos as { id: string };
    const respuesta = await entorno.peticion('PATCH', `${USUARIOS}/${auditor.id}`, admin, {
      version: auditor.version,
      cargoId: libre.id,
    });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('PERSONA_NO_ES_AUDITADO');
  });
});
