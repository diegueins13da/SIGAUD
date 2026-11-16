import type { ItemBandeja, ResumenPersonal as Resumen } from '@sigaud/shared';
import { Tabla, Tarjeta } from '@sigaud/ui';
import { t } from '../i18n/textos';
import { BarrasHorizontales } from '../dashboard/graficos';
import { useBandeja, useResumenPersonal } from './api';
import { pendientesDe } from './seccion';

/** B1 · Cuántos pendientes hay de cada urgencia, para saber por dónde empezar. */
function ResumenDeUrgencia({ items }: { items: readonly ItemBandeja[] }) {
  const vencidos = items.filter((item) => item.tono === 'vencido').length;
  const porVencer = items.filter((item) => item.tono === 'por_vencer').length;
  if (vencidos === 0 && porVencer === 0) return null;
  return (
    <p className="dashboard__ayuda" role="status">
      {t('bandeja.personal.urgencia', { vencidos, porVencer })}
    </p>
  );
}

function MisHallazgos({ resumen }: { resumen: NonNullable<Resumen['auditor']> }) {
  return (
    <Tarjeta titulo={t('bandeja.personal.hallazgos.titulo')}>
      <p className="dashboard__ayuda">{t('bandeja.personal.hallazgos.ayuda')}</p>
      {resumen.porEstado.length === 0 ? (
        <p className="dashboard__vacio">{t('bandeja.personal.hallazgos.ninguno')}</p>
      ) : (
        <BarrasHorizontales
          barras={resumen.porEstado.map((fila) => ({
            clave: fila.estado,
            etiqueta: t(`hallazgos.estado.${fila.estado}`),
            valor: fila.cantidad,
            color: 'var(--estado-neutro-punto)',
          }))}
          textoDestacado={(barra) => {
            const fila = resumen.porEstado.find((f) => f.estado === barra.clave);
            return t('bandeja.personal.hallazgos.antiguo', { dias: fila?.masAntiguoDias ?? 0 });
          }}
        />
      )}
    </Tarjeta>
  );
}

const textoDeLosDias = (dias: number): string =>
  dias < 0
    ? t('bandeja.personal.compromisos.vencido', { dias: Math.abs(dias) })
    : dias === 0
      ? t('bandeja.personal.compromisos.hoy')
      : t('bandeja.personal.compromisos.restan', { dias });

function MisCompromisos({ resumen }: { resumen: NonNullable<Resumen['area']> }) {
  const { cumplimiento } = resumen;
  return (
    <>
      <Tarjeta titulo={t('bandeja.personal.compromisos.titulo')}>
        {resumen.compromisos.length === 0 ? (
          <p className="dashboard__vacio">{t('bandeja.personal.compromisos.ninguno')}</p>
        ) : (
          <Tabla
            descripcion={t('bandeja.personal.compromisos.titulo')}
            columnas={[
              {
                clave: 'codigo',
                titulo: t('hallazgos.lista.codigo'),
                celda: (fila) => fila.codigo,
              },
              {
                clave: 'titulo',
                titulo: t('hallazgos.lista.titulo'),
                celda: (fila) => fila.titulo,
              },
              {
                clave: 'dias',
                titulo: t('bandeja.personal.compromisos.plazo'),
                celda: (fila) => textoDeLosDias(fila.diasRestantes),
              },
              {
                clave: 'reprogramaciones',
                titulo: t('bandeja.personal.compromisos.reprogramaciones'),
                celda: (fila) =>
                  t('bandeja.personal.compromisos.siguiente', {
                    cantidad: fila.reprogramaciones,
                    quien: t(`bandeja.personal.nivel.${fila.siguienteAprueba}`),
                  }),
              },
            ]}
            filas={resumen.compromisos}
            clave={(fila) => fila.id}
          />
        )}
      </Tarjeta>
      <Tarjeta titulo={t('bandeja.personal.cumplimiento.titulo')}>
        <p className="dashboard__ayuda">{t('bandeja.personal.cumplimiento.ayuda')}</p>
        {cumplimiento.porcentaje === null ? (
          <p className="dashboard__vacio">{t('bandeja.personal.cumplimiento.ninguno')}</p>
        ) : (
          <p>
            <strong>{String(cumplimiento.porcentaje)} %</strong>{' '}
            {t('dashboard.base', { parte: cumplimiento.cumplen, total: cumplimiento.exigibles })}
          </p>
        )}
      </Tarjeta>
    </>
  );
}

/**
 * Lo propio de quien abre la bandeja: urgencias (B1), los hallazgos que levantó el auditor por estado (B2) y, para el
 * área auditada, sus compromisos con los días que restan y su cumplimiento histórico (B4 y B5). Nunca compara personas.
 */
export function ResumenPersonal() {
  const items = pendientesDe(useBandeja().data?.datos ?? [], 'hallazgos');
  const consulta = useResumenPersonal();
  const resumen = consulta.data;
  return (
    <div className="bandeja__personal">
      <ResumenDeUrgencia items={items} />
      {resumen?.auditor ? <MisHallazgos resumen={resumen.auditor} /> : null}
      {resumen?.area ? <MisCompromisos resumen={resumen.area} /> : null}
    </div>
  );
}
