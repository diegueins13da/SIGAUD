import type { RespuestaSmtp, ResultadoPruebaAdministracion } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoTexto,
  CasillaVerificacion,
  EstadoVacio,
  Esqueleto,
  Tarjeta,
  useAvisos,
} from '@sigaud/ui';
import { AlertCircle, Mail, Save, Send } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { t } from '../i18n/textos';
import { useGuardarSmtp, useProbarSmtp, useSmtp } from './api-administracion';
import { ResultadoPrueba } from './ResultadoPrueba';

/**
 * Correo saliente (RF-102): servidor SMTP, usuario y remitente. La contraseña no se muestra nunca: si ya hay una
 * guardada, dejar el campo vacío la conserva. Se puede probar la conexión, y enviar un correo de prueba, antes de guardar.
 */
export default function PaginaCorreo() {
  const consulta = useSmtp();
  return (
    <>
      <CabeceraPagina titulo={t('correo.titulo')} subtitulo={t('correo.subtitulo')} />
      {consulta.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('correo.error')} />
      ) : null}
      {consulta.data ? <FormularioCorreo inicial={consulta.data} /> : null}
    </>
  );
}

function FormularioCorreo({ inicial }: { inicial: RespuestaSmtp }) {
  const avisos = useAvisos();
  const guardar = useGuardarSmtp();
  const probar = useProbarSmtp();
  const { ejecutar, dialogo } = useAccionSensible();
  const [servidor, setServidor] = useState(inicial.servidor);
  const [puerto, setPuerto] = useState(String(inicial.puerto));
  const [tls, setTls] = useState(inicial.tls);
  const [usuario, setUsuario] = useState(inicial.usuario ?? '');
  const [contrasena, setContrasena] = useState('');
  const [remitente, setRemitente] = useState(inicial.remitente);
  const [correoPrueba, setCorreoPrueba] = useState('');
  const [resultado, setResultado] = useState<ResultadoPruebaAdministracion | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  const cuerpo = () => ({
    servidor,
    puerto: Number(puerto),
    tls,
    remitente,
    usuario: usuario.trim() === '' ? null : usuario.trim(),
    ...(contrasena !== '' ? { contrasena } : {}),
  });

  async function guardarCambios(): Promise<void> {
    setError(undefined);
    try {
      const hecho = await ejecutar(() => guardar.mutateAsync(cuerpo()).then(() => true));
      if (!hecho) return;
      setContrasena('');
      avisos.mostrar(t('correo.guardado'));
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  async function probarConexion(): Promise<void> {
    setError(undefined);
    setResultado(undefined);
    try {
      setResultado(
        await probar.mutateAsync({
          ...cuerpo(),
          ...(correoPrueba.trim() !== '' ? { correoPrueba: correoPrueba.trim() } : {}),
        }),
      );
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Tarjeta titulo={t('correo.servidor')}>
      {!inicial.configurado ? (
        <p className="configuracion__ayuda">{t('correo.sinConfigurar')}</p>
      ) : null}
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('correo.campos.servidor')}
          ayuda={t('correo.campos.servidorAyuda')}
          value={servidor}
          error={erroresDeCampo.servidor}
          onChange={(e) => {
            setServidor(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('correo.campos.puerto')}
          type="number"
          value={puerto}
          error={erroresDeCampo.puerto}
          onChange={(e) => {
            setPuerto(e.target.value);
          }}
        />
        <CasillaVerificacion
          etiqueta={t('correo.campos.tls')}
          ayuda={t('correo.campos.tlsAyuda')}
          checked={tls}
          onChange={(e) => {
            setTls(e.target.checked);
          }}
        />
        <CampoTexto
          etiqueta={t('correo.campos.usuario')}
          ayuda={t('correo.campos.usuarioAyuda')}
          autoComplete="off"
          value={usuario}
          error={erroresDeCampo.usuario}
          onChange={(e) => {
            setUsuario(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('correo.campos.contrasena')}
          {...(inicial.tieneContrasena ? { ayuda: t('correo.campos.contrasenaGuardada') } : {})}
          type="password"
          autoComplete="new-password"
          value={contrasena}
          error={erroresDeCampo.contrasena}
          onChange={(e) => {
            setContrasena(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('correo.campos.remitente')}
          ayuda={t('correo.campos.remitenteAyuda')}
          value={remitente}
          error={erroresDeCampo.remitente}
          onChange={(e) => {
            setRemitente(e.target.value);
          }}
        />
      </div>
      {error ? (
        <p className="configuracion__ayuda" role="alert">
          {error}
        </p>
      ) : null}
      <ResultadoPrueba resultado={resultado} />
      <div className="configuracion__acciones configuracion__acciones--pie">
        <CampoTexto
          etiqueta={t('correo.campos.correoPrueba')}
          ayuda={t('correo.campos.correoPruebaAyuda')}
          type="email"
          value={correoPrueba}
          error={erroresDeCampo.correoPrueba}
          onChange={(e) => {
            setCorreoPrueba(e.target.value);
          }}
        />
        <Boton
          variante="secundario"
          icono={correoPrueba ? <Send size={16} /> : <Mail size={16} />}
          cargando={probar.isPending}
          onClick={() => {
            void probarConexion();
          }}
        >
          {correoPrueba ? t('correo.enviarPrueba') : t('correo.probar')}
        </Boton>
        <Boton
          icono={<Save size={16} />}
          cargando={guardar.isPending}
          onClick={() => {
            void guardarCambios();
          }}
        >
          {t('correo.guardar')}
        </Boton>
      </div>
      {dialogo}
    </Tarjeta>
  );
}
