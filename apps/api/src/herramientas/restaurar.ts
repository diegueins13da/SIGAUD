import { fechaDeNegocio, formatearFechaNegocio } from '../comun/fechas.js';
import { cargarConfiguracion } from '../configuracion/configuracion.js';
import { nombreBaseDeRestauracion } from '../dominio/respaldos.js';
import { restaurarRespaldo } from '../modulos/respaldos/restauracion.js';

/**
 * Restaura un respaldo de SIGAUD en una base nueva (10 §6). Uso:
 *
 *   npm run bd:restaurar -- --archivo <ruta del respaldo> [--base <nombre de la base nueva>]
 *
 * - Si el respaldo está cifrado, la frase se lee de la variable `SIGAUD_FRASE_RESPALDO` (nunca como argumento: los
 *   argumentos quedan visibles en la lista de procesos).
 * - La conexión es la del rol propietario de `sigaud.configuracion.json` (`baseDatos.urlMigraciones`) o la de la
 *   variable `SIGAUD_URL_RESTAURACION`; necesita permiso para crear bases.
 * - Nunca toca la base en uso: crea `sigaud_restauracion_<fecha>` (o el nombre indicado) y la deja lista para revisar.
 */
function argumento(nombre: string): string | undefined {
  const posicion = process.argv.indexOf(`--${nombre}`);
  return posicion >= 0 ? process.argv[posicion + 1] : undefined;
}

async function principal(): Promise<void> {
  const archivo = argumento('archivo');
  if (!archivo) {
    console.error('Falta --archivo con la ruta del respaldo (.dump o .dump.cifrado).');
    process.exitCode = 2;
    return;
  }
  const configuracion = cargarConfiguracion();
  const urlAdministracion =
    process.env.SIGAUD_URL_RESTAURACION ?? configuracion.urlRespaldos ?? configuracion.urlBaseDatos;
  if (!urlAdministracion) {
    console.error(
      'No hay con qué conectarse: defina SIGAUD_URL_RESTAURACION o configure baseDatos.urlMigraciones.',
    );
    process.exitCode = 2;
    return;
  }
  const hoy = formatearFechaNegocio(fechaDeNegocio(new Date(), configuracion.zonaHoraria));
  const nombreBase = argumento('base') ?? nombreBaseDeRestauracion(hoy);
  const frase = process.env.SIGAUD_FRASE_RESPALDO;

  console.log(`Restaurando ${archivo} en la base nueva "${nombreBase}"…`);
  const resultado = await restaurarRespaldo({
    archivo,
    ...(frase ? { frase } : {}),
    urlAdministracion,
    nombreBase,
  });
  console.log(
    `Listo: ${resultado.tablas} tablas${resultado.usuarios !== null ? `, ${resultado.usuarios} usuarios` : ''}.`,
  );
  if (resultado.advertencias) {
    console.log('Avisos de pg_restore (no impidieron la restauración):');
    console.log(resultado.advertencias);
  }
  console.log(
    `Revise los datos en "${nombreBase}". Para usarla, detenga SIGAUD, cambie baseDatos.url en ` +
      'sigaud.configuracion.json para que apunte a esa base y vuelva a iniciar el servicio.',
  );
}

principal().catch((error: unknown) => {
  console.error(`La restauración falló: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
