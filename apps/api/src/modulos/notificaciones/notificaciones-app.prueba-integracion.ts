import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaListaNotificaciones } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/notificaciones';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let area: Conexion;
let informeId: string;
let codigoInforme: string;

const prisma = () => entorno.baseDatos.prisma;

async function lista(conexion: Conexion, consulta = ''): Promise<RespuestaListaNotificaciones> {
  const respuesta = await entorno.peticion('GET', `${RUTA}${consulta}`, conexion);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuesta.cuerpo as unknown as RespuestaListaNotificaciones;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  area = await entorno.ingresar('crios');
  // El titular del área recibe la campana si el correo del cargo es el de su cuenta.
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  const titular = await prisma().titularCargo.findFirstOrThrow({
    where: { usuarioId: usuario.id, hasta: null },
  });
  await prisma().titularCargo.update({
    where: { id: titular.id },
    data: { correoTitular: usuario.correo ?? '' },
  });
  const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
    asunto: 'Informe para probar la campana',
    origen: 'INT',
  });
  const datos = informe.cuerpo.datos as { id: string; codigo: string };
  informeId = datos.id;
  codigoInforme = datos.codigo;
  await entorno.peticion('POST', '/api/v1/hallazgos', auditor, {
    informeId,
    titulo: 'Hallazgo de la campana',
    condicion: 'Condición',
    criterio: 'Criterio',
    causaRaiz: 'Causa',
    recomendacion: 'Recomendación',
    riesgo: 'medio',
    cargoId: titular.cargoId,
    entregable: 'Entregable',
  });
  await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
  const emision = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeId}/emitir`,
    jefatura,
    {},
  );
  expect(emision.estado, JSON.stringify(emision.cuerpo)).toBe(204);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('la campana (RF-72)', () => {
  it('quien tiene cuenta recibe el aviso del informe emitido, con su enlace', async () => {
    const respuesta = await lista(area);
    const aviso = respuesta.datos.find((n) => n.titulo.includes(codigoInforme));
    expect(aviso).toMatchObject({
      tipo: 'informe_emitido',
      leida: false,
      enlace: `/informes/${informeId}`,
    });
    expect(respuesta.noLeidas).toBeGreaterThanOrEqual(1);
  });

  it('la Jefatura recibe el aviso de revisión y el auditor no ve el ajeno', async () => {
    const deJefatura = await lista(jefatura);
    expect(deJefatura.datos.some((n) => n.tipo === 'solicitud_aprobacion')).toBe(true);
    const deAuditor = await lista(auditor);
    expect(deAuditor.datos.some((n) => n.titulo.includes('presente su plan'))).toBe(true);
    // Cada quien ve solo lo suyo: el aviso al área no aparece en la lista de la Jefatura.
    expect(deJefatura.datos.some((n) => n.tipo === 'informe_emitido')).toBe(false);
  });

  it('marcar una como leída baja el contador y no se puede marcar la de otra persona', async () => {
    const antes = await lista(area);
    const aviso = antes.datos.find((n) => !n.leida);
    expect(aviso).toBeDefined();
    const ajena = await entorno.peticion('POST', `${RUTA}/${aviso?.id ?? ''}/leer`, jefatura);
    expect(ajena.estado).toBe(404);

    const leer = await entorno.peticion('POST', `${RUTA}/${aviso?.id ?? ''}/leer`, area);
    expect(leer.estado).toBe(204);
    const despues = await lista(area);
    expect(despues.noLeidas).toBe(antes.noLeidas - 1);
    expect(despues.datos.find((n) => n.id === aviso?.id)?.leida).toBe(true);

    const soloNoLeidas = await lista(area, '?noLeidas=true');
    expect(soloNoLeidas.datos.every((n) => !n.leida)).toBe(true);
    expect(soloNoLeidas.datos.some((n) => n.id === aviso?.id)).toBe(false);
  });

  it('marcar todas deja el contador en cero y la lista sigue mostrándolas', async () => {
    const leer = await entorno.peticion('POST', `${RUTA}/leer-todas`, jefatura);
    expect(leer.estado).toBe(204);
    const despues = await lista(jefatura);
    expect(despues.noLeidas).toBe(0);
    expect(despues.datos.length).toBeGreaterThan(0);
    expect(despues.datos.every((n) => n.leida)).toBe(true);
  });

  it('exige sesión y valida el límite', async () => {
    const sinSesion = await entorno.peticion('GET', RUTA, nuevaConexion());
    expect(sinSesion.estado).toBe(401);
    const excesivo = await entorno.peticion('GET', `${RUTA}?limite=1000`, area);
    expect(excesivo.estado).toBe(400);
  });
});
