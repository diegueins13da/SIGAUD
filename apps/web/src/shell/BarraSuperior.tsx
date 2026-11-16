import { Boton, BotonIcono } from '@sigaud/ui';
import { ChevronRight, LogOut, Menu } from 'lucide-react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { Campana } from '../notificaciones/Campana';
import type { Miga } from './migas';

interface PropiedadesBarraSuperior {
  /** La ruta completa hasta la pantalla actual: el último tramo es donde está la persona. */
  migas: readonly Miga[];
  nombreUsuario: string;
  nombreRol: string;
  alAbrirMenu: () => void;
  alSalir: () => void;
}

/** Barra superior fija: ruta, usuario y salida (06 §2). La campana muestra las notificaciones; el buscador llega con su módulo. */
export function BarraSuperior({
  migas,
  nombreUsuario,
  nombreRol,
  alAbrirMenu,
  alSalir,
}: PropiedadesBarraSuperior) {
  return (
    <header className="barra-superior">
      <span className="barra-superior__menu">
        <BotonIcono etiqueta={t('shell.abrirMenu')} icono={<Menu />} onClick={alAbrirMenu} />
      </span>
      <nav aria-label={t('shell.rutaNavegacion')} className="barra-superior__ruta">
        <ol className="migas">
          {migas.map((miga, indice) => {
            const esUltima = indice === migas.length - 1;
            return (
              <li key={`${miga.texto}-${String(indice)}`} className="migas__tramo">
                {indice > 0 ? (
                  <ChevronRight size={14} aria-hidden="true" className="migas__separador" />
                ) : null}
                {esUltima ? (
                  <strong aria-current="page">{miga.texto}</strong>
                ) : miga.ruta ? (
                  <Link to={miga.ruta}>{miga.texto}</Link>
                ) : (
                  <span>{miga.texto}</span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <Campana />
      <div className="barra-superior__usuario" role="group" aria-label={t('shell.usuario')}>
        <span className="barra-superior__datos">
          <span className="barra-superior__nombre">{nombreUsuario}</span>
          <span className="barra-superior__rol">{nombreRol}</span>
        </span>
        <Boton variante="secundario" tamano="tabla" icono={<LogOut size={16} />} onClick={alSalir}>
          {t('comun.salir')}
        </Boton>
      </div>
    </header>
  );
}
