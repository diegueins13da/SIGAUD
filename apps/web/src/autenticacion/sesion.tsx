import { useQueryClient } from '@tanstack/react-query';
import type { EntradaIngreso, RespuestaSesion } from '@sigaud/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ErrorApi, establecerTokenCsrf, registrarAlExpirarSesion, solicitar } from '../api/cliente';

/**
 * - `cargando`: todavía se consulta si hay una sesión.
 * - `anonima`: no hay sesión.
 * - `parcial`: la contraseña fue correcta pero falta el doble factor (solo puede completarlo).
 * - `activa`: sesión completa.
 */
export type EstadoSesion = 'cargando' | 'anonima' | 'parcial' | 'activa';

export interface ResultadoIngreso {
  requiereDobleFactor: boolean;
  requiereInscripcion: boolean;
}

export interface InscripcionDobleFactor {
  secreto: string;
  uriOtpauth: string;
}

interface ContextoSesion {
  estado: EstadoSesion;
  sesion: RespuestaSesion | undefined;
  /** La sesión anterior terminó (inactividad o cierre remoto): la pantalla de ingreso lo explica. */
  sesionExpirada: boolean;
  ingresar: (entrada: EntradaIngreso) => Promise<ResultadoIngreso>;
  verificarDobleFactor: (codigo: string) => Promise<void>;
  inscribirDobleFactor: () => Promise<InscripcionDobleFactor>;
  /** Activa el doble factor y devuelve los códigos de recuperación, que se muestran una sola vez. */
  confirmarDobleFactor: (codigo: string) => Promise<string[]>;
  /** Vuelve a consultar la sesión; se usa al terminar el doble factor para entrar a la aplicación. */
  completarIngreso: () => Promise<void>;
  salir: () => Promise<void>;
}

const Contexto = createContext<ContextoSesion | undefined>(undefined);

const RUTA = '/api/v1/autenticacion';

/**
 * Marca de la pestaña: hubo una sesión activa. Si al recargar la página la API dice que no hay sesión,
 * la sesión terminó (cierre remoto, inactividad) y la pantalla de ingreso lo explica.
 */
const CLAVE_SESION_ACTIVA = 'sigaud.sesionActiva';

function marcarSesionActiva(activa: boolean): void {
  if (activa) sessionStorage.setItem(CLAVE_SESION_ACTIVA, '1');
  else sessionStorage.removeItem(CLAVE_SESION_ACTIVA);
}

interface ResultadoConsulta {
  estado: EstadoSesion;
  sesion: RespuestaSesion | undefined;
}

/** Pregunta a la API si hay una sesión y de qué tipo; no cambia el estado de la pantalla. */
async function consultarSesion(): Promise<ResultadoConsulta> {
  try {
    const sesion = await solicitar<RespuestaSesion>('GET', `${RUTA}/sesion`, {
      sinAvisoDeExpiracion: true,
    });
    return { estado: 'activa', sesion };
  } catch (error) {
    const parcial = error instanceof ErrorApi && error.codigo === 'DOBLE_FACTOR_REQUERIDO';
    const token = parcial ? error.detalles?.tokenCsrf : undefined;
    if (typeof token === 'string') establecerTokenCsrf(token);
    return { estado: parcial ? 'parcial' : 'anonima', sesion: undefined };
  }
}

