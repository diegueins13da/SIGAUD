import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaPanelArea } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
}, 120_000);
afterAll(async () => {
  await entorno.cerrar();
});

async function panel(conexion: Conexion) {
  return entorno.peticion('GET', '/api/v1/tablero/mi-area', conexion);
}

describe('panel del área (Auditado)', () => {
  it('solo lo ve el Auditado; los demás roles reciben 403', async () => {
    for (const usuario of ['amolina', 'pvega', 'gerencia', 'consejo', 'admin']) {
      const respuesta = await panel(await entorno.ingresar(usuario));
      expect(respuesta.estado, usuario).toBe(403);
    }
    const sinSesion = await entorno.peticion('GET', '/api/v1/tablero/mi-area', {
      cookie: undefined,
      tokenCsrf: undefined,
    });
    expect(sinSesion.estado).toBe(401);
  });

  it('el Auditado no puede abrir el dashboard gerencial', async () => {
    const area = await entorno.ingresar('crios');
    expect((await entorno.peticion('GET', '/api/v1/tablero', area)).estado).toBe(403);
    expect((await entorno.peticion('GET', '/api/v1/tablero/hallazgos', area)).estado).toBe(403);
  });

  it('cuenta lo mismo que su lista de hallazgos y solo de sus áreas', async () => {
    const area = await entorno.ingresar('crios');
    const respuesta = await panel(area);
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
    const datos = respuesta.cuerpo.datos as RespuestaPanelArea;

    const lista = (await entorno.peticion('GET', '/api/v1/hallazgos?tamanoPagina=100', area)).cuerpo
      .datos as { codigo: string; estado: string; cargo: { area: string } }[];
    expect(lista.length).toBeGreaterThan(0);
    const cerrados = ['completado', 'riesgo_asumido', 'desestimado'];
    const abiertos = lista.filter((h) => !cerrados.includes(h.estado));
    expect(datos.conteos.abiertos).toBe(abiertos.length);
    expect(datos.conteos.completados).toBe(lista.filter((h) => h.estado === 'completado').length);
    expect(datos.porEstado.reduce((suma, e) => suma + e.cantidad, 0)).toBe(abiertos.length);
    expect(datos.porRiesgo.reduce((suma, r) => suma + r.cantidad, 0)).toBe(abiertos.length);

    // Todo lo que muestra es de sus áreas.
    expect(datos.areas.length).toBeGreaterThan(0);
    const codigosPropios = new Set(lista.map((h) => h.codigo));
    for (const fila of [...datos.proximos, ...datos.porResponder]) {
      expect(codigosPropios.has(fila.codigo), fila.codigo).toBe(true);
    }
    for (const h of lista) expect(datos.areas).toContain(h.cargo.area);
    expect(datos.proximos.length).toBeLessThanOrEqual(8);
  });

  it('los próximos vencimientos van del más urgente al menos urgente', async () => {
    const datos = (await panel(await entorno.ingresar('crios'))).cuerpo.datos as RespuestaPanelArea;
    const fechas = datos.proximos.map((h) => h.fechaCompromiso ?? '');
    expect(fechas).toEqual([...fechas].sort());
    for (const fila of datos.proximos) expect(fila.diasRestantes).not.toBeNull();
  });
});
