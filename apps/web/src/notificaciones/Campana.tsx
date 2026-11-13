import type { RespuestaNotificacion } from '@sigaud/shared';
import { Boton } from '@sigaud/ui';
import { Bell } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { t } from '../i18n/textos';
import { useMarcarLeida, useMarcarTodasLeidas, useNotificaciones } from './api';

const formatoFechaHora = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Más de 99 sin leer se muestra como «99+» para que el globo no crezca. */
const textoDelGlobo = (cantidad: number): string => (cantidad > 99 ? '99+' : String(cantidad));

/**
 * La campana de la barra superior (RF-72, 06 §2): muestra cuántas notificaciones siguen sin leer y abre la
 * lista. Es un panel no modal: se cierra con Escape, al hacer clic fuera o al elegir una notificación.
 */
export function Campana() {
  const [abierta, setAbierta] = useState(false);
  const identificador = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const navegar = useNavigate();
  const consulta = useNotificaciones();
  const marcarLeida = useMarcarLeida();
  const marcarTodas = useMarcarTodasLeidas();
  const noLeidas = consulta.data?.noLeidas ?? 0;
  const notificaciones = consulta.data?.datos ?? [];

  useEffect(() => {
    if (!abierta) return;
    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      setAbierta(false);
      boton.current?.focus();
    };
    const alHacerClic = (evento: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(evento.target as Node)) {
        setAbierta(false);
      }
    };
    document.addEventListener('keydown', alPulsar);
    document.addEventListener('mousedown', alHacerClic);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      document.removeEventListener('mousedown', alHacerClic);
    };
  }, [abierta]);

  const abrir = (notificacion: RespuestaNotificacion) => {
    if (!notificacion.leida) marcarLeida.mutate(notificacion.id);
    setAbierta(false);
    if (notificacion.enlace) void navegar(notificacion.enlace);
  };

  const etiqueta =
    noLeidas === 0
      ? t('notificaciones.etiqueta')
      : t('notificaciones.etiquetaConCantidad', { cantidad: noLeidas });

  return (
    <div className="campana" ref={contenedor}>
      <button
        ref={boton}
        type="button"
        className="campana__boton"
        aria-label={etiqueta}
        aria-expanded={abierta}
        aria-controls={identificador}
        onClick={() => {
          setAbierta((valor) => !valor);
        }}
      >
        <Bell size={18} aria-hidden="true" />
        {noLeidas > 0 ? (
          <span className="campana__globo" aria-hidden="true">
            {textoDelGlobo(noLeidas)}
          </span>
        ) : null}
      </button>
      {abierta ? (
        <section
          id={identificador}
          className="campana__panel"
          aria-label={t('notificaciones.titulo')}
        >
          <div className="campana__cabecera">
            <h2>{t('notificaciones.titulo')}</h2>
            <Boton
              variante="secundario"
              tamano="tabla"
              disabled={noLeidas === 0 || marcarTodas.isPending}
              onClick={() => {
                marcarTodas.mutate();
              }}
            >
              {t('notificaciones.marcarTodas')}
            </Boton>
          </div>
          {consulta.isError ? (
            <p className="campana__vacio" role="alert">
              {t('notificaciones.error')}
            </p>
          ) : notificaciones.length === 0 ? (
            <p className="campana__vacio">{t('notificaciones.vacio')}</p>
          ) : (
            <ul className="campana__lista">
              {notificaciones.map((notificacion) => (
                <li key={notificacion.id}>
                  <button
                    type="button"
                    className={`campana__item${notificacion.leida ? '' : ' campana__item--nueva'}`}
                    onClick={() => {
                      abrir(notificacion);
                    }}
                  >
                    <span className="campana__item-titulo">
                      {notificacion.leida ? null : (
                        <>
                          <span className="campana__sin-leer">
                            {t('notificaciones.nueva')}
                          </span>{' '}
                        </>
                      )}
                      {notificacion.titulo}
                    </span>
                    {notificacion.cuerpo ? (
                      <span className="campana__item-cuerpo">{notificacion.cuerpo}</span>
                    ) : null}
                    <time className="campana__item-fecha" dateTime={notificacion.creadaEn}>
                      {formatoFechaHora.format(new Date(notificacion.creadaEn))}
                    </time>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
