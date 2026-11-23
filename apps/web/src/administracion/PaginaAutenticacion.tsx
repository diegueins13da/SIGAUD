import type { RespuestaAutenticacion, ResultadoPruebaAdministracion } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  CampoTexto,
  CasillaVerificacion,
  EstadoVacio,
  Esqueleto,
  Tarjeta,
  useAvisos,
} from '@sigaud/ui';
import { AlertCircle, Cloud, KeyRound, Network, PlugZap, Save } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { t } from '../i18n/textos';
import {
  useAutenticacion,
  useGuardarAutenticacion,
  useProbarEntra,
  useProbarLdap,
} from './api-administracion';
import { ResultadoPrueba } from './ResultadoPrueba';

/**
 * Autenticación (RF-104): quién puede ingresar y cómo. Las cuentas de SIGAUD, el directorio activo (LDAP/LDAPS) y
 * Microsoft Entra ID se habilitan y se configuran aquí; la política del doble factor y el tiempo de inactividad valen
 * para todos. Los secretos se guardan cifrados y nunca se vuelven a mostrar: dejarlos vacíos conserva los guardados.
 */
export default function PaginaAutenticacion() {
  const consulta = useAutenticacion();
  return (
    <>
      <CabeceraPagina titulo={t('autenticacion.titulo')} subtitulo={t('autenticacion.subtitulo')} />
      {consulta.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('autenticacion.error')} />
      ) : null}
      {consulta.data ? <Formulario inicial={consulta.data} /> : null}
    </>
  );
}

