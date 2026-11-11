/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import type { EstadoInforme as Estado } from '@sigaud/shared';
import { Pildora, type TonoPildora } from '@sigaud/ui';
import { t } from '../i18n/textos';

const TONOS: Record<Estado, TonoPildora> = {
  borrador: 'neutro',
  en_revision: 'azul',
  devuelto: 'naranja',
  emitido: 'completado',
};

/** Estado del informe con su color y su texto (el color nunca es el único indicador, 06 §9). */
export function EstadoInforme({ estado }: { estado: Estado }) {
  return <Pildora tono={TONOS[estado]}>{t(`informes.estado.${estado}`)}</Pildora>;
}
