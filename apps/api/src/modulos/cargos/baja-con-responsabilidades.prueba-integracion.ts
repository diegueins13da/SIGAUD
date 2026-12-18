import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaCargo, RespuestaResponsabilidades, RespuestaUsuario } from '@sigaud/shared';
import { crearHallazgo, areaDePrueba } from '../../soporte-pruebas/fabricas.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

/** Una persona con áreas o suplencias a su cargo no se da de baja ni se elimina (ADR-097). */

const CARGOS = '/api/v1/administracion/cargos';
const USUARIOS = '/api/v1/administracion/usuarios';
const BASE_SUPLENCIAS = '/api/v1/administracion/suplencias';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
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
    cargo: 'Auditor de pruebas',
    telefono: '022345678',
    areaPertenenciaId: AREA_PRUEBA,
    oficina: 'Matriz',
    nombreCompleto: `Persona ${nombreUsuario}`,
    correo: `${nombreUsuario}@ejemplo.test`,
    rol: 'usuario',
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
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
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
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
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

describe('desactivar y eliminar a una persona con responsabilidades', () => {
  it('con un área no se desactiva ni se elimina, y no cambia nada', async () => {
    const a = await nuevoAuditado();
    const area = await nuevaArea(a.id, true);
    const desactiva = await entorno.peticion('POST', `${USUARIOS}/${a.id}/deshabilitar`, admin, {
      motivo: 'Se va',
    });
    expect(desactiva.estado).toBe(422);
    expect(desactiva.cuerpo.error.codigo).toBe('TIENE_RESPONSABILIDADES');
    expect((await persona(a.nombreUsuario)).activo).toBe(true);
    expect((await cargoPorId(area))?.titular?.nombre).toBe(`Persona ${a.nombreUsuario}`);

    // Puede pedir confirmar la identidad antes de evaluar la regla.
    const elimina = await entorno.peticion('DELETE', `${USUARIOS}/${a.id}`, admin, {
      motivo: 'Error de carga',
    });
    if (elimina.estado === 403) await reautenticar();
    const eliminacion = await entorno.peticion('DELETE', `${USUARIOS}/${a.id}`, admin, {
      motivo: 'Error de carga',
    });
    expect(eliminacion.estado).toBe(422);
    expect(eliminacion.cuerpo.error.codigo).toBe('TIENE_RESPONSABILIDADES');
    expect((await usuarios()).some((u) => u.id === a.id)).toBe(true);
  });

  it('una suplencia vigente bloquea la baja; al terminarla deja de contar', async () => {
    const titular = await nuevoAuditado();
    const area = await nuevaArea(titular.id, false);
    const suplente = await nuevoAuditado();
    const suplencia = await entorno.peticion('POST', `${CARGOS}/${area}/suplencias`, admin, {
      nombre: 'Persona suplente',
      correo: `${suplente.nombreUsuario}@ejemplo.test`,
      usuarioId: suplente.id,
      desde: '2027-03-10',
      hasta: '2027-03-31',
    });
    expect(suplencia.estado).toBe(201);
    const id = (suplencia.cuerpo.datos as { id: string }).id;
    const enCurso = (
      await entorno.peticion('GET', `${USUARIOS}/${suplente.id}/responsabilidades`, admin)
    ).cuerpo.datos as RespuestaResponsabilidades;
    expect(enCurso.suplencias).toBe(1);

    const terminada = await entorno.peticion('DELETE', `${BASE_SUPLENCIAS}/${id}`, admin);
    expect(terminada.estado).toBe(204);
    const despues = (
      await entorno.peticion('GET', `${USUARIOS}/${suplente.id}/responsabilidades`, admin)
    ).cuerpo.datos as RespuestaResponsabilidades;
    expect(despues.suplencias).toBe(0);
  });

  it('una persona sin responsabilidades se desactiva y se elimina sin reemplazo', async () => {
    const creada = await entorno.peticion('POST', USUARIOS, admin, {
      nombreUsuario: 'sinresp',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Persona sin responsabilidades',
      correo: 'sinresp@ejemplo.test',
      rol: 'auditor',
    });
    const id = (creada.cuerpo.datos as { id: string }).id;
    expect(
      (await entorno.peticion('POST', `${USUARIOS}/${id}/deshabilitar`, admin, { motivo: 'Se va' }))
        .estado,
    ).toBe(204);
    // Desactivada y sin historial, se puede eliminar (con reautenticación si la pide).
    let eliminacion = await entorno.peticion('DELETE', `${USUARIOS}/${id}`, admin, {
      motivo: 'Error de carga',
    });
    if (eliminacion.estado === 403) {
      await reautenticar();
      eliminacion = await entorno.peticion('DELETE', `${USUARIOS}/${id}`, admin, {
        motivo: 'Error de carga',
      });
    }
    expect(eliminacion.estado).toBe(204);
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

  it('cualquier cuenta activa puede responder por un área, y su rol de Auditor no cambia (ADR-099)', async () => {
    const auditor = await persona('amolina');
    const libre = (
      await entorno.peticion('POST', CARGOS, admin, { area: `Libre ${String(++contador)}` })
    ).cuerpo.datos as { id: string };
    const respuesta = await entorno.peticion('PATCH', `${USUARIOS}/${auditor.id}`, admin, {
      version: auditor.version,
      cargoId: libre.id,
    });
    expect(respuesta.estado).toBe(204);
    const cuenta = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { id: auditor.id },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(cuenta.rolUsuario?.rol.clave).toBe('auditor');
  });
});
