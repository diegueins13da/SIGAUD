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
import { AlertCircle, KeyRound, Network, PlugZap, Save } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { t } from '../i18n/textos';
import { useAutenticacion, useGuardarAutenticacion, useProbarLdap } from './api-administracion';
import { ResultadoPrueba } from './ResultadoPrueba';

/**
 * Autenticación (RF-104): quién puede ingresar y cómo. Las cuentas de SIGAUD y el directorio activo (LDAP/LDAPS) se
 * habilitan y se configuran aquí; la política del doble factor y el tiempo de inactividad valen para todos. La
 * contraseña del directorio se guarda cifrada y nunca se vuelve a mostrar: dejarla vacía conserva la guardada.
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
  const { ejecutar, dialogo } = useAccionSensible();
  const [locales, setLocales] = useState(inicial.cuentasLocales);
  const [ldap, setLdap] = useState(inicial.ldap);
  const [ldapContrasena, setLdapContrasena] = useState('');
  const [usuarioPrueba, setUsuarioPrueba] = useState('');
  const [resultadoLdap, setResultadoLdap] = useState<ResultadoPruebaAdministracion | undefined>(
    undefined,
  );
  const [politica, setPolitica] = useState(inicial.politicaDobleFactor);
  const [inactividad, setInactividad] = useState(String(inicial.inactividadMinutos));
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function guardarCambios(): Promise<void> {
    setError(undefined);
    try {
      const hecho = await ejecutar(() =>
        guardar
          .mutateAsync({
            cuentasLocales: locales,
            ldap,
            politicaDobleFactor: politica,
            inactividadMinutos: Number(inactividad),
            ...(ldapContrasena !== '' ? { ldapContrasenaServicio: ldapContrasena } : {}),
          })
          .then(() => true),
      );
      if (hecho) {
        setLdapContrasena('');
        avisos.mostrar(t('autenticacion.guardado'));
      }
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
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
            error={erroresDeCampo.ldapContrasenaServicio}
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
            error={erroresDeCampo.usuarioPrueba}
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
            error={erroresDeCampo.politicaDobleFactor}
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
            error={erroresDeCampo.inactividadMinutos}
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
