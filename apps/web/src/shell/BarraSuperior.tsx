import { Boton, BotonIcono } from '@sigaud/ui';
import { LogOut, Menu } from 'lucide-react';
import { t } from '../i18n/textos';
import { Campana } from '../notificaciones/Campana';

interface PropiedadesBarraSuperior {
  cooperativa: string;
  /** Página actual, por ejemplo "Hallazgos". */
  pagina: string | undefined;
  nombreUsuario: string;
  nombreRol: string;
  alAbrirMenu: () => void;
  alSalir: () => void;
}

/** Barra superior fija: ruta, usuario y salida (06 §2). La campana muestra las notificaciones; el buscador llega con su módulo. */
export function BarraSuperior({
  cooperativa,
  pagina,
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
      <nav aria-label={t('shell.cooperativa')} className="barra-superior__ruta">
        <span>{cooperativa}</span>
        {pagina ? (
          <>
            <span aria-hidden="true"> › </span>
            <strong aria-current="page">{pagina}</strong>
          </>
        ) : null}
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
