import { zodResolver } from '@hookform/resolvers/zod';
import { esquemaCuentaInstalacion } from '@sigaud/shared';
import { Boton, CampoTexto } from '@sigaud/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { t } from '../i18n/textos';
import { llamarAsistente } from './api';
import { MensajeError, textoDeFallo, type PropiedadesPaso } from './comun';

interface PropiedadesPasoCuenta extends PropiedadesPaso {
  /** `administrador` (paso 6) o `jefatura` (paso 7): cambia el texto y la ruta de la API. */
  cuenta: 'administrador' | 'jefatura';
}

/** Pasos 6 y 7: cuenta del Administrador o de la Jefatura de Auditoría, con la contraseña que eligen ahora. */
export function PasoCuenta({ token, alContinuar, cuenta }: PropiedadesPasoCuenta) {
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmacion, setConfirmacion] = useState('');
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | undefined>(undefined);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(esquemaCuentaInstalacion) });

  const guardar = handleSubmit(async (entrada) => {
    setError(undefined);
    if (entrada.contrasena !== confirmacion) {
      setErrorConfirmacion(t('instalacion.cuenta.noCoinciden'));
      return;
    }
    setErrorConfirmacion(undefined);
    try {
      await llamarAsistente('POST', `/${cuenta}`, token, entrada);
      alContinuar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  });

  return (
    <form className="ingreso__formulario" noValidate onSubmit={(evento) => void guardar(evento)}>
      <h2>{t(`instalacion.cuenta.${cuenta}.titulo`)}</h2>
      <p>{t(`instalacion.cuenta.${cuenta}.descripcion`)}</p>
      <CampoTexto
        etiqueta={t('instalacion.cuenta.nombreCompleto')}
        autoComplete="off"
        error={errors.nombreCompleto ? t('ingreso.campoObligatorio') : undefined}
        {...register('nombreCompleto')}
      />
      <div className="asistente__fila">
        <CampoTexto
          etiqueta={t('instalacion.cuenta.nombreUsuario')}
          ayuda={t('instalacion.cuenta.nombreUsuarioAyuda')}
          autoComplete="off"
          error={errors.nombreUsuario ? t('instalacion.cuenta.nombreUsuarioAyuda') : undefined}
          {...register('nombreUsuario')}
        />
        <CampoTexto
          etiqueta={t('instalacion.cuenta.correo')}
          type="email"
          autoComplete="off"
          error={errors.correo ? t('ingreso.campoObligatorio') : undefined}
          {...register('correo')}
        />
      </div>
      <CampoTexto
        etiqueta={t('instalacion.cuenta.contrasena')}
        ayuda={t('instalacion.cuenta.contrasenaAyuda')}
        type="password"
        autoComplete="new-password"
        error={errors.contrasena ? t('instalacion.cuenta.contrasenaAyuda') : undefined}
        {...register('contrasena')}
      />
      <CampoTexto
        etiqueta={t('instalacion.cuenta.confirmar')}
        type="password"
        autoComplete="new-password"
        value={confirmacion}
        onChange={(evento) => {
          setConfirmacion(evento.target.value);
        }}
        error={errorConfirmacion}
      />
      <MensajeError texto={error} />
      <Boton type="submit" cargando={isSubmitting}>
        {t('instalacion.cuenta.guardar')}
      </Boton>
    </form>
  );
}
