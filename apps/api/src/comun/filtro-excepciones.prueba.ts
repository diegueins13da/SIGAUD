import 'reflect-metadata';
import { Body, Controller, Get, Post } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { esquemaFecha, esquemaRespuestaError, type RespuestaError } from '@sigaud/shared';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor, SesionSolicitud } from './actor.js';
import { ErrorDeNegocio, ErrorProhibido } from './errores.js';
import { FiltroExcepciones } from './filtro-excepciones.js';
import {
  GuardiaPermisos,
  Publico,
  RequierePermiso,
  RequiereReautenticacion,
  SoloAutenticado,
} from './permisos.js';
import { Reloj, RelojSistema } from './reloj.js';
import { TuberiaZod } from './tuberia-zod.js';

const esquemaPropuesta = z.object({
  fechaPropuesta: esquemaFecha,
  cantidad: z.number().int().min(1),
  motivo: z.string().min(3),
});

@Controller('prueba')
class ControladorPrueba {
  @Publico()
  @Get('publica')
  publica() {
    return { datos: 'ok' };
  }

  @Get('sin-permiso-declarado')
  sinPermisoDeclarado() {
    return { datos: 'no debería llegar' };
  }

  @RequierePermiso('plan.aprobar')
  @Get('aprobar-plan')
  aprobarPlan() {
    return { datos: 'plan aprobado' };
  }

  @RequierePermiso('plan.aprobar', 'plan.registrar_envio')
  @Get('varios-permisos')
  variosPermisos() {
    return { datos: 'ok' };
  }

  @RequierePermiso('hallazgo.responder')
  @Post('validar')
  validar(@Body(new TuberiaZod(esquemaPropuesta)) cuerpo: z.infer<typeof esquemaPropuesta>) {
    return { datos: cuerpo };
  }

  @SoloAutenticado()
  @Get('mi-sesion')
  miSesion() {
    return { datos: 'ok' };
  }

  @RequierePermiso('plan.aprobar')
  @RequiereReautenticacion()
  @Get('accion-sensible')
  accionSensible() {
    return { datos: 'hecho' };
  }

  @RequierePermiso('plan.aprobar')
  @Get('negocio')
  negocio(): never {
    throw new ErrorDeNegocio('INFORME_NO_LISTO', 'Faltan papeles con visto bueno', {
      faltantes: ['papeles', 'reunion_cierre'],
    });
  }

  @RequierePermiso('plan.aprobar')
  @Get('segregacion')
  segregacion(): never {
    throw new ErrorProhibido('VIOLACION_SEGREGACION', 'Nadie aprueba su propio trabajo');
  }

  @RequierePermiso('plan.aprobar')
  @Get('inesperado')
  inesperado(): never {
    throw new Error('contraseña de la base: 12345 (detalle interno que no debe filtrarse)');
  }
}

let aplicacion: NestFastifyApplication;

const jefatura: Actor = {
  usuarioId: '00000000-0000-4000-8000-000000000001',
  nombreCompleto: 'Paola Vega',
  claveRol: 'jefatura_auditoria',
  rolBase: 'jefatura_auditoria',
};
const auditado: Actor = {
  usuarioId: '00000000-0000-4000-8000-000000000002',
  nombreCompleto: 'Carolina Ríos',
  claveRol: 'auditado',
  rolBase: 'auditado',
};

const comoActor = (actor: Actor) => ({ 'x-actor-prueba': JSON.stringify(actor) });

beforeAll(async () => {
  const modulo = await Test.createTestingModule({
    controllers: [ControladorPrueba],
    providers: [
      { provide: Reloj, useClass: RelojSistema },
      { provide: APP_FILTER, useClass: FiltroExcepciones },
      { provide: APP_GUARD, useClass: GuardiaPermisos },
    ],
  }).compile();
  aplicacion = modulo.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  // Simula al módulo de autenticación: la persona llega en una cabecera solo para estas pruebas.
  aplicacion
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (peticion, _respuesta, terminar) => {
      const cabecera = peticion.headers['x-actor-prueba'];
      if (typeof cabecera === 'string') peticion.actor = JSON.parse(cabecera) as Actor;
      const sesion = peticion.headers['x-sesion-prueba'];
      if (typeof sesion === 'string') {
        const datos = JSON.parse(sesion) as {
          estado: 'activa' | 'parcial';
          reautenticadaHaceMinutos?: number;
        };
        peticion.sesion = {
          id: 'sesion-de-prueba',
          estado: datos.estado,
          auditorAdicional: false,
          tokenCsrf: 'token',
          reautenticadaEn:
            datos.reautenticadaHaceMinutos === undefined
              ? null
              : new Date(Date.now() - datos.reautenticadaHaceMinutos * 60_000),
          usuario: {
            id: jefatura.usuarioId,
            nombreUsuario: 'pvega',
            nombreCompleto: 'Paola Vega',
            correo: null,
          },
          claveRol: 'jefatura_auditoria',
          nombreRol: 'Auditoría Interna',
          rolBase: 'jefatura_auditoria',
        } satisfies SesionSolicitud;
      }
      terminar();
    });
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();
});

afterAll(async () => {
  await aplicacion.close();
});

