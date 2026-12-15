import 'reflect-metadata';
import { esquemaRespuestaSalud } from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type EntornoHttp,
} from '../soporte-pruebas/entorno-http.js';

let entorno: EntornoHttp;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(new RelojPrueba(new Date('2026-12-08T15:00:00Z')));
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('GET /salud: NAS y último correo', () => {
  it('informa el NAS sin revelar la ruta del servidor', async () => {
    const respuesta = await entorno.aplicacion.inject({ method: 'GET', url: '/salud' });
    const cuerpo = esquemaRespuestaSalud.parse(respuesta.json());
    const nas = cuerpo.comprobaciones.nas;
    expect(nas).toBeDefined();
    expect(['no_configurado', 'activo', 'caido']).toContain(nas?.estado);
    expect(JSON.stringify(cuerpo)).not.toMatch(/[A-Za-z]:\\|\/var\/|\/srv\//);
  });

  it('informa cuándo se envió el último correo, o que todavía no se envió ninguno', async () => {
    const antes = await entorno.aplicacion.inject({ method: 'GET', url: '/salud' });
    const primera = esquemaRespuestaSalud.parse(antes.json()).comprobaciones.correo;
    expect(primera?.estado).toBe('activo');
    expect(primera?.detalle).toBe('Todavía no se ha enviado ningún correo');

    await entorno.baseDatos.prisma.mensajeSalida.create({
      data: {
        destinatarios: ['prueba@example.com'],
        asunto: 'Correo para probar /salud',
        html: '<p>prueba</p>',
        estado: 'enviado',
        enviadoEn: new Date('2026-12-07T12:00:00Z'),
      },
    });
    const despues = await entorno.aplicacion.inject({ method: 'GET', url: '/salud' });
    const segunda = esquemaRespuestaSalud.parse(despues.json()).comprobaciones.correo;
    expect(segunda?.detalle).toBe('Último correo enviado: 2026-12-07T12:00:00.000Z');
  });
});
