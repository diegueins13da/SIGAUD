import { esquemaEventoProgreso, type EventoProgreso } from '@sigaud/shared';
import { solicitar } from '../api/cliente';

const BASE = '/instalacion';
const CABECERA_TOKEN = 'X-Token-Instalacion';

/** Llama a una ruta del asistente con el token de instalación (05 §4.1). */
export function llamarAsistente<T>(
  metodo: 'GET' | 'POST',
  ruta: string,
  token: string,
  cuerpo?: unknown,
): Promise<T> {
  return solicitar<T>(metodo, `${BASE}${ruta}`, {
    ...(cuerpo !== undefined ? { cuerpo } : {}),
    cabeceras: { [CABECERA_TOKEN]: token },
    sinAvisoDeExpiracion: true,
  });
}

/** Lee el avance de la instalación de la base de datos (SSE). Termina cuando el servidor cierra el flujo. */
export async function escucharProgreso(
  token: string,
  alEvento: (evento: EventoProgreso) => void,
  senal: AbortSignal,
): Promise<void> {
  // `EventSource` no permite enviar cabeceras, y el token va en una: por eso se lee el flujo con `fetch`.
  const respuesta = await fetch(`${BASE}/progreso`, {
    headers: { [CABECERA_TOKEN]: token, Accept: 'text/event-stream' },
    signal: senal,
  });
  if (!respuesta.ok || !respuesta.body)
    throw new Error(`Progreso no disponible (${String(respuesta.status)})`);

  const lector = respuesta.body.getReader();
  const decodificador = new TextDecoder();
  let pendiente = '';
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return;
    pendiente += decodificador.decode(value, { stream: true });
    const bloques = pendiente.split('\n\n');
    pendiente = bloques.pop() ?? '';
    for (const bloque of bloques) {
      const linea = bloque.split('\n').find((candidata) => candidata.startsWith('data: '));
      if (!linea) continue;
      const evento = esquemaEventoProgreso.safeParse(JSON.parse(linea.slice('data: '.length)));
      if (evento.success) alEvento(evento.data);
    }
  }
}

/** Espera sin bloquear la interfaz; se usa entre reintentos. */
export function esperar(milisegundos: number): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, milisegundos));
}

const CLAVE_ALMACEN = 'sigaud.token-instalacion';

/** El token se recuerda solo mientras la pestaña está abierta, para no pedirlo si se recarga a mitad. */
export function leerTokenGuardado(): string {
  try {
    return sessionStorage.getItem(CLAVE_ALMACEN) ?? '';
  } catch {
    return '';
  }
}

export function guardarToken(token: string | undefined): void {
  try {
    if (token) sessionStorage.setItem(CLAVE_ALMACEN, token);
    else sessionStorage.removeItem(CLAVE_ALMACEN);
  } catch {
    // Sin almacenamiento de sesión: el token solo vive en memoria.
  }
}
