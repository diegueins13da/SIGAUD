import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { Reloj } from '../comun/reloj.js';
import { resolverConfiguracion } from '../configuracion/configuracion.js';
import { crearAplicacion } from '../crear-aplicacion.js';
import { NOMBRE_COOKIE_SESION } from '../modulos/autenticacion/sesiones.servicio.js';
import { sembrarDemostracion } from '../prisma/semilla/semilla.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from './base-datos.js';

/** Reloj controlado por la prueba: el tiempo solo avanza cuando la prueba lo indica. */
export class RelojPrueba extends Reloj {
  constructor(private actual: Date) {
    super();
  }
  ahora(): Date {
    return this.actual;
  }
  avanzarMinutos(minutos: number): void {
    this.actual = new Date(this.actual.getTime() + minutos * 60_000);
  }
  avanzarSegundos(segundos: number): void {
    this.actual = new Date(this.actual.getTime() + segundos * 1000);
  }
  avanzarDias(dias: number): void {
    this.actual = new Date(this.actual.getTime() + dias * 24 * 60 * 60_000);
  }
}

export const ORIGEN_PERMITIDO = 'https://auditoria.coac.test';

/** Forma de las respuestas de la API (05 §2). */
export interface CuerpoRespuesta {
  datos: unknown;
  pagina?: number;
  tamanoPagina?: number;
  total?: number;
  error: {
    codigo: string;
    mensaje: string;
    detalles: Record<string, unknown>;
    campos: Record<string, string>;
  };
}

/** Sesión de un navegador de prueba: la cookie y el token CSRF que recibió. */
export interface Conexion {
  cookie: string | undefined;
  tokenCsrf: string | undefined;
}

export const nuevaConexion = (): Conexion => ({ cookie: undefined, tokenCsrf: undefined });

/** Respuesta sin interpretar (descargas de archivos). */
export interface RespuestaCruda {
  estado: number;
  cabeceras: Record<string, string | string[] | number | undefined>;
  cuerpo: Buffer;
}

export interface ParteMultipart {
  readonly campo: string;
  readonly nombreArchivo: string;
  readonly contenido: Buffer | string;
}

/** Un campo de texto del formulario (sin archivo), por ejemplo el año de una importación. */
export interface CampoMultipart {
  readonly campo: string;
  readonly texto: string;
}

/** Arma un cuerpo `multipart/form-data` con archivos, para probar las subidas sin depender de otra librería. */
export function cuerpoMultipart(partes: readonly (ParteMultipart | CampoMultipart)[]): {
  payload: Buffer;
  tipoContenido: string;
} {
  const frontera = `----sigaud${Math.random().toString(16).slice(2)}`;
  const trozos: Buffer[] = [];
  for (const parte of partes) {
    if ('texto' in parte) {
      const campo = [
        `--${frontera}`,
        `Content-Disposition: form-data; name="${parte.campo}"`,
        '',
        parte.texto,
        '',
      ].join('\r\n');
      trozos.push(Buffer.from(campo));
      continue;
    }
    const cabecera = [
      `--${frontera}`,
      `Content-Disposition: form-data; name="${parte.campo}"; filename="${parte.nombreArchivo}"`,
      'Content-Type: application/octet-stream',
      '',
      '',
    ].join('\r\n');
    trozos.push(Buffer.from(cabecera), Buffer.from(parte.contenido), Buffer.from('\r\n'));
  }
  trozos.push(Buffer.from(`--${frontera}--\r\n`));
  return {
    payload: Buffer.concat(trozos),
    tipoContenido: `multipart/form-data; boundary=${frontera}`,
  };
}

export interface EntornoHttp {
  readonly baseDatos: BaseDatosPrueba;
  readonly aplicacion: NestFastifyApplication;
  readonly reloj: RelojPrueba;
  peticion(
    metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    conexion: Conexion,
    cuerpo?: object,
  ): Promise<{ estado: number; cuerpo: CuerpoRespuesta }>;
  /** Igual que `peticion`, pero entrega el cuerpo sin interpretar y permite enviar bytes (subidas y descargas). */
  peticionCruda(
    metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    conexion: Conexion,
    envio?: { payload: Buffer; tipoContenido: string },
  ): Promise<RespuestaCruda>;
  /** Inicia sesión con la contraseña de demostración y devuelve la conexión ya autenticada. */
  ingresar(nombreUsuario: string): Promise<Conexion>;
  cerrar(): Promise<void>;
}

