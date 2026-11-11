/**
 * Cliente de la API (05 §1). Habla con el mismo origen de la página: en desarrollo Vite reenvía
 * `/api` al servicio, y en producción el propio servicio entrega la interfaz. La cookie de sesión
 * es `HttpOnly`, así que el navegador la envía sola; aquí solo se agrega el token CSRF.
 */

export class ErrorApi extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
    readonly estado: number,
    readonly campos?: Readonly<Record<string, string>>,
    readonly detalles?: Readonly<Record<string, unknown>>,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

let tokenCsrf: string | undefined;
let alExpirarSesion: (() => void) | undefined;

/** Guarda el token CSRF de la sesión actual; `undefined` al salir. */
export function establecerTokenCsrf(token: string | undefined): void {
  tokenCsrf = token;
}

/** Registra qué hacer cuando una petición descubre que la sesión terminó (inactividad o cierre remoto). */
export function registrarAlExpirarSesion(accion: (() => void) | undefined): void {
  alExpirarSesion = accion;
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface CuerpoError {
  error?: {
    codigo?: string;
    mensaje?: string;
    campos?: Record<string, string>;
    detalles?: Record<string, unknown>;
  };
}

interface OpcionesSolicitud {
  cuerpo?: unknown;
  /** Archivos a subir (*multipart*); el navegador arma la cabecera con su frontera. */
  formulario?: FormData;
  /** Rutas de ingreso: un 401 no significa que la sesión haya expirado. */
  sinAvisoDeExpiracion?: boolean;
  /** Cabeceras adicionales, por ejemplo el token de instalación. */
  cabeceras?: Readonly<Record<string, string>>;
  /** Devuelve el cuerpo completo (`datos`, `pagina`, `total`…) en lugar de solo `datos`: listas paginadas. */
  cuerpoCompleto?: boolean;
}

/** Hace una petición y devuelve el contenido de `datos`; lanza `ErrorApi` con el código estable del error. */
export async function solicitar<T>(
  metodo: Metodo,
  ruta: string,
  opciones: OpcionesSolicitud = {},
): Promise<T> {
  const cabeceras: Record<string, string> = {
    Accept: 'application/json',
    ...opciones.cabeceras,
  };
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  if (tokenCsrf && metodo !== 'GET') cabeceras['X-CSRF-Token'] = tokenCsrf;

  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      headers: cabeceras,
      credentials: 'same-origin',
      ...(opciones.cuerpo !== undefined ? { body: JSON.stringify(opciones.cuerpo) } : {}),
      ...(opciones.formulario ? { body: opciones.formulario } : {}),
    });
  } catch {
    throw new ErrorApi('SIN_CONEXION', 'No se pudo conectar con el servidor', 0);
  }

  if (respuesta.status === 204) return undefined as T;
  const texto = await respuesta.text();
  const contenido: unknown = texto === '' ? {} : JSON.parse(texto);

  if (!respuesta.ok) {
    const { error } = contenido as CuerpoError;
    const codigo = error?.codigo ?? 'ERROR_INTERNO';
    if (codigo === 'NO_AUTENTICADO' && !opciones.sinAvisoDeExpiracion) alExpirarSesion?.();
    throw new ErrorApi(
      codigo,
      error?.mensaje ?? respuesta.statusText,
      respuesta.status,
      error?.campos,
      error?.detalles,
    );
  }

  if (opciones.cuerpoCompleto) return contenido as T;
  const datos = (contenido as { datos?: unknown }).datos;
  // El ingreso y el doble factor entregan un token CSRF nuevo (rota la sesión).
  if (typeof datos === 'object' && datos !== null && 'tokenCsrf' in datos) {
    const nuevo = datos.tokenCsrf;
    if (typeof nuevo === 'string') tokenCsrf = nuevo;
  }
  return datos as T;
}
