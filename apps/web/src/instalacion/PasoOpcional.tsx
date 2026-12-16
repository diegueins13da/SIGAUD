import {
  esquemaNasInstalacion,
  esquemaSmtpInstalacion,
  type EntradaOpcionalInstalacion,
  type RespuestaOpcional,
} from '@sigaud/shared';
import { Boton, CampoTexto, CasillaVerificacion } from '@sigaud/ui';
import { useState } from 'react';
import { t } from '../i18n/textos';
import { llamarAsistente } from './api';
import { MensajeError, type PropiedadesPaso } from './comun';
import { camposDeFallo, erroresPorCampo, textoDeFallo } from '../api/mensajes';

const SMTP_INICIAL = {
  servidor: '',
  puerto: '587',
  tls: false,
  usuario: '',
  contrasena: '',
  remitente: '',
  correoPrueba: '',
};

/** Paso 8 (opcional): se prueba el correo y la carpeta de evidencias; solo lo que funciona se guardará. */
export function PasoOpcional({ token, alContinuar }: PropiedadesPaso) {
  const [conSmtp, setConSmtp] = useState(false);
  const [conNas, setConNas] = useState(false);
  const [smtp, setSmtp] = useState(SMTP_INICIAL);
  const [raiz, setRaiz] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const [resultado, setResultado] = useState<RespuestaOpcional | undefined>(undefined);
  const [probando, setProbando] = useState(false);

  const cambiarSmtp = (campo: keyof typeof SMTP_INICIAL, valor: string | boolean): void => {
    setSmtp((anterior) => ({ ...anterior, [campo]: valor }));
  };

  /** Arma la entrada solo con lo que la persona decidió configurar; `undefined` si hay datos inválidos. */
  function armarEntrada(): EntradaOpcionalInstalacion | undefined {
    const entrada: EntradaOpcionalInstalacion = {};
    if (conSmtp) {
      const analizado = esquemaSmtpInstalacion.safeParse({
        servidor: smtp.servidor,
        puerto: Number(smtp.puerto),
        tls: smtp.tls,
        remitente: smtp.remitente,
        ...(smtp.usuario !== '' ? { usuario: smtp.usuario } : {}),
        ...(smtp.contrasena !== '' ? { contrasena: smtp.contrasena } : {}),
        ...(smtp.correoPrueba !== '' ? { correoPrueba: smtp.correoPrueba } : {}),
      });
      if (!analizado.success) {
        setErroresDeCampo(erroresPorCampo(analizado.error.issues));
        return undefined;
      }
      entrada.smtp = analizado.data;
    }
    if (conNas) {
      const analizado = esquemaNasInstalacion.safeParse({ raiz });
      if (!analizado.success) {
        setErroresDeCampo(erroresPorCampo(analizado.error.issues));
        return undefined;
      }
      entrada.nas = analizado.data;
    }
    return entrada;
  }

  async function probar(
    entrada: EntradaOpcionalInstalacion,
  ): Promise<RespuestaOpcional | undefined> {
    setError(undefined);
    setProbando(true);
    try {
      const respuesta = await llamarAsistente<RespuestaOpcional>(
        'POST',
        '/opcional',
        token,
        entrada,
      );
      setResultado(respuesta);
      return respuesta;
    } catch (fallo) {
      // El servidor puede devolver el campo con su ruta (smtp.servidor): se muestra junto al campo correspondiente.
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(
        Object.fromEntries(
          Object.entries(campos).map(([ruta, mensaje]) => [ruta.split('.').pop() ?? ruta, mensaje]),
        ),
      );
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
      return undefined;
    } finally {
      setProbando(false);
    }
  }

  async function probarYContinuar(): Promise<void> {
    setErroresDeCampo({});
    const entrada = armarEntrada();
    if (!entrada) {
      setError(t('errores.ERROR_VALIDACION'));
      return;
    }
    const respuesta = await probar(entrada);
    // Si todo lo probado funciona se sigue solo; si algo falló se muestra para corregirlo u omitirlo.
    if (respuesta && (respuesta.smtp?.ok ?? true) && (respuesta.nas?.ok ?? true)) alContinuar();
  }

  async function omitir(): Promise<void> {
    if (await probar({})) alContinuar();
  }

  const mostrarResultado = (
    nombre: string,
    prueba: { ok: boolean; mensaje: string } | undefined,
  ) =>
    prueba ? (
      <p role="status" className={prueba.ok ? 'asistente__ok' : 'ingreso__error'}>
        {nombre}:{' '}
        {prueba.ok
          ? t('instalacion.opcional.resultadoOk', { mensaje: prueba.mensaje })
          : t('instalacion.opcional.resultadoFallo', { mensaje: prueba.mensaje })}
      </p>
    ) : null;

  return (
    <div className="ingreso__formulario">
      <h2>{t('instalacion.opcional.titulo')}</h2>
      <p>{t('instalacion.opcional.descripcion')}</p>

      <fieldset className="asistente__grupo">
        <legend>{t('instalacion.opcional.smtp')}</legend>
        <CasillaVerificacion
          etiqueta={t('instalacion.opcional.smtp')}
          checked={conSmtp}
          onChange={(evento) => {
            setConSmtp(evento.target.checked);
          }}
        />
        {conSmtp ? (
          <>
            <div className="asistente__fila">
              <CampoTexto
                etiqueta={t('instalacion.opcional.smtpServidor')}
                error={erroresDeCampo.servidor}
                value={smtp.servidor}
                onChange={(evento) => {
                  cambiarSmtp('servidor', evento.target.value);
                }}
              />
              <CampoTexto
                etiqueta={t('instalacion.opcional.smtpPuerto')}
                type="number"
                error={erroresDeCampo.puerto}
                value={smtp.puerto}
                onChange={(evento) => {
                  cambiarSmtp('puerto', evento.target.value);
                }}
              />
            </div>
            <CasillaVerificacion
              etiqueta={t('instalacion.opcional.smtpTls')}
              checked={smtp.tls}
              onChange={(evento) => {
                cambiarSmtp('tls', evento.target.checked);
              }}
            />
            <div className="asistente__fila">
              <CampoTexto
                etiqueta={t('instalacion.opcional.smtpUsuario')}
                autoComplete="off"
                error={erroresDeCampo.usuario}
                value={smtp.usuario}
                onChange={(evento) => {
                  cambiarSmtp('usuario', evento.target.value);
                }}
              />
              <CampoTexto
                etiqueta={t('instalacion.opcional.smtpContrasena')}
                type="password"
                autoComplete="new-password"
                error={erroresDeCampo.contrasena}
                value={smtp.contrasena}
                onChange={(evento) => {
                  cambiarSmtp('contrasena', evento.target.value);
                }}
              />
            </div>
            <CampoTexto
              etiqueta={t('instalacion.opcional.smtpRemitente')}
              ayuda={t('instalacion.opcional.smtpRemitenteAyuda')}
              error={erroresDeCampo.remitente}
              value={smtp.remitente}
              onChange={(evento) => {
                cambiarSmtp('remitente', evento.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('instalacion.opcional.smtpCorreoPrueba')}
              type="email"
              error={erroresDeCampo.correoPrueba}
              value={smtp.correoPrueba}
              onChange={(evento) => {
                cambiarSmtp('correoPrueba', evento.target.value);
              }}
            />
          </>
        ) : null}
      </fieldset>

      <fieldset className="asistente__grupo">
        <legend>{t('instalacion.opcional.nas')}</legend>
        <CasillaVerificacion
          etiqueta={t('instalacion.opcional.nas')}
          checked={conNas}
          onChange={(evento) => {
            setConNas(evento.target.checked);
          }}
        />
        {conNas ? (
          <CampoTexto
            etiqueta={t('instalacion.opcional.nasRaiz')}
            ayuda={t('instalacion.opcional.nasAyuda')}
            error={erroresDeCampo.raiz}
            value={raiz}
            onChange={(evento) => {
              setRaiz(evento.target.value);
            }}
          />
        ) : null}
      </fieldset>

      <MensajeError texto={error} />
      {mostrarResultado(t('instalacion.opcional.smtp'), resultado?.smtp)}
      {mostrarResultado(t('instalacion.opcional.nas'), resultado?.nas)}

      <div className="asistente__acciones">
        <Boton
          variante="secundario"
          disabled={probando}
          onClick={() => {
            void omitir();
          }}
        >
          {t('instalacion.opcional.omitir')}
        </Boton>
        <Boton
          cargando={probando}
          disabled={!conSmtp && !conNas}
          onClick={() => {
            void probarYContinuar();
          }}
        >
          {t('instalacion.opcional.probar')}
        </Boton>
        {resultado && (!(resultado.smtp?.ok ?? true) || !(resultado.nas?.ok ?? true)) ? (
          <Boton variante="secundario" onClick={alContinuar}>
            {t('instalacion.opcional.continuar')}
          </Boton>
        ) : null}
      </div>
    </div>
  );
}
