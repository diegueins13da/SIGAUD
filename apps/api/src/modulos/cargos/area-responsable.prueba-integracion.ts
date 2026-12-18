import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { areaDePrueba } from '../../soporte-pruebas/fabricas.js';

/**
 * Regla de ADR-091: todo Auditado tiene área y toda área tiene responsable.
 * Un área sin titular no recibe hallazgos; quien pierde su última área queda pendiente y desactivado.
 */

const CARGOS = '/api/v1/administracion/cargos';
const USUARIOS = '/api/v1/administracion/usuarios';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
let admin: Conexion;
let auditor: Conexion;
let contador = 0;

/** Crea un cargo sin titular y lo marca como área que recibe hallazgos. */
async function areaSinTitular(): Promise<string> {
  contador += 1;
  const respuesta = await entorno.peticion('POST', CARGOS, admin, {
    area: `Área sin responsable ${String(contador)}`,
  });
  expect(respuesta.estado).toBe(201);
  const id = (respuesta.cuerpo.datos as { id: string }).id;
  await entorno.baseDatos.prisma.cargo.update({ where: { id }, data: { usaParaHallazgos: true } });
  return id;
}

/** Crea una cuenta de Auditado con un área propia y devuelve su identificador. */
async function auditadoConArea(): Promise<{ id: string; nombreUsuario: string }> {
  contador += 1;
  const nombreUsuario = `area${String(contador)}`;
  const area = await entorno.peticion('POST', CARGOS, admin, { area: `Área de ${nombreUsuario}` });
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

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
  admin = await entorno.ingresar('admin');
  auditor = await entorno.ingresar('amolina');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('toda área tiene responsable (ADR-091)', () => {
  it('un área sin titular no recibe hallazgos nuevos', async () => {
    const cargoId = await areaSinTitular();
    const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Informe para probar el área sin responsable',
      origen: 'INF',
    });
    expect(informe.estado).toBe(201);
    const informeId = (informe.cuerpo.datos as { id: string }).id;

    const respuesta = await entorno.peticion('POST', '/api/v1/hallazgos', auditor, {
      informeId,
      titulo: 'Hallazgo sin responsable',
      condicion: 'Condición de prueba',
      criterio: 'Criterio de prueba',
      causaRaiz: 'Causa de prueba',
      recomendacion: 'Recomendación de prueba',
      riesgo: 'alto',
      cargoId,
      entregable: 'Entregable de prueba',
    });
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('AREA_SIN_RESPONSABLE');
  });
});

describe('el rol Auditado lo da el área; la pertenencia es obligatoria (ADR-099)', () => {
  it('quien deja de ser responsable vuelve a Usuario y sigue activo; el nuevo responsable pasa a Auditado', async () => {
    const anterior = await auditadoConArea();
    const otro = await auditadoConArea();
    const cargoDeAnterior = await entorno.baseDatos.prisma.titularCargo.findFirstOrThrow({
      where: { usuarioId: anterior.id, hasta: null },
      select: { cargoId: true },
    });

    // El otro pasa a ser responsable del área de `anterior`: `anterior` deja de responder por ella.
    const cambio = await entorno.peticion(
      'POST',
      `${CARGOS}/${cargoDeAnterior.cargoId}/cambio-titular`,
      admin,
      { usuarioId: otro.id, desde: '2027-03-11' },
    );
    expect(cambio.estado).toBe(204);

    const persona = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { id: anterior.id },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(persona.activo).toBe(true);
    expect(persona.rolUsuario?.rol.clave).toBe('usuario');
    const cambioDeRol = await entorno.baseDatos.prisma.bitacora.findFirst({
      where: {
        accion: 'usuario.rol_cambiado',
        entidadId: anterior.id,
        despues: { path: ['rol'], equals: 'usuario' },
      },
    });
    expect(cambioDeRol?.despues).toMatchObject({ rol: 'usuario' });

    const nuevo = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { id: otro.id },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(nuevo.rolUsuario?.rol.clave).toBe('auditado');
  });

  it('activar a una persona sin área de pertenencia responde SIN_AREA_DE_PERTENENCIA', async () => {
    const persona = await auditadoConArea();
    await entorno.baseDatos.prisma.titularCargo.deleteMany({ where: { usuarioId: persona.id } });
    await entorno.baseDatos.prisma.usuario.update({
      where: { id: persona.id },
      data: { activo: false, areaPertenenciaId: null },
    });
    const respuesta = await entorno.peticion('POST', `${USUARIOS}/${persona.id}/habilitar`, admin);
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('SIN_AREA_DE_PERTENENCIA');
  });
});
