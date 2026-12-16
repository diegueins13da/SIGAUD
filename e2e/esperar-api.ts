/**
 * Espera a que la API responda a través del proxy de la interfaz antes de empezar las pruebas.
 * Sin esta espera, el primer ingreso puede llegar mientras la API todavía arranca (502).
 */
export default async function esperarApi(): Promise<void> {
  const url = `http://localhost:${process.env.SIGAUD_PUERTO_WEB ?? '5180'}/salud`;
  const limite = Date.now() + 120_000;
  while (Date.now() < limite) {
    try {
      const respuesta = await fetch(url);
      if (respuesta.ok) return;
    } catch {
      // Todavía no responde: se vuelve a intentar.
    }
    await new Promise((resolver) => setTimeout(resolver, 1000));
  }
  throw new Error(`La API no respondió en ${url} a tiempo.`);
}
