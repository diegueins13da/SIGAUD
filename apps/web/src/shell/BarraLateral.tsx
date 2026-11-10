import { Sugerencia } from '@sigaud/ui';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { NavLink } from 'react-router';
import { t } from '../i18n/textos';
import type { ElementoNavegacion } from './navegacion';

interface PropiedadesBarraLateral {
  /** Nombre de la cooperativa (de la configuración, nunca fijo en el código). */
  marca: string;
  elementos: readonly ElementoNavegacion[];
  plegada: boolean;
  alAlternarPlegado: () => void;
}

/** Barra lateral fija y plegable a solo íconos (06 §2). */
export function BarraLateral({
  marca,
  elementos,
  plegada,
  alAlternarPlegado,
}: PropiedadesBarraLateral) {
  return (
    <aside className="barra-lateral">
      <div className="barra-lateral__marca">
        <span className="barra-lateral__logotipo" aria-hidden="true">
          S
        </span>
        <span className="barra-lateral__texto">{marca}</span>
      </div>

      <nav aria-label={t('shell.barraLateral')} className="barra-lateral__navegacion">
        <ul>
          {elementos.map((elemento) => {
            const Icono = elemento.icono;
            const texto = t(`navegacion.${elemento.clave}`);
            const enlace = (
              <NavLink
                to={elemento.ruta}
                className="barra-lateral__enlace"
                aria-label={plegada ? texto : undefined}
              >
                <Icono size={18} aria-hidden="true" />
                <span className="barra-lateral__texto">{texto}</span>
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
