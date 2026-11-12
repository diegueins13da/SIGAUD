/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import type { AlertaHallazgo, EstadoHallazgo, RiesgoHallazgo } from '@sigaud/shared';
import { Pildora, type TonoPildora } from '@sigaud/ui';
import { t } from '../i18n/textos';

const TONOS_ALERTA: Record<AlertaHallazgo, TonoPildora> = {
  sin_plan: 'por_vencer',
  en_plazo: 'en_plazo',
  por_vencer: 'naranja',
  vencido: 'vencido',
  cerrado: 'completado',
};

const TONOS_RIESGO: Record<RiesgoHallazgo, TonoPildora> = {
  alto: 'rojo',
  medio: 'amarillo',
  bajo: 'verde',
};

/** Alerta de seguimiento con su color y su texto (el color nunca es el único indicador, 06 §9). */
export function AlertaDeHallazgo({ alerta }: { alerta: AlertaHallazgo | null }) {
  return alerta ? (
    <Pildora tono={TONOS_ALERTA[alerta]}>{t(`hallazgos.alerta.${alerta}`)}</Pildora>
  ) : null;
}

export function RiesgoDeHallazgo({ riesgo }: { riesgo: RiesgoHallazgo }) {
  return <Pildora tono={TONOS_RIESGO[riesgo]}>{t(`hallazgos.riesgo.${riesgo}`)}</Pildora>;
}

export const textoDeEstado = (estado: EstadoHallazgo): string => t(`hallazgos.estado.${estado}`);
