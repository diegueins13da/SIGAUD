import { Boton, CampoTexto } from '@sigaud/ui';
import { CheckCircle2, KeyRound, MailQuestion } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { solicitar } from '../api/cliente';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';

/**
 * Pide el enlace para cambiar la contraseña (RF-04). La respuesta es siempre la misma, exista o no la cuenta, para no
 * revelar quién tiene usuario en el sistema (08 §1).
 */
export function PaginaOlvidoContrasena() {
  const [identificador, setIdentificador] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  async function enviar(): Promise<void> {
    if (identificador.trim().length < 3) return;
    setEnviando(true);
    setError(undefined);
    try {
      await solicitar('POST', '/api/v1/autenticacion/contrasena/olvido', {
        cuerpo: { identificador: identificador.trim() },
        sinAvisoDeExpiracion: true,
      });
      setEnviado(true);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="ingreso">
      <section className="ingreso__panel" aria-labelledby="olvido-titulo">
        <h1 id="olvido-titulo" className="ingreso__marca">
          <MailQuestion size={24} aria-hidden="true" /> {t('contrasena.olvido.titulo')}
        </h1>
        {enviado ? (
          <p className="ingreso__aviso" role="status">
            <CheckCircle2 size={16} aria-hidden="true" /> {t('contrasena.olvido.enviado')}
          </p>
        ) : (
          <form
            onSubmit={(evento) => {
              evento.preventDefault();
              void enviar();
            }}
          >
            <p className="ingreso__subtitulo">{t('contrasena.olvido.descripcion')}</p>
            <CampoTexto
              etiqueta={t('contrasena.olvido.identificador')}
              autoComplete="username"
              value={identificador}
              error={error}
              onChange={(e) => {
                setIdentificador(e.target.value);
              }}
            />
            <Boton type="submit" cargando={enviando}>
              {t('contrasena.olvido.enviar')}
            </Boton>
          </form>
        )}
        <p>
          <Link to="/ingreso">{t('contrasena.volverAlIngreso')}</Link>
        </p>
      </section>
    </main>
  );
}

/** Define la contraseña con el enlace del correo: sirve para la primera vez y para recuperarla (RF-04, RF-100). */
export function PaginaRestablecerContrasena() {
  const [parametros] = useSearchParams();
  const token = parametros.get('token') ?? '';
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function enviar(): Promise<void> {
    if (nueva !== repetida) {
      setError(t('contrasena.restablecer.noCoinciden'));
      return;
    }
    setEnviando(true);
    setError(undefined);
    try {
      await solicitar('POST', '/api/v1/autenticacion/contrasena/restablecer', {
        cuerpo: { token, contrasenaNueva: nueva },
        sinAvisoDeExpiracion: true,
      });
      setListo(true);
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="ingreso">
      <section className="ingreso__panel" aria-labelledby="restablecer-titulo">
        <h1 id="restablecer-titulo" className="ingreso__marca">
          <KeyRound size={24} aria-hidden="true" /> {t('contrasena.restablecer.titulo')}
        </h1>
        {listo ? (
          <>
            <p className="ingreso__aviso" role="status">
              <CheckCircle2 size={16} aria-hidden="true" /> {t('contrasena.restablecer.listo')}
            </p>
            <Link className="sg-boton sg-boton--primario" to="/ingreso">
              {t('contrasena.restablecer.ingresar')}
            </Link>
          </>
        ) : token === '' ? (
          <p className="ingreso__aviso" role="alert">
            {t('contrasena.restablecer.sinEnlace')}
          </p>
        ) : (
          <form
            onSubmit={(evento) => {
              evento.preventDefault();
              void enviar();
            }}
          >
            <p className="ingreso__subtitulo">{t('contrasena.restablecer.descripcion')}</p>
            <CampoTexto
              etiqueta={t('contrasena.restablecer.nueva')}
              type="password"
              autoComplete="new-password"
              value={nueva}
              error={erroresDeCampo.contrasenaNueva}
              onChange={(e) => {
                setNueva(e.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('contrasena.restablecer.repetir')}
              type="password"
              autoComplete="new-password"
              value={repetida}
              error={error}
              onChange={(e) => {
                setRepetida(e.target.value);
              }}
            />
            <Boton type="submit" cargando={enviando}>
              {t('contrasena.restablecer.guardar')}
            </Boton>
          </form>
        )}
      </section>
    </main>
  );
}