export function SesionProveedor({ children }: { children: ReactNode }) {
  const clienteConsultas = useQueryClient();
  const [estado, setEstado] = useState<EstadoSesion>('cargando');
  const [sesion, setSesion] = useState<RespuestaSesion | undefined>(undefined);
  const [sesionExpirada, setSesionExpirada] = useState(false);

  /** Aplica el resultado de consultar la sesión al estado de la pantalla. */
  const aplicar = useCallback((resultado: ResultadoConsulta): void => {
    if (resultado.sesion) establecerTokenCsrf(resultado.sesion.tokenCsrf);
    marcarSesionActiva(resultado.estado === 'activa');
    setSesion(resultado.sesion);
    setEstado(resultado.estado);
  }, []);

  const consultar = useCallback(async (): Promise<void> => {
    aplicar(await consultarSesion());
  }, [aplicar]);

  useEffect(() => {
    let vigente = true;
    void consultarSesion().then((resultado) => {
      if (!vigente) return;
      const habiaSesion = sessionStorage.getItem(CLAVE_SESION_ACTIVA) === '1';
      if (habiaSesion && resultado.estado === 'anonima') setSesionExpirada(true);
      aplicar(resultado);
    });
    return () => {
      vigente = false;
    };
  }, [aplicar]);

  // Si cualquier petición descubre que la sesión terminó, se vuelve al ingreso explicando por qué.
  useEffect(() => {
    registrarAlExpirarSesion(() => {
      establecerTokenCsrf(undefined);
      marcarSesionActiva(false);
      clienteConsultas.clear();
      setSesion(undefined);
      setSesionExpirada(true);
      setEstado('anonima');
    });
    return () => {
      registrarAlExpirarSesion(undefined);
    };
  }, [clienteConsultas]);

  const ingresar = useCallback(
    async (entrada: EntradaIngreso): Promise<ResultadoIngreso> => {
      const resultado = await solicitar<ResultadoIngreso>('POST', `${RUTA}/ingreso`, {
        cuerpo: entrada,
        sinAvisoDeExpiracion: true,
      });
      setSesionExpirada(false);
      if (resultado.requiereDobleFactor || resultado.requiereInscripcion) setEstado('parcial');
      else await consultar();
      return resultado;
    },
    [consultar],
  );

  const verificarDobleFactor = useCallback(
    async (codigo: string): Promise<void> => {
      await solicitar('POST', `${RUTA}/doble-factor/verificar`, {
        cuerpo: { codigo },
        sinAvisoDeExpiracion: true,
      });
      await consultar();
    },
    [consultar],
  );

  const inscribirDobleFactor = useCallback(
    () =>
      solicitar<InscripcionDobleFactor>('POST', `${RUTA}/doble-factor/inscribir`, {
        sinAvisoDeExpiracion: true,
      }),
    [],
  );

  const confirmarDobleFactor = useCallback(async (codigo: string): Promise<string[]> => {
    const datos = await solicitar<{ codigosRecuperacion: string[] }>(
      'POST',
      `${RUTA}/doble-factor/confirmar`,
      { cuerpo: { codigo }, sinAvisoDeExpiracion: true },
    );
    return datos.codigosRecuperacion;
  }, []);

  const salir = useCallback(async (): Promise<void> => {
    try {
      await solicitar('POST', `${RUTA}/salida`, { sinAvisoDeExpiracion: true });
    } finally {
      establecerTokenCsrf(undefined);
      marcarSesionActiva(false);
      clienteConsultas.clear();
      setSesion(undefined);
      setSesionExpirada(false);
      setEstado('anonima');
    }
  }, [clienteConsultas]);

  const valor = useMemo<ContextoSesion>(
    () => ({
      estado,
      sesion,
      sesionExpirada,
      ingresar,
      verificarDobleFactor,
      inscribirDobleFactor,
      confirmarDobleFactor,
      completarIngreso: consultar,
      salir,
    }),
    [
      estado,
      sesion,
      sesionExpirada,
      ingresar,
      verificarDobleFactor,
      inscribirDobleFactor,
      confirmarDobleFactor,
      consultar,
      salir,
    ],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ContextoSesion {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('useSesion debe usarse dentro de SesionProveedor');
  return contexto;
}

/** La sesión completa; solo puede llamarse en pantallas que `RutaProtegida` ya validó. */
export function useSesionActiva(): RespuestaSesion {
  const { sesion } = useSesion();
  if (!sesion) throw new Error('No hay una sesión activa');
  return sesion;
}