function Formulario({ inicial }: { inicial: RespuestaAutenticacion }) {
  const avisos = useAvisos();
  const guardar = useGuardarAutenticacion();
  const probarLdap = useProbarLdap();
  const probarEntra = useProbarEntra();
  const { ejecutar, dialogo } = useAccionSensible();
  const [locales, setLocales] = useState(inicial.cuentasLocales);
  const [ldap, setLdap] = useState(inicial.ldap);
  const [ldapContrasena, setLdapContrasena] = useState('');
  const [usuarioPrueba, setUsuarioPrueba] = useState('');
  const [resultadoLdap, setResultadoLdap] = useState<ResultadoPruebaAdministracion | undefined>(
    undefined,
  );
  const [entra, setEntra] = useState(inicial.entra);
  const [entraSecreto, setEntraSecreto] = useState('');
  const [resultadoEntra, setResultadoEntra] = useState<ResultadoPruebaAdministracion | undefined>(
    undefined,
  );
  const [politica, setPolitica] = useState(inicial.politicaDobleFactor);
  const [inactividad, setInactividad] = useState(String(inicial.inactividadMinutos));
  const [error, setError] = useState<string | undefined>(undefined);

  async function guardarCambios(): Promise<void> {
    setError(undefined);
    try {
      const hecho = await ejecutar(() =>
        guardar
          .mutateAsync({
            cuentasLocales: locales,
            ldap,
            entra,
            politicaDobleFactor: politica,
            inactividadMinutos: Number(inactividad),
            ...(ldapContrasena !== '' ? { ldapContrasenaServicio: ldapContrasena } : {}),
            ...(entraSecreto !== '' ? { entraSecretoCliente: entraSecreto } : {}),
          })
          .then(() => true),
      );
      if (hecho) {
        setLdapContrasena('');
        setEntraSecreto('');
        avisos.mostrar(t('autenticacion.guardado'));
      }
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  async function probarDirectorio(): Promise<void> {
    setResultadoLdap(undefined);
    try {
      setResultadoLdap(
        await probarLdap.mutateAsync({
          ldap,
          ...(ldapContrasena !== '' ? { contrasenaServicio: ldapContrasena } : {}),
          ...(usuarioPrueba.trim() !== '' ? { usuarioPrueba: usuarioPrueba.trim() } : {}),
        }),
      );
    } catch (fallo) {
      setResultadoLdap({ ok: false, mensaje: textoDeFallo(fallo) });
    }
  }

  async function probarMicrosoft(): Promise<void> {
    setResultadoEntra(undefined);
    try {
      setResultadoEntra(
        await probarEntra.mutateAsync({ tenantId: entra.tenantId, clientId: entra.clientId }),
      );
    } catch (fallo) {
      setResultadoEntra({ ok: false, mensaje: textoDeFallo(fallo) });
    }
  }

  return (
    <>
      <Tarjeta titulo={t('autenticacion.metodos')}>
        <ul className="autenticacion__metodos">
          <li>
            <KeyRound size={20} aria-hidden="true" />
            <CasillaVerificacion
              etiqueta={t('autenticacion.locales')}
              ayuda={t('autenticacion.localesAyuda')}
              checked={locales}
              onChange={(e) => {
                setLocales(e.target.checked);
              }}
            />
          </li>
        </ul>
      </Tarjeta>

      <Tarjeta titulo={t('autenticacion.ldap')}>
        <p className="configuracion__ayuda">
          <Network size={16} aria-hidden="true" /> {t('autenticacion.ldapAyuda')}
        </p>
        <div className="configuracion__campos">
          <CasillaVerificacion
            etiqueta={t('autenticacion.ldapForm.habilitar')}
            checked={ldap.habilitado}
            onChange={(e) => {
              setLdap({ ...ldap, habilitado: e.target.checked });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.ldapForm.url')}
            ayuda={t('autenticacion.ldapForm.urlAyuda')}
            value={ldap.url}
            onChange={(e) => {
              setLdap({ ...ldap, url: e.target.value });
            }}
          />
          <CasillaVerificacion
            etiqueta={t('autenticacion.ldapForm.starttls')}
            ayuda={t('autenticacion.ldapForm.starttlsAyuda')}
            checked={ldap.starttls}
            onChange={(e) => {
              setLdap({ ...ldap, starttls: e.target.checked });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.ldapForm.base')}
            ayuda={t('autenticacion.ldapForm.baseAyuda')}
            value={ldap.baseBusqueda}
            onChange={(e) => {
              setLdap({ ...ldap, baseBusqueda: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.ldapForm.filtro')}
            ayuda={t('autenticacion.ldapForm.filtroAyuda')}
            value={ldap.filtroUsuario}
            onChange={(e) => {
              setLdap({ ...ldap, filtroUsuario: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.ldapForm.cuenta')}
            ayuda={t('autenticacion.ldapForm.cuentaAyuda')}
            autoComplete="off"
            value={ldap.cuentaServicioDn}
            onChange={(e) => {
              setLdap({ ...ldap, cuentaServicioDn: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.ldapForm.contrasena')}
            {...(inicial.ldapTieneContrasena
              ? { ayuda: t('autenticacion.ldapForm.contrasenaGuardada') }
              : {})}
            type="password"
            autoComplete="new-password"
            value={ldapContrasena}
            onChange={(e) => {
              setLdapContrasena(e.target.value);
            }}
          />
          <CasillaVerificacion
            etiqueta={t('autenticacion.ldapForm.certificado')}
            ayuda={t('autenticacion.ldapForm.certificadoAyuda')}
            checked={ldap.verificarCertificado}
            onChange={(e) => {
              setLdap({ ...ldap, verificarCertificado: e.target.checked });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.ldapForm.usuarioPrueba')}
            ayuda={t('autenticacion.ldapForm.usuarioPruebaAyuda')}
            value={usuarioPrueba}
            onChange={(e) => {
              setUsuarioPrueba(e.target.value);
            }}
          />
        </div>
        <ResultadoPrueba resultado={resultadoLdap} />
        <div className="configuracion__acciones configuracion__acciones--pie">
          <Boton
            variante="secundario"
            icono={<PlugZap size={16} />}
            cargando={probarLdap.isPending}
            onClick={() => {
              void probarDirectorio();
            }}
          >
            {t('autenticacion.ldapForm.probar')}
          </Boton>
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('autenticacion.entra')}>
        <p className="configuracion__ayuda">
          <Cloud size={16} aria-hidden="true" /> {t('autenticacion.entraAyuda')}
        </p>
        <div className="configuracion__campos">
          <CasillaVerificacion
            etiqueta={t('autenticacion.entraForm.habilitar')}
            checked={entra.habilitado}
            onChange={(e) => {
              setEntra({ ...entra, habilitado: e.target.checked });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.entraForm.tenant')}
            ayuda={t('autenticacion.entraForm.tenantAyuda')}
            value={entra.tenantId}
            onChange={(e) => {
              setEntra({ ...entra, tenantId: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.entraForm.cliente')}
            value={entra.clientId}
            onChange={(e) => {
              setEntra({ ...entra, clientId: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.entraForm.secreto')}
            {...(inicial.entraTieneSecreto
              ? { ayuda: t('autenticacion.entraForm.secretoGuardado') }
              : {})}
            type="password"
            autoComplete="new-password"
            value={entraSecreto}
            onChange={(e) => {
              setEntraSecreto(e.target.value);
            }}
          />
        </div>
        <p className="configuracion__ayuda">{t('autenticacion.entraForm.rol')}</p>
        <ResultadoPrueba resultado={resultadoEntra} />
        <div className="configuracion__acciones configuracion__acciones--pie">
          <Boton
            variante="secundario"
            icono={<PlugZap size={16} />}
            cargando={probarEntra.isPending}
            disabled={entra.tenantId === '' || entra.clientId === ''}
            onClick={() => {
              void probarMicrosoft();
            }}
          >
            {t('autenticacion.entraForm.probar')}
          </Boton>
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('autenticacion.seguridad')}>
        <div className="configuracion__campos">
          <CampoSeleccion
            etiqueta={t('autenticacion.politicaDoble')}
            ayuda={t('autenticacion.politicaDobleAyuda')}
            opciones={[
              {
                valor: 'roles_auditoria_y_administrador',
                etiqueta: t('autenticacion.politicas.roles_auditoria_y_administrador'),
              },
              { valor: 'todos', etiqueta: t('autenticacion.politicas.todos') },
              { valor: 'opcional', etiqueta: t('autenticacion.politicas.opcional') },
            ]}
            value={politica}
            onChange={(e) => {
              setPolitica(e.target.value as typeof politica);
            }}
          />
          <CampoTexto
            etiqueta={t('autenticacion.inactividad')}
            ayuda={t('autenticacion.inactividadAyuda')}
            type="number"
            min={5}
            max={480}
            value={inactividad}
            onChange={(e) => {
              setInactividad(e.target.value);
            }}
          />
        </div>
        {error ? (
          <p className="configuracion__ayuda" role="alert">
            {error}
          </p>
        ) : null}
        <div className="configuracion__acciones configuracion__acciones--pie">
          <Boton
            icono={<Save size={16} />}
            cargando={guardar.isPending}
            onClick={() => {
              void guardarCambios();
            }}
          >
            {t('autenticacion.guardar')}
          </Boton>
        </div>
      </Tarjeta>
      {dialogo}
    </>
  );
}