/**
 * Entorno completo para pruebas HTTP: base temporal con la demostración, la aplicación real y un
 * reloj controlado. Se comporta como un navegador: guarda la cookie y envía el token CSRF.
 */
export async function iniciarEntornoHttp(
  reloj: RelojPrueba,
  opciones: { directorioDatos?: string } = {},
): Promise<EntornoHttp> {
  const baseDatos = await crearBaseDatosPrueba();
  await sembrarDemostracion(baseDatos.prisma, reloj.ahora());
  const configuracion = resolverConfiguracion(
    {
      SIGAUD_URL_BASE_DATOS: baseDatos.url,
      SIGAUD_CLAVE_MAESTRA: Buffer.alloc(32, 9).toString('base64'),
      SIGAUD_URL_PUBLICA: ORIGEN_PERMITIDO,
    },
    undefined,
    opciones.directorioDatos ?? '/tmp',
  );
  const aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }), reloj);
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();

  const peticion: EntornoHttp['peticion'] = async (metodo, url, conexion, cuerpo) => {
    const respuesta = await aplicacion.inject({
      method: metodo,
      url,
      headers: {
        origin: ORIGEN_PERMITIDO,
        ...(conexion.cookie ? { cookie: `${NOMBRE_COOKIE_SESION}=${conexion.cookie}` } : {}),
        ...(conexion.tokenCsrf ? { 'x-csrf-token': conexion.tokenCsrf } : {}),
      },
      ...(cuerpo ? { payload: cuerpo } : {}),
    });
    const nueva = respuesta.cookies.find((cookie) => cookie.name === NOMBRE_COOKIE_SESION);
    if (nueva) conexion.cookie = nueva.value === '' ? undefined : nueva.value;
    // Una descarga (Excel, PDF, CSV) no es JSON: solo se interpreta lo que lo es.
    const tipo = respuesta.headers['content-type'];
    const esJson = typeof tipo === 'string' && tipo.includes('json');
    const json = (esJson && respuesta.body ? JSON.parse(respuesta.body) : {}) as CuerpoRespuesta;
    const tokenCsrf = (json.datos as { tokenCsrf?: unknown } | null | undefined)?.tokenCsrf;
    if (typeof tokenCsrf === 'string') conexion.tokenCsrf = tokenCsrf;
    return { estado: respuesta.statusCode, cuerpo: json };
  };

  const peticionCruda: EntornoHttp['peticionCruda'] = async (metodo, url, conexion, envio) => {
    const respuesta = await aplicacion.inject({
      method: metodo,
      url,
      headers: {
        origin: ORIGEN_PERMITIDO,
        ...(conexion.cookie ? { cookie: `${NOMBRE_COOKIE_SESION}=${conexion.cookie}` } : {}),
        ...(conexion.tokenCsrf ? { 'x-csrf-token': conexion.tokenCsrf } : {}),
        ...(envio ? { 'content-type': envio.tipoContenido } : {}),
      },
      ...(envio ? { payload: envio.payload } : {}),
    });
    return {
      estado: respuesta.statusCode,
      cabeceras: respuesta.headers,
      cuerpo: respuesta.rawPayload,
    };
  };

  return {
    baseDatos,
    aplicacion,
    reloj,
    peticion,
    peticionCruda,
    async ingresar(nombreUsuario) {
      // El ingreso admite 10 intentos por minuto: el reloj avanza lo justo para no toparse con ese límite.
      reloj.avanzarSegundos(10);
      const conexion = nuevaConexion();
      const respuesta = await peticion('POST', '/api/v1/autenticacion/ingreso', conexion, {
        nombreUsuario,
        contrasena: 'demo',
      });
      if (respuesta.estado !== 200) {
        throw new Error(
          `No se pudo ingresar como ${nombreUsuario}: ${JSON.stringify(respuesta.cuerpo)}`,
        );
      }
      return conexion;
    },
    async cerrar() {
      await aplicacion.close();
      await baseDatos.eliminar();
    },
  };
}
