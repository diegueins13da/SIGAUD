import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FilaBitacora, VerificacionBitacora } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/bitacora';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let admin: Conexion;
let jefatura: Conexion;
let auditor: Conexion;
let gerencia: Conexion;
let area: Conexion;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  admin = await entorno.ingresar('admin');
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  gerencia = await entorno.ingresar('gerencia');
  area = await entorno.ingresar('crios');
  // Una acción con huella propia, para filtrar por ella.
  await entorno.peticion('POST', '/api/v1/informes', auditor, {
    asunto: 'Para la bitácora',
    origen: 'INT',
  });
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('bitácora del sistema (RF-105)', () => {
  it('la ven el Administrador y la Jefatura; los demás roles y quien no ingresó, no', async () => {
    expect((await entorno.peticion('GET', RUTA, nuevaConexion())).estado).toBe(401);
    for (const conexion of [auditor, gerencia, area]) {
      expect((await entorno.peticion('GET', RUTA, conexion)).estado).toBe(403);
    }
    for (const conexion of [admin, jefatura]) {
      expect((await entorno.peticion('GET', RUTA, conexion)).estado).toBe(200);
    }
  });

  it('pagina y filtra por acción, por quién la hizo y por día', async () => {
    const todo = await entorno.peticion('GET', `${RUTA}?tamanoPagina=5`, admin);
    expect(todo.cuerpo.total).toBeGreaterThan(5);
    expect((todo.cuerpo.datos as FilaBitacora[]).length).toBe(5);

    const porAccion = await entorno.peticion('GET', `${RUTA}?accion=informe.creado`, admin);
    const filas = porAccion.cuerpo.datos as FilaBitacora[];
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) expect(fila.accion).toContain('informe.creado');

    const porActor = await entorno.peticion('GET', `${RUTA}?actor=molina`, admin);
    for (const fila of porActor.cuerpo.datos as FilaBitacora[]) {
      expect(fila.nombreActor?.toLowerCase()).toContain('molina');
    }

    const sinDatos = await entorno.peticion(
      'GET',
      `${RUTA}?desde=2020-01-01&hasta=2020-01-02`,
      admin,
    );
    expect(sinDatos.cuerpo.total).toBe(0);
    expect((await entorno.peticion('GET', `${RUTA}?desde=ayer`, admin)).estado).toBe(400);
  });

  it('exporta lo filtrado a CSV y deja constancia de quién lo descargó', async () => {
    const csv = await entorno.peticionCruda(
      'GET',
      `${RUTA}?formato=csv&accion=informe.creado`,
      jefatura,
    );
    expect(csv.estado).toBe(200);
    expect(String(csv.cabeceras['content-type'])).toContain('text/csv');
    expect(csv.cuerpo.toString('utf-8')).toContain('informe.creado');
    const huella = await entorno.baseDatos.prisma.bitacora.count({
      where: { accion: 'bitacora.exportada' },
    });
    expect(huella).toBe(1);
  });

  it('verifica la cadena de hashes y lista las acciones que hay', async () => {
    const verificacion = (await entorno.peticion('GET', `${RUTA}/verificar`, admin)).cuerpo
      .datos as VerificacionBitacora;
    expect(verificacion.valida).toBe(true);
    expect(verificacion.revisadas).toBeGreaterThan(0);
    const acciones = (await entorno.peticion('GET', `${RUTA}/acciones`, admin)).cuerpo
      .datos as string[];
    expect(acciones).toContain('informe.creado');
  });
});
