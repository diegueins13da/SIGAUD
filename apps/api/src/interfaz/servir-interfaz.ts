import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';

/** Dónde buscar la interfaz compilada: lo configurado y, en el repositorio, `apps/web/dist`. */
function candidatos(configurado: string | undefined): string[] {
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  return [configurado ?? '', path.resolve(aqui, '../../../web/dist')].filter((ruta) => ruta !== '');
}

/** Devuelve la carpeta de la interfaz si tiene un `index.html`; `undefined` si no está compilada. */
export function localizarDirectorioInterfaz(configurado: string | undefined): string | undefined {
  // Las rutas salen de la configuración del servicio y del propio paquete, no de datos del usuario.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  return candidatos(configurado).find((ruta) => existsSync(path.join(ruta, 'index.html')));
}

/** Prefijos que pertenecen a la API: un error ahí es un 404 de la API, nunca la pantalla de la interfaz. */
const PREFIJOS_DE_API = ['/api/', '/instalacion/'];

/** `true` si la ruta es de la API o pide un archivo (tiene extensión) que no existe. */
export function esRutaQueNoEsDeLaInterfaz(ruta: string): boolean {
  return (
    ruta === '/api' ||
    PREFIJOS_DE_API.some((prefijo) => ruta.startsWith(prefijo)) ||
    /\.[a-z0-9]+$/i.test(ruta)
  );
}

/**
 * Entrega la interfaz compilada desde el mismo servicio (03 §1): los archivos de `assets/` (con
 * nombre por contenido) se guardan un año en la caché del navegador; `index.html` nunca, para que
 * una actualización se vea al recargar. Cualquier otra dirección sin extensión devuelve `index.html`
 * y el enrutador de React decide la pantalla.
 */
export async function servirInterfaz(
  aplicacion: NestFastifyApplication,
  directorio: string,
): Promise<void> {
  await aplicacion.register(fastifyStatic, {
    root: directorio,
    prefix: '/',
    wildcard: false,
    index: false,
    setHeaders: (respuesta, rutaArchivo) => {
      const inmutable = rutaArchivo.includes(`${path.sep}assets${path.sep}`);
      respuesta.header(
        'Cache-Control',
        inmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });

  aplicacion
    .getHttpAdapter()
    .getInstance()
    .get('/*', (peticion, respuesta) => {
      const ruta = peticion.url.split('?')[0] ?? '/';
      if (esRutaQueNoEsDeLaInterfaz(ruta)) {
        return respuesta.status(404).send({
          error: { codigo: 'NO_ENCONTRADO', mensaje: 'El recurso no existe' },
        });
      }
      return respuesta.header('Cache-Control', 'no-cache').sendFile('index.html');
    });
}
