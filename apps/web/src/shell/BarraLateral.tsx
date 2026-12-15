import { Sugerencia } from '@sigaud/ui';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { NavLink } from 'react-router';
import { useBandeja } from '../bandeja/api';
import { pendientesDe, seccionDelMenu } from '../bandeja/seccion';
import { t } from '../i18n/textos';
import type { ElementoNavegacion } from './navegacion';

interface PropiedadesBarraLateral {
  /** Nombre de la cooperativa (de la configuración, nunca fijo en el código). */
  marca: string;
  /** Si la cooperativa tiene logo guardado: se muestra en lugar de la letra «S». */
  tieneLogo?: boolean;
  elementos: readonly ElementoNavegacion[];
  plegada: boolean;
  alAlternarPlegado: () => void;
}

/** Barra lateral fija y plegable a solo íconos (06 §2). */
export function BarraLateral({
  marca,
  tieneLogo = false,
  elementos,
  plegada,
  alAlternarPlegado,
}: PropiedadesBarraLateral) {
  const items = useBandeja().data?.datos ?? [];
  return (
    <aside className="barra-lateral">
      <div className="barra-lateral__marca">
        {tieneLogo ? (
          <img
            className="barra-lateral__logotipo barra-lateral__logotipo--imagen"
            src="/api/v1/configuracion/organizacion/logo"
            alt=""
          />
        ) : (
          <span className="barra-lateral__logotipo" aria-hidden="true">
            S
          </span>
        )}
        <span className="barra-lateral__texto">{marca}</span>
      </div>

      <nav aria-label={t('shell.barraLateral')} className="barra-lateral__navegacion">
        <ul>
          {elementos.map((elemento) => {
            const Icono = elemento.icono;
            const texto = t(`navegacion.${elemento.clave}`);
            // Cada pantalla lleva el contador de lo que espera su acción (ADR-056); con la barra plegada también va en el nombre.
            const seccion = seccionDelMenu(elemento.clave);
            const pendientes = seccion ? pendientesDe(items, seccion).length : 0;
            const conContador = pendientes > 0;
            const nombre = [
              texto,
              conContador ? t('bandeja.contador', { cantidad: pendientes }) : null,
              elemento.proximamente ? t('shell.proximamente') : null,
            ]
              .filter(Boolean)
              .join(', ');
            const enlace = (
              <NavLink
                to={elemento.ruta}
                className="barra-lateral__enlace"
                aria-label={plegada || conContador || elemento.proximamente ? nombre : undefined}
                {...(elemento.proximamente ? { 'data-proximamente': t('shell.pronto') } : {})}
              >
                <Icono size={18} aria-hidden="true" />
                <span className="barra-lateral__texto">{texto}</span>
                {conContador ? (
                  <span className="barra-lateral__contador" aria-hidden="true">
                    {pendientes > 99 ? '99+' : pendientes}
                  </span>
                ) : null}
              </NavLink>
            );
            return (
              <li key={elemento.clave}>
                {plegada ? <Sugerencia texto={texto}>{enlace}</Sugerencia> : enlace}
              </li>
            );
          })}
        </ul>
      </nav>

      <button
        type="button"
        className="barra-lateral__plegar"
        onClick={alAlternarPlegado}
        aria-expanded={!plegada}
      >
        {plegada ? (
          <ChevronsRight size={18} aria-hidden="true" />
        ) : (
          <ChevronsLeft size={18} aria-hidden="true" />
        )}
        <span className="barra-lateral__texto">
          {plegada ? t('shell.desplegarMenu') : t('shell.plegarMenu')}
        </span>
      </button>
    </aside>
  );
}
