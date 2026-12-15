import { Esqueleto } from '@sigaud/ui';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { useSesionActiva, useSesion } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { BarraLateral } from './BarraLateral';
import { BarraSuperior } from './BarraSuperior';
import { LimiteDeErrores } from './LimiteDeErrores';
import { MigasProveedor, useMigasExtra, type Miga } from './migas';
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
  return (
    <MigasProveedor>
      <DisposicionInterna />
    </MigasProveedor>
  );
}

function DisposicionInterna() {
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

  const contenido = useRef<HTMLElement>(null);
  const primeraRuta = useRef(true);
  const marca = sesion.organizacion.nombreCorto ?? sesion.organizacion.nombre;
  const paginaActual = actual ? t(`navegacion.${actual.clave}`) : undefined;
  const extra = useMigasExtra();
  // Cooperativa › sección › (detalle…). La sección es un enlace solo si hay un detalle debajo de ella.
  const migas: Miga[] = [
    { texto: marca },
    ...(actual
      ? [
          {
            texto: t(`navegacion.${actual.clave}`),
            ...(extra.length > 0 ? { ruta: actual.ruta } : {}),
          },
        ]
      : []),
    ...extra,
  ];

  // Al cambiar de pantalla: el contenido vuelve arriba, el foco pasa a él (para el teclado y los lectores de
  // pantalla) y el título de la pestaña dice dónde está la persona. Cambiar solo los filtros no lo mueve.
  useEffect(() => {
    document.title = paginaActual
      ? t('shell.tituloDocumento', { pagina: paginaActual, cooperativa: marca })
      : marca;
    if (primeraRuta.current) {
      primeraRuta.current = false;
      return;
    }
    if (contenido.current) {
      contenido.current.scrollTop = 0;
      contenido.current.focus({ preventScroll: true });
    }
  }, [ubicacion.pathname, paginaActual, marca]);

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
        tieneLogo={sesion.organizacion.tieneLogo}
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
          migas={migas}
          nombreUsuario={sesion.usuario.nombreCompleto}
          nombreRol={sesion.nombreRol}
          alAbrirMenu={() => {
            setMenuMovilAbierto(true);
          }}
          alSalir={() => {
            void salir().then(() => navegar('/ingreso', { replace: true }));
          }}
        />
        <main id="contenido" ref={contenido} className="shell__contenido" tabIndex={-1}>
          <LimiteDeErrores key={ubicacion.pathname}>
            <Suspense fallback={<Esqueleto forma="lineas" etiqueta={t('comun.cargando')} />}>
              <Outlet />
            </Suspense>
          </LimiteDeErrores>
        </main>
      </div>
    </div>
  );
}
