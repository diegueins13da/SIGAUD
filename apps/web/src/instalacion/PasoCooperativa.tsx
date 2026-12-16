import { zodResolver } from '@hookform/resolvers/zod';
import { esquemaOrganizacionInstalacion } from '@sigaud/shared';
import { Boton, CampoTexto } from '@sigaud/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { llamarAsistente } from './api';
import { MensajeError, textoDeFallo, vacioAIndefinido, type PropiedadesPaso } from './comun';

/** Paso 5: datos de la cooperativa. Con ellos se crea la configuración por defecto (editable después). */
export function PasoCooperativa({ token, alContinuar }: PropiedadesPaso) {
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresServidor, setErroresServidor] = useState<Record<string, string>>({});
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(esquemaOrganizacionInstalacion),
    defaultValues: { zonaHoraria: 'America/Guayaquil' },
  });
  const opcional = { setValueAs: vacioAIndefinido } as const;

  const guardar = handleSubmit(async (entrada) => {
    setError(undefined);
    setErroresServidor({});
    try {
      await llamarAsistente('POST', '/organizacion', token, entrada);
      alContinuar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresServidor(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  });

  return (
    <form className="ingreso__formulario" noValidate onSubmit={(evento) => void guardar(evento)}>
      <h2>{t('instalacion.cooperativa.titulo')}</h2>
      <p>{t('instalacion.cooperativa.descripcion')}</p>
      <CampoTexto
        etiqueta={t('instalacion.cooperativa.nombre')}
        autoComplete="organization"
        error={errors.nombre ? t('ingreso.campoObligatorio') : erroresServidor.nombre}
        {...register('nombre')}
      />
      <CampoTexto
        etiqueta={t('instalacion.cooperativa.nombreCorto')}
        ayuda={t('instalacion.cooperativa.nombreCortoAyuda')}
        {...register('nombreCorto', opcional)}
      />
      <div className="asistente__fila">
        <CampoTexto
          etiqueta={t('instalacion.cooperativa.ruc')}
          ayuda={t('instalacion.cooperativa.rucAyuda')}
          inputMode="numeric"
          error={errors.ruc ? t('instalacion.cooperativa.rucAyuda') : erroresServidor.ruc}
          {...register('ruc', opcional)}
        />
        <CampoTexto
          etiqueta={t('instalacion.cooperativa.ciudad')}
          {...register('ciudad', opcional)}
        />
      </div>
      <div className="asistente__fila">
        <CampoTexto
          etiqueta={t('instalacion.cooperativa.siglaEnteControl')}
          ayuda={t('instalacion.cooperativa.siglaEnteControlAyuda')}
          error={
            errors.siglaEnteControl
              ? t('ingreso.campoObligatorio')
              : erroresServidor.siglaEnteControl
          }
          {...register('siglaEnteControl')}
        />
        <CampoTexto
          etiqueta={t('instalacion.cooperativa.segmento')}
          ayuda={t('instalacion.cooperativa.segmentoAyuda')}
          {...register('segmento', opcional)}
        />
      </div>
      <CampoTexto
        etiqueta={t('instalacion.cooperativa.nombreEnteControl')}
        {...register('nombreEnteControl', opcional)}
      />
      <CampoTexto
        etiqueta={t('instalacion.cooperativa.zonaHoraria')}
        error={errors.zonaHoraria ? t('ingreso.campoObligatorio') : erroresServidor.zonaHoraria}
        {...register('zonaHoraria')}
      />
      <MensajeError texto={error} />
      <Boton type="submit" cargando={isSubmitting}>
        {t('instalacion.cooperativa.guardar')}
      </Boton>
    </form>
  );
}
