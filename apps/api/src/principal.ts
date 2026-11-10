import 'reflect-metadata';
import { crearRegistro } from './comun/registro.js';
import { cargarConfiguracion } from './configuracion/configuracion.js';
import { crearAplicacion } from './crear-aplicacion.js';

/** Punto de entrada del servicio SIGAUD. */
async function iniciar(): Promise<void> {
  const configuracion = cargarConfiguracion();
  const registro = crearRegistro(configuracion.nivelRegistro);
  const aplicacion = await crearAplicacion(configuracion, registro);
  aplicacion.enableShutdownHooks();
  await aplicacion.listen(configuracion.puerto, configuracion.anfitrion);
  registro.info({ modo: configuracion.modo, puerto: configuracion.puerto }, 'SIGAUD iniciado');
}

iniciar().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
