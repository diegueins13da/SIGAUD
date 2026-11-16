import type { RespuestaDetalleInforme } from '@sigaud/shared';
import { CheckCircle2, CircleDashed } from 'lucide-react';
import { t } from '../i18n/textos';

type Preparacion = RespuestaDetalleInforme['preparacion'];

/** Lo que falta para poder emitir, dicho con cifras («2 papeles sin visto bueno»). */
export function motivosParaEmitir(preparacion: Preparacion): string[] {
  const motivos: string[] = [];
  if (preparacion.faltantes.includes('papeles')) {
    motivos.push(
      preparacion.papelesTotal === 0
        ? t('informes.acciones.faltaPapeles')
        : t('informes.acciones.faltanVistosBuenos', {
            cantidad: preparacion.papelesTotal - preparacion.papelesRevisados,
          }),
    );
  }
  if (!preparacion.reunionCierre) motivos.push(t('informes.acciones.faltaReunion'));
  return motivos;
}

/**
 * El control de emisión (F-04): si el informe está listo y qué requisitos cumple. Lo usan la pantalla del informe y
 * la decisión de emitirlo desde la bandeja, para que las dos digan lo mismo.
 */
export function ControlDeEmision({ preparacion }: { preparacion: Preparacion }) {
  return (
    <>
      <p className="informes__resumen-control">
        {preparacion.listo ? t('informes.control.listo') : t('informes.control.pendiente')}
      </p>
      <ul className="informes__requisitos">
        <li>
          {preparacion.faltantes.includes('papeles') ? (
            <CircleDashed size={18} aria-label={t('informes.control.falta')} />
          ) : (
            <CheckCircle2 size={18} aria-label={t('informes.control.cumple')} />
          )}
          {preparacion.papelesTotal === 0
            ? t('informes.control.papelesSin')
            : t('informes.control.papeles', {
                revisados: preparacion.papelesRevisados,
                total: preparacion.papelesTotal,
              })}
        </li>
        <li>
          {preparacion.reunionCierre ? (
            <CheckCircle2 size={18} aria-label={t('informes.control.cumple')} />
          ) : (
            <CircleDashed size={18} aria-label={t('informes.control.falta')} />
          )}
          {t('informes.control.reunion')}
        </li>
      </ul>
    </>
  );
}
