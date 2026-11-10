import { Boton, CampoTexto } from '@sigaud/ui';
import { useState, type SyntheticEvent } from 'react';
import { t } from '../i18n/textos';
import { llamarAsistente } from './api';
import { MensajeError, textoDeFallo } from './comun';

interface PropiedadesPasoBienvenida {
  /** Recibe el token ya comprobado contra el servidor. */
  alValidar: (token: string) => void;
}

/** Paso 1: el token de instalación se valida contra el servidor antes de continuar (08 §8). */
export function PasoBienvenida({ alValidar }: PropiedadesPasoBienvenida) {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [validando, setValidando] = useState(false);

  async function validar(evento: SyntheticEvent): Promise<void> {
    evento.preventDefault();
    setError(undefined);
    setValidando(true);
    try {
      const limpio = token.trim();
      await llamarAsistente('GET', '/requisitos', limpio);
      alValidar(limpio);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    } finally {
      setValidando(false);
    }
  }

  return (
    <form className="ingreso__formulario" noValidate onSubmit={(evento) => void validar(evento)}>
      <h2>{t('instalacion.bienvenida.titulo')}</h2>
      <p>{t('instalacion.bienvenida.descripcion')}</p>
      <CampoTexto
        etiqueta={t('instalacion.bienvenida.token')}
        ayuda={t('instalacion.bienvenida.tokenAyuda')}
        autoComplete="off"
        spellCheck={false}
        value={token}
        onChange={(evento) => {
          setToken(evento.target.value);
        }}
      />
      <MensajeError texto={error} />
      <Boton type="submit" cargando={validando} disabled={token.trim() === ''}>
        {t('instalacion.bienvenida.validar')}
      </Boton>
    </form>
  );
}
