import { zodResolver } from '@hookform/resolvers/zod';
import {
  esquemaConexionBaseDatos,
  type EntradaAplicarBaseDatos,
  type RespuestaPruebaBaseDatos,
} from '@sigaud/shared';
import { Boton, CampoSeleccion, CampoTexto, CasillaVerificacion, Pildora } from '@sigaud/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { llamarAsistente } from './api';
import { MensajeError, textoDeFallo, type PropiedadesPaso } from './comun';

/** Paso 3: se prueba la conexión (sin cambiar nada) y solo entonces se permite instalar. */
export function PasoBaseDatos({ token, alContinuar }: PropiedadesPaso) {
  const [resultado, setResultado] = useState<RespuestaPruebaBaseDatos | undefined>(undefined);
  const [crearRoles, setCrearRoles] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresServidor, setErroresServidor] = useState<Record<string, string>>({});
  const [instalando, setInstalando] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(esquemaConexionBaseDatos),
    defaultValues: {
      servidor: 'localhost',
      puerto: 5432,
      baseDatos: 'sigaud',
      usuario: 'postgres',
      contrasena: '',
      ssl: 'no' as const,
    },
  });

  const probar = handleSubmit(async (conexion) => {
    setError(undefined);
    setErroresServidor({});
    setResultado(undefined);
    try {
      const respuesta = await llamarAsistente<RespuestaPruebaBaseDatos>(
        'POST',
        '/base-datos/probar',
        token,
        conexion,
      );
      setResultado(respuesta);
      // Sin permiso para crear roles, la opción no tiene sentido y se desmarca.
      setCrearRoles(respuesta.puedeCrearRoles === true);
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresServidor(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  });

  async function instalar(): Promise<void> {
    setError(undefined);
    setInstalando(true);
    try {
      const entrada: Pick<EntradaAplicarBaseDatos, 'conexion' | 'crearRoles'> = {
        conexion: esquemaConexionBaseDatos.parse(getValues()),
        crearRoles: crearRoles && resultado?.puedeCrearRoles === true,
      };
      await llamarAsistente('POST', '/base-datos/aplicar', token, entrada);
      alContinuar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresServidor(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    } finally {
      setInstalando(false);
    }
  }

  const puedeInstalar = resultado?.conectado === true && resultado.versionSoportada !== false;

  return (
    <form className="ingreso__formulario" noValidate onSubmit={(evento) => void probar(evento)}>
      <h2>{t('instalacion.baseDatos.titulo')}</h2>
      <p>{t('instalacion.baseDatos.descripcion')}</p>

      <div className="asistente__fila">
        <CampoTexto
          etiqueta={t('instalacion.baseDatos.servidor')}
          error={errors.servidor ? t('ingreso.campoObligatorio') : erroresServidor.servidor}
          {...register('servidor')}
        />
        <CampoTexto
          etiqueta={t('instalacion.baseDatos.puerto')}
          type="number"
          inputMode="numeric"
          error={errors.puerto ? t('ingreso.campoObligatorio') : erroresServidor.puerto}
          {...register('puerto', { valueAsNumber: true })}
        />
      </div>
      <CampoTexto
        etiqueta={t('instalacion.baseDatos.nombre')}
        ayuda={t('instalacion.baseDatos.nombreAyuda')}
        error={
          errors.baseDatos ? t('instalacion.baseDatos.nombreAyuda') : erroresServidor.baseDatos
        }
        {...register('baseDatos')}
      />
      <div className="asistente__fila">
        <CampoTexto
          etiqueta={t('instalacion.baseDatos.usuario')}
          autoComplete="off"
          error={errors.usuario ? t('ingreso.campoObligatorio') : erroresServidor.usuario}
          {...register('usuario')}
        />
        <CampoTexto
          etiqueta={t('instalacion.baseDatos.contrasena')}
          type="password"
          autoComplete="off"
          {...register('contrasena')}
        />
      </div>
      <CampoSeleccion
        etiqueta={t('instalacion.baseDatos.ssl')}
        opciones={[
          { valor: 'no', etiqueta: t('instalacion.baseDatos.sslNo') },
          { valor: 'si', etiqueta: t('instalacion.baseDatos.sslSi') },
          { valor: 'si_sin_verificar', etiqueta: t('instalacion.baseDatos.sslSinVerificar') },
        ]}
        {...register('ssl')}
      />

      <MensajeError texto={error} />

      {resultado ? (
        <div className="asistente__resultado" role="status">
          {resultado.conectado ? (
            <>
              <Pildora tono="completado">{t('instalacion.baseDatos.conectado')}</Pildora>
              <ul>
                {resultado.version ? (
                  <li>{t('instalacion.baseDatos.version', { version: resultado.version })}</li>
                ) : null}
                <li>
                  {resultado.existeBaseDatos
                    ? t('instalacion.baseDatos.existe')
                    : t('instalacion.baseDatos.noExiste')}
                </li>
                {resultado.tieneTablas ? <li>{t('instalacion.baseDatos.tieneTablas')}</li> : null}
                <li>
                  {resultado.puedeCrearRoles
                    ? t('instalacion.baseDatos.puedeCrearRoles')
                    : t('instalacion.baseDatos.noPuedeCrearRoles')}
                </li>
                {resultado.advertencias.map((codigo) => (
                  <li key={codigo} className="asistente__advertencia">
                    {t(`instalacion.baseDatos.${codigo}`)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <Pildora tono="vencido">{t('instalacion.requisitos.error')}</Pildora>
              <p>{t('instalacion.baseDatos.fallo', { mensaje: resultado.mensaje })}</p>
            </>
          )}
        </div>
      ) : null}

      {puedeInstalar && resultado.puedeCrearRoles ? (
        <CasillaVerificacion
          etiqueta={t('instalacion.baseDatos.crearRoles')}
          ayuda={t('instalacion.baseDatos.crearRolesAyuda')}
          checked={crearRoles}
          onChange={(evento) => {
            setCrearRoles(evento.target.checked);
          }}
        />
      ) : null}

      <div className="asistente__acciones">
        <Boton type="submit" variante="secundario" cargando={isSubmitting}>
          {t('instalacion.baseDatos.probar')}
        </Boton>
        <Boton
          disabled={!puedeInstalar}
          cargando={instalando}
          onClick={() => {
            void instalar();
          }}
        >
          {t('instalacion.baseDatos.instalar')}
        </Boton>
      </div>
    </form>
  );
}
