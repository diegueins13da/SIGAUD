import type { ConfiguracionAutenticacion } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  CampoTexto,
  CasillaVerificacion,
  EstadoVacio,
  Esqueleto,
  Pildora,
  Tarjeta,
  useAvisos,
} from '@sigaud/ui';
import { AlertCircle, Cloud, KeyRound, Network, Save } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { t } from '../i18n/textos';
import { useAutenticacion, useGuardarAutenticacion } from './api-administracion';

/**
 * Autenticación (RF-104): quién puede ingresar y cómo. Las cuentas locales, la política del doble factor y el tiempo
 * de inactividad se configuran aquí; el directorio activo (LDAP) y Entra ID llegan con T-205 y T-206.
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

function Formulario({ inicial }: { inicial: ConfiguracionAutenticacion }) {
  const avisos = useAvisos();
  const guardar = useGuardarAutenticacion();
  const { ejecutar, dialogo } = useAccionSensible();
  const [locales, setLocales] = useState(inicial.cuentasLocales);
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
            ldap: inicial.ldap,
            entra: inicial.entra,
            politicaDobleFactor: politica,
            inactividadMinutos: Number(inactividad),
          })
          .then(() => true),
      );
      if (hecho) avisos.mostrar(t('autenticacion.guardado'));
    } catch (fallo) {
      setError(textoDeFallo(fallo));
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
          <li className="autenticacion__metodo--pronto">
            <Network size={20} aria-hidden="true" />
            <div>
              <strong>{t('autenticacion.ldap')}</strong>
              <p>{t('autenticacion.ldapAyuda')}</p>
            </div>
            <Pildora tono="neutro">{t('autenticacion.proximamente')}</Pildora>
          </li>
          <li className="autenticacion__metodo--pronto">
            <Cloud size={20} aria-hidden="true" />
            <div>
              <strong>{t('autenticacion.entra')}</strong>
              <p>{t('autenticacion.entraAyuda')}</p>
            </div>
            <Pildora tono="neutro">{t('autenticacion.proximamente')}</Pildora>
          </li>
        </ul>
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
              setPolitica(e.target.value as ConfiguracionAutenticacion['politicaDobleFactor']);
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