describe('guardia de permisos (07 §3.4)', () => {
  it('permite las rutas públicas sin sesión', async () => {
    const respuesta = await aplicacion.inject({ method: 'GET', url: '/prueba/publica' });
    expect(respuesta.statusCode).toBe(200);
  });

  it('responde 401 NO_AUTENTICADO cuando no hay sesión', async () => {
    const respuesta = await aplicacion.inject({ method: 'GET', url: '/prueba/aprobar-plan' });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('NO_AUTENTICADO');
  });

  it('responde 403 PROHIBIDO cuando el rol no tiene el permiso, y 200 cuando sí', async () => {
    const denegada = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/aprobar-plan',
      headers: comoActor(auditado),
    });
    expect(denegada.statusCode).toBe(403);
    expect(denegada.json<RespuestaError>().error).toMatchObject({
      codigo: 'PROHIBIDO',
      detalles: { faltantes: ['plan.aprobar'] },
    });

    const permitida = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/aprobar-plan',
      headers: comoActor(jefatura),
    });
    expect(permitida.statusCode).toBe(200);
  });

  it('es segura por defecto: rechaza una ruta que no declara permiso', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/sin-permiso-declarado',
      headers: comoActor(jefatura),
    });
    expect(respuesta.statusCode).toBe(403);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('PROHIBIDO');
  });

  it('exige todos los permisos listados', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/varios-permisos',
      headers: comoActor(jefatura),
    });
    expect(respuesta.statusCode).toBe(200);
  });
});

describe('filtro global de excepciones (05 §2)', () => {
  it('traduce un error de negocio a 422 con detalles', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/negocio',
      headers: comoActor(jefatura),
    });
    expect(respuesta.statusCode).toBe(422);
    const cuerpo = esquemaRespuestaError.parse(respuesta.json());
    expect(cuerpo.error).toMatchObject({
      codigo: 'INFORME_NO_LISTO',
      detalles: { faltantes: ['papeles', 'reunion_cierre'] },
    });
  });

  it('traduce una violación de segregación a 403', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/segregacion',
      headers: comoActor(jefatura),
    });
    expect(respuesta.statusCode).toBe(403);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('VIOLACION_SEGREGACION');
  });

  it('un error inesperado responde 500 sin filtrar detalles internos', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/inesperado',
      headers: comoActor(jefatura),
    });
    expect(respuesta.statusCode).toBe(500);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('ERROR_INTERNO');
    expect(respuesta.body).not.toContain('12345');
  });

  it('una ruta inexistente responde 404 NO_ENCONTRADO con el formato común', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/no-existe',
      headers: comoActor(jefatura),
    });
    expect(respuesta.statusCode).toBe(404);
    expect(esquemaRespuestaError.parse(respuesta.json()).error.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('tubería de validación con Zod', () => {
  const peticionValida = { fechaPropuesta: '2027-06-30', cantidad: 2, motivo: 'Falta de recursos' };

  it('acepta un cuerpo válido', async () => {
    const respuesta = await aplicacion.inject({
      method: 'POST',
      url: '/prueba/validar',
      headers: comoActor(auditado),
      payload: peticionValida,
    });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json<{ datos: unknown }>().datos).toEqual(peticionValida);
  });

  it('responde 400 con el código de cada campo inválido', async () => {
    const respuesta = await aplicacion.inject({
      method: 'POST',
      url: '/prueba/validar',
      headers: comoActor(auditado),
      payload: { fechaPropuesta: '30/06/2027', cantidad: 0 },
    });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json<RespuestaError>().error).toMatchObject({
      codigo: 'ERROR_VALIDACION',
      campos: {
        fechaPropuesta: 'FORMATO_INVALIDO',
        cantidad: 'VALOR_MUY_BAJO',
        motivo: 'REQUERIDO',
      },
    });
  });

  it('un JSON mal formado responde 400 ERROR_VALIDACION', async () => {
    const respuesta = await aplicacion.inject({
      method: 'POST',
      url: '/prueba/validar',
      headers: { ...comoActor(auditado), 'content-type': 'application/json' },
      payload: '{ no es json',
    });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('ERROR_VALIDACION');
  });
});

describe('sesión completa, parcial y reautenticación (08 §2–3)', () => {
  const conSesion = (datos: {
    estado: 'activa' | 'parcial';
    reautenticadaHaceMinutos?: number;
  }) => ({
    'x-sesion-prueba': JSON.stringify(datos),
  });

  it('una ruta solo-autenticado deja pasar a cualquier rol con sesión completa', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/mi-sesion',
      headers: comoActor(auditado),
    });
    expect(respuesta.statusCode).toBe(200);
  });

  it('con la sesión parcial (falta el doble factor) responde 401 DOBLE_FACTOR_REQUERIDO', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/mi-sesion',
      headers: conSesion({ estado: 'parcial' }),
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('DOBLE_FACTOR_REQUERIDO');
  });

  it('una acción sensible exige haber confirmado la identidad en los últimos 10 minutos', async () => {
    const sinReautenticar = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/accion-sensible',
      headers: { ...comoActor(jefatura), ...conSesion({ estado: 'activa' }) },
    });
    expect(sinReautenticar.statusCode).toBe(403);
    expect(sinReautenticar.json<RespuestaError>().error.codigo).toBe('REAUTENTICACION_REQUERIDA');

    const vencida = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/accion-sensible',
      headers: {
        ...comoActor(jefatura),
        ...conSesion({ estado: 'activa', reautenticadaHaceMinutos: 11 }),
      },
    });
    expect(vencida.statusCode).toBe(403);

    const vigente = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/accion-sensible',
      headers: {
        ...comoActor(jefatura),
        ...conSesion({ estado: 'activa', reautenticadaHaceMinutos: 3 }),
      },
    });
    expect(vigente.statusCode).toBe(200);
  });

  it('la reautenticación no reemplaza al permiso: sin permiso sigue siendo 403 PROHIBIDO', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/prueba/accion-sensible',
      headers: {
        ...comoActor(auditado),
        ...conSesion({ estado: 'activa', reautenticadaHaceMinutos: 1 }),
      },
    });
    expect(respuesta.statusCode).toBe(403);
    expect(respuesta.json<RespuestaError>().error.codigo).toBe('PROHIBIDO');
  });
});
