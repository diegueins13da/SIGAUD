import type { EventoProgreso } from '@sigaud/shared';
import { Boton } from '@sigaud/ui';
import { useEffect, useState } from 'react';
import { mensajeDeError, t } from '../i18n/textos';
import { escucharProgreso, esperar } from './api';
import { MensajeError, type PropiedadesPaso } from './comun';

interface PropiedadesPasoInstalacion extends PropiedadesPaso {
  /** Vuelve a los datos de la base cuando la instalación falla. */
  alVolver: () => void;
}

/** Paso 4: muestra el avance de la preparación de la base de datos (flujo SSE de `/instalacion/progreso`). */
export function PasoInstalacion({ token, alContinuar, alVolver }: PropiedadesPasoInstalacion) {
  const [evento, setEvento] = useState<EventoProgreso | undefined>(undefined);

  useEffect(() => {
    const control = new AbortController();
    void (async () => {
      const avance: { terminado: boolean } = { terminado: false };
      // Funciones y no lecturas directas: el compilador no ve que el flujo cambia estos valores en otro momento.
      const haTerminado = (): boolean => avance.terminado;
      const fueCancelado = (): boolean => control.signal.aborted;
      // Si el flujo se corta antes del evento final se vuelve a conectar: el servidor reenvía el último avance.
      while (!haTerminado() && !fueCancelado()) {
        try {
          await escucharProgreso(
            token,
            (nuevo) => {
              setEvento(nuevo);
              avance.terminado = nuevo.terminado;
            },
            control.signal,
          );
        } catch {
          if (fueCancelado()) return;
        }
        if (!haTerminado()) await esperar(1000);
      }
    })();
    return () => {
      control.abort();
    };
  }, [token]);

  const fallo = evento?.terminado === true && evento.error !== undefined;
  const listo = evento?.terminado === true && evento.error === undefined;
  const porcentaje = evento?.porcentaje ?? 0;

  return (
    <div className="ingreso__formulario">
      <h2>{t('instalacion.instalacionBd.titulo')}</h2>
      <p>{t('instalacion.instalacionBd.descripcion')}</p>
      <progress
        className="asistente__progreso"
        max={100}
        value={porcentaje}
        aria-label={t('instalacion.instalacionBd.progreso')}
      />
      <p role="status">
        {listo ? t('instalacion.instalacionBd.listo') : (evento?.mensaje ?? t('comun.cargando'))}
        {` (${String(porcentaje)} %)`}
      </p>
      {fallo ? (
        <>
          <MensajeError
            texto={`${t('instalacion.instalacionBd.fallo')} ${mensajeDeError(evento.codigoError ?? 'ERROR_INTERNO')}`}
          />
          {evento.error ? <p className="asistente__detalle">{evento.error}</p> : null}
          <Boton variante="secundario" onClick={alVolver}>
            {t('instalacion.instalacionBd.reintentar')}
          </Boton>
        </>
      ) : null}
      {listo ? <Boton onClick={alContinuar}>{t('comun.continuar')}</Boton> : null}
    </div>
  );
}
