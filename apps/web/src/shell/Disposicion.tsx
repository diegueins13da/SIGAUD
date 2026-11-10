import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { useSesionActiva, useSesion } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { BarraLateral } from './BarraLateral';
import { BarraSuperior } from './BarraSuperior';
import { elementosVisibles } from './navegacion';

/** La preferencia de plegado se recuerda por usuario en este navegador (06 §2). */
function claveAlmacenamiento(usuarioId: string): string {
  return `sigaud.barra-plegada.${usuarioId}`;
}

function leerPlegada(usuarioId: string): boolean {
  try {
    return localStorage.getItem(claveAlmacenamiento(usuarioId)) === 'si';
  } catch {
    return false;
  }
}

function guardarPlegada(usuarioId: string, plegada: boolean): void {
  try {
    localStorage.setItem(claveAlmacenamiento(usuarioId), plegada ? 'si' : 'no');
  } catch {
    // Sin almacenamiento (modo privado): la preferencia solo dura mientras la página está abierta.
  }
}

/**
 * Estructura de pantalla de la aplicación (06 §2): barra lateral y superior fijas, y solo el
 * contenido se desplaza. En el celular la barra lateral es un menú desplegable.
 */
export function Disposicion() {
  const sesion = useSesionActiva();
  const { salir } = useSesion();
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const [plegada, setPlegada] = useState(() => leerPlegada(sesion.usuario.id));
  // El menú del celular recuerda en qué página se abrió: al navegar a otra queda cerrado solo.
  const [menuAbiertoEn, setMenuAbiertoEn] = useState<string | undefined>(undefined);
  const menuMovilAbierto = menuAbiertoEn === ubicacion.pathname;
  const setMenuMovilAbierto = (abierto: boolean): void => {
    setMenuAbiertoEn(abierto ? ubicacion.pathname : undefined);
  };

  const elementos = elementosVisibles(sesion.permisos);
  const actual = elementos.find((elemento) => ubicacion.pathname.startsWith(elemento.ruta));

  useEffect(() => {
    if (!menuMovilAbierto) return;
    const alPulsar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape') setMenuAbiertoEn(undefined);
    };
    document.addEventListener('keydown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alPulsar);
    };
  }, [menuMovilAbierto]);

  const marca = sesion.organizacion.nombreCorto ?? sesion.organizacion.nombre;
  const clases = [
    'shell',
    plegada ? 'shell--plegada' : '',
    menuMovilAbierto ? 'shell--menu-abierto' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={clases}>
      <a className="shell__saltar" href="#contenido">
        {t('comun.saltarAlContenido')}
      </a>
      <BarraLateral
        marca={marca}
        elementos={elementos}
        plegada={plegada}
        alAlternarPlegado={() => {
          const nueva = !plegada;
          setPlegada(nueva);
          guardarPlegada(sesion.usuario.id, nueva);
        }}
      />
      {menuMovilAbierto ? (
        <button
          type="button"
          className="shell__cortina"
          aria-label={t('comun.cerrar')}
          onClick={() => {
            setMenuMovilAbierto(false);
          }}
        />
      ) : null}
      <div className="shell__principal">
        <BarraSuperior
          cooperativa={marca}
          pagina={actual ? t(`navegacion.${actual.clave}`) : undefined}
          nombreUsuario={sesion.usuario.nombreCompleto}
          nombreRol={sesion.nombreRol}
          alAbrirMenu={() => {
            setMenuMovilAbierto(true);
          }}
          alSalir={() => {
            void salir().then(() => navegar('/ingreso', { replace: true }));
          }}
        />
        <main id="contenido" className="shell__contenido" tabIndex={-1}>
          <Suspense
            fallback={
              <p role="status" className="pantalla-carga">
                {t('comun.cargando')}
              </p>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
