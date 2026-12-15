import { AvisosProveedor } from '@sigaud/ui';
import { PERMISOS_POR_ROL, type ClaveRolBase, type RespuestaSesion } from '@sigaud/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { Aplicacion } from '../aplicacion';
import { establecerTokenCsrf, registrarAlExpirarSesion } from '../api/cliente';
import { SesionProveedor } from '../autenticacion/sesion';

export interface RespuestaFalsa {
  estado?: number;
  cuerpo?: unknown;
  /** Cuerpo en texto plano (por ejemplo, un flujo de eventos SSE); sustituye a `cuerpo`. */
  texto?: string;
  tipo?: string;
}

type Manejador =
  RespuestaFalsa | ((cuerpo: unknown, cabeceras: Record<string, string>) => RespuestaFalsa);

/**
 * Servidor de pruebas: responde a `fetch` según "MÉTODO /ruta". Registra las llamadas para poder
 * comprobar qué envió la interfaz. Una ruta no declarada hace fallar la prueba, así no se pasa por alto.
 */
export function instalarServidorFalso(rutas: Record<string, Manejador>) {
  const llamadas: { clave: string; cuerpo: unknown; cabeceras: Record<string, string> }[] = [];
  const fetchFalso = vi.fn((entrada: string | URL | Request, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const ruta =
      typeof entrada === 'string'
        ? entrada
        : entrada instanceof URL
          ? entrada.pathname
          : entrada.url;
    const clave = `${metodo} ${ruta}`;
    const cuerpo: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const cabeceras = (init?.headers ?? {}) as Record<string, string>;
    llamadas.push({ clave, cuerpo, cabeceras });
    // Las claves de `rutas` las escribe la propia prueba.
    // eslint-disable-next-line security/detect-object-injection
    const manejador = rutas[clave];
    // La campana vive en la barra superior de toda pantalla: sin ruta declarada, responde sin notificaciones.
    if (!manejador && clave === 'GET /api/v1/bandeja') {
      return Promise.resolve(
        new Response(JSON.stringify({ datos: [], total: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
    if (!manejador && clave === 'GET /api/v1/notificaciones') {
      return Promise.resolve(
        new Response(JSON.stringify({ datos: [], noLeidas: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
    if (!manejador) return Promise.reject(new Error(`Petición no prevista en la prueba: ${clave}`));
    const respuesta = typeof manejador === 'function' ? manejador(cuerpo, cabeceras) : manejador;
    const estado = respuesta.estado ?? 200;
    return Promise.resolve(
      new Response(
        estado === 204 ? null : (respuesta.texto ?? JSON.stringify(respuesta.cuerpo ?? {})),
        {
          status: estado,
          headers: { 'Content-Type': respuesta.tipo ?? 'application/json' },
        },
      ),
    );
  });
  vi.stubGlobal('fetch', fetchFalso);
  return { llamadas, fetchFalso };
}

export function errorApi(estado: number, codigo: string): RespuestaFalsa {
  return { estado, cuerpo: { error: { codigo, mensaje: codigo } } };
}

/** Sesión de ejemplo con los permisos reales del rol base (la API los entrega igual). */
export function sesionDe(rol: ClaveRolBase, nombreCompleto = 'Persona de Prueba'): RespuestaSesion {
  return {
    usuario: { id: `usuario-${rol}`, nombreUsuario: rol, nombreCompleto, correo: null },
    rol,
    nombreRol: `Rol ${rol}`,
    // eslint-disable-next-line security/detect-object-injection -- el rol es un valor tipado de la prueba
    permisos: [...PERMISOS_POR_ROL[rol]].sort(),
    tokenCsrf: 'token-csrf-de-prueba',
    organizacion: {
      nombre: 'COAC Horizonte Andino Ltda.',
      nombreCorto: 'Horizonte Andino',
      siglaEnteControl: 'SEPS',
      tieneLogo: false,
    },
    dobleFactor: { activo: false, requerido: false },
  };
}

export function respuestaSesion(sesion: RespuestaSesion): RespuestaFalsa {
  return { cuerpo: { datos: sesion } };
}

/** Dibuja la aplicación completa en una ruta, con los mismos proveedores que `principal.tsx`. */
export function renderizarAplicacion(ruta: string) {
  const clienteConsultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={clienteConsultas}>
      <AvisosProveedor>
        <MemoryRouter initialEntries={[ruta]}>
          <SesionProveedor>
            <Aplicacion />
          </SesionProveedor>
        </MemoryRouter>
      </AvisosProveedor>
    </QueryClientProvider>,
  );
}

/** Deja el cliente de la API y el navegador de pruebas como nuevos. */
export function reiniciarEntorno(): void {
  establecerTokenCsrf(undefined);
  registrarAlExpirarSesion(undefined);
  vi.unstubAllGlobals();
  try {
    localStorage.clear();
  } catch {
    // jsdom siempre trae localStorage; esto solo evita un fallo en entornos sin él.
  }
}
