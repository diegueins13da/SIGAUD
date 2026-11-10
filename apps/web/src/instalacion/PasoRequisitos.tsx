import type { Requisito } from '@sigaud/shared';
import { Boton, Pildora, type TonoPildora } from '@sigaud/ui';
import { useEffect, useState } from 'react';
import { t } from '../i18n/textos';
import { llamarAsistente } from './api';
import { MensajeError, textoDeFallo, type PropiedadesPaso } from './comun';

const TONOS: Record<Requisito['estado'], TonoPildora> = {
  ok: 'completado',
  advertencia: 'por_vencer',
  error: 'vencido',
};

/** Paso 2: lo que depende de este servidor. Un error bloquea; una advertencia solo informa. */
export function PasoRequisitos({ token, alContinuar }: PropiedadesPaso) {
  const [requisitos, setRequisitos] = useState<Requisito[] | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  // Cada cambio de `intento` vuelve a revisar los requisitos (botón "Volver a revisar").
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vigente = true;
    llamarAsistente<Requisito[]>('GET', '/requisitos', token)
      .then((lista) => {
        if (!vigente) return;
        setRequisitos(lista);
        setError(undefined);
      })
      .catch((fallo: unknown) => {
        if (vigente) setError(textoDeFallo(fallo));
      });
    return () => {
      vigente = false;
    };
  }, [token, intento]);

  const hayErrores = requisitos?.some((requisito) => requisito.estado === 'error') ?? false;

  return (
    <div className="ingreso__formulario">
      <h2>{t('instalacion.requisitos.titulo')}</h2>
      <p>{t('instalacion.requisitos.descripcion')}</p>
      {requisitos ? (
        <ul className="asistente__requisitos">
          {requisitos.map((requisito) => (
            <li key={requisito.clave}>
              <span>
                <strong>{t(`instalacion.requisitos.claves.${requisito.clave}`)}</strong>
                <span className="asistente__detalle">{requisito.detalle}</span>
              </span>
              <Pildora tono={TONOS[requisito.estado]}>
                {t(`instalacion.requisitos.${requisito.estado}`)}
              </Pildora>
            </li>
          ))}
        </ul>
      ) : null}
      <MensajeError
        texto={error ?? (hayErrores ? t('instalacion.requisitos.hayErrores') : undefined)}
      />
      <div className="asistente__acciones">
        <Boton
          variante="secundario"
          onClick={() => {
            setIntento((anterior) => anterior + 1);
          }}
        >
          {t('instalacion.requisitos.revisar')}
        </Boton>
        <Boton disabled={!requisitos || hayErrores} onClick={alContinuar}>
          {t('comun.continuar')}
        </Boton>
      </div>
    </div>
  );
}
