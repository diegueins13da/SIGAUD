import { esquemaFinalizarInstalacion } from '@sigaud/shared';
import { Boton, CampoTexto } from '@sigaud/ui';
import { useState, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { esperar, guardarToken, llamarAsistente } from './api';
import { MensajeError, textoDeFallo, type PropiedadesPaso } from './comun';

type Fase = 'formulario' | 'reiniciando' | 'listo' | 'tarda';

const INTENTOS_MAXIMOS = 60;

/** Pregunta a `/salud` si el servicio ya volvió a arrancar en modo normal. */
async function estaEnModoNormal(): Promise<boolean> {
  try {
    const respuesta = await fetch('/salud', { headers: { Accept: 'application/json' } });
    if (!respuesta.ok) return false;
    const cuerpo = (await respuesta.json()) as { modo?: unknown };
    return cuerpo.modo === 'normal';
  } catch {
    // El servicio está reiniciando: no responde mientras tanto.
    return false;
  }
}

/** Paso 9: dirección pública, cierre de la instalación y espera del reinicio en modo normal. */
export function PasoListo({ token }: Pick<PropiedadesPaso, 'token'>) {
  const [urlPublica, setUrlPublica] = useState(() => window.location.origin);
  const [fase, setFase] = useState<Fase>('formulario');
  const [error, setError] = useState<string | undefined>(undefined);
  const [errorUrl, setErrorUrl] = useState<string | undefined>(undefined);
  const [enviando, setEnviando] = useState(false);

  async function finalizar(evento: SyntheticEvent): Promise<void> {
    evento.preventDefault();
    setError(undefined);
    const analizado = esquemaFinalizarInstalacion.safeParse({ urlPublica: urlPublica.trim() });
    if (!analizado.success) {
      setErrorUrl(t('instalacion.listo.urlPublicaAyuda'));
      return;
    }
    setErrorUrl(undefined);
    setEnviando(true);
    try {
      await llamarAsistente('POST', '/finalizar', token, analizado.data);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
      setEnviando(false);
      return;
    }
    guardarToken(undefined);
    setFase('reiniciando');
    for (let intento = 0; intento < INTENTOS_MAXIMOS; intento++) {
      await esperar(1000);
      if (await estaEnModoNormal()) {
        setFase('listo');
        return;
      }
    }
    setFase('tarda');
  }

  if (fase === 'reiniciando') {
    return (
      <div className="ingreso__formulario">
        <h2>{t('instalacion.listo.titulo')}</h2>
        <p role="status">{t('instalacion.listo.reiniciando')}</p>
      </div>
    );
  }
  if (fase === 'listo' || fase === 'tarda') {
    return (
      <div className="ingreso__formulario">
        <h2>{t('instalacion.listo.titulo')}</h2>
        <p role="status">
          {fase === 'listo' ? t('instalacion.listo.reiniciado') : t('instalacion.listo.tardaMucho')}
        </p>
        <Link className="sg-boton sg-boton--primario asistente__enlace" to="/ingreso">
          {t('instalacion.listo.ingresar')}
        </Link>
      </div>
    );
  }

  return (
    <form className="ingreso__formulario" noValidate onSubmit={(evento) => void finalizar(evento)}>
      <h2>{t('instalacion.listo.titulo')}</h2>
      <p>{t('instalacion.listo.descripcion')}</p>
      <CampoTexto
        etiqueta={t('instalacion.listo.urlPublica')}
        ayuda={t('instalacion.listo.urlPublicaAyuda')}
        type="url"
        value={urlPublica}
        error={errorUrl}
        onChange={(evento) => {
          setUrlPublica(evento.target.value);
        }}
      />
      <MensajeError texto={error} />
      <Boton type="submit" cargando={enviando}>
        {t('instalacion.listo.finalizar')}
      </Boton>
    </form>
  );
}
