/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import { Pildora, type TonoPildora } from '@sigaud/ui';
import { t } from '../i18n/textos';
import type { ResumenPlan } from './api';

const TONOS: Record<ResumenPlan['estado'], TonoPildora> = {
  borrador: 'neutro',
  aprobado: 'completado',
  enviado: 'en_plazo',
};

/** Estado del plan con su color y su texto (el color nunca es el único indicador, 06 §9). */
export function EstadoPlan({ estado }: { estado: ResumenPlan['estado'] }) {
  return <Pildora tono={TONOS[estado]}>{t(`paar.estado.${estado}`)}</Pildora>;
}
