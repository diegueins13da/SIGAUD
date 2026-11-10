import 'reflect-metadata';
import { crearRegistro } from './comun/registro.js';
import { cargarConfiguracion } from './configuracion/configuracion.js';
import { crearAplicacion } from './crear-aplicacion.js';
import { ControlReinicio } from './modulos/instalador/control-reinicio.js';

/**
 * Punto de entrada del servicio SIGAUD. En modo instalación espera a que el asistente termine y
 * vuelve a arrancar dentro del mismo proceso, ya con la base de datos configurada (03 §8).
 */
async function iniciar(): Promise<void> {
  let primeraVez = true;
  for (;;) {
    const configuracion = cargarConfiguracion();
    const registro = crearRegistro(configuracion.nivelRegistro);
    const aplicacion = await crearAplicacion(configuracion, registro);
    // Los ganchos de cierre (señales del sistema) se registran una sola vez por proceso.
    if (primeraVez) aplicacion.enableShutdownHooks();
    primeraVez = false;
    await aplicacion.listen(configuracion.puerto, configuracion.anfitrion);
    registro.info({ modo: configuracion.modo, puerto: configuracion.puerto }, 'SIGAUD iniciado');

    if (configuracion.modo !== 'instalacion') return;
    await aplicacion.get(ControlReinicio, { strict: false }).solicitado;
    registro.info('Instalación terminada; reiniciando en modo normal');
    await aplicacion.close();
  }
}

iniciar().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
