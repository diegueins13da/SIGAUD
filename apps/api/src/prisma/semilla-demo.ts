import { PrismaClient } from '@prisma/client';
import { sembrarDemostracion } from './semilla/semilla.js';

/** Servidores en los que se permite cargar datos de demostración sin una confirmación explícita. */
const ANFITRIONES_LOCALES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Comando `npm run bd:sembrar:demo`. La semilla solo es para desarrollo y demostración: nunca se
 * ejecuta en producción ni sobre una base que ya tiene datos (04 §7).
 */
async function ejecutar(): Promise<void> {
  const urlBaseDatos = process.env.SIGAUD_URL_BASE_DATOS ?? process.env.URL_BASE_DATOS;
  if (!urlBaseDatos) {
    throw new Error('Defina SIGAUD_URL_BASE_DATOS (o URL_BASE_DATOS) con la base de desarrollo.');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('La semilla de demostración no se ejecuta en producción.');
  }
  const anfitrion = new URL(urlBaseDatos).hostname;
  if (!ANFITRIONES_LOCALES.has(anfitrion) && process.env.SIGAUD_FORZAR_SEMILLA !== 'si') {
    throw new Error(
      `La base apunta a "${anfitrion}", que no es local. Si es una base de pruebas, defina SIGAUD_FORZAR_SEMILLA=si.`,
    );
  }

  const prisma = new PrismaClient({ datasources: { db: { url: urlBaseDatos } } });
  try {
    if ((await prisma.organizacion.count()) > 0) {
      throw new Error(
        'La base ya tiene datos. Reinicie la base de desarrollo antes de cargar la demostración.',
      );
    }
    const resumen = await sembrarDemostracion(prisma);
    console.log(
      `Demostración cargada: ${resumen.usuarios} usuarios, ${resumen.cargos} cargos, ` +
        `${resumen.planes} planes, ${resumen.informes} informes y ${resumen.hallazgos} hallazgos.`,
    );
    console.log('Ingrese con cualquier usuario de demostración y la contraseña "demo".');
  } finally {
    await prisma.$disconnect();
  }
}

ejecutar().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
