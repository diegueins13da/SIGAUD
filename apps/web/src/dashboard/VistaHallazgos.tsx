import type { RespuestaVistaHallazgos } from '@sigaud/shared';
import { Tarjeta } from '@sigaud/ui';
import type { ReactNode } from 'react';
import { t } from '../i18n/textos';
import { Lista } from '../reportes/componentes';
import { BarrasHorizontales } from './graficos';
import { BarrasConMeta, MapaDeCalor, type FilaConMeta } from './graficos-modernos';

/** Aclara cuando la cifra sale de pocos casos: se muestra, pero no se la presenta como tendencia. */
const conMuestra = (casos: number, suficiente: boolean): string => {
  const cantidad = t(casos === 1 ? 'dashboard.unidad.caso.uno' : 'dashboard.unidad.caso.otros', {
    n: casos,
  });
  return suficiente
    ? t('dashboard.hallazgos.casos', { casos: cantidad })
    : t('dashboard.hallazgos.pocosCasos', { casos: cantidad });
};

export interface TarjetasDeHallazgos {
  readonly conclusiones: ReactNode;
  readonly respuesta: ReactNode;
  readonly cierre: ReactNode;
  readonly cumplimiento: ReactNode;
  readonly reprogramaciones: ReactNode;
  readonly concentracion: ReactNode;
}

/**
 * Las tarjetas de la vista de hallazgos (H2 a H7), sueltas para que el dashboard las ponga en sus secciones. Cada una
 * responde una pregunta y dice con cuántos casos; la meta o el plazo de cada comparación sale de la configuración.
 */
export function tarjetasDeHallazgos(vista: RespuestaVistaHallazgos): TarjetasDeHallazgos {
  const { parametros } = vista;

  const filasDeRespuesta: FilaConMeta[] = vista.respuesta.map((fila) => ({
    clave: fila.nombre,
    etiqueta: fila.nombre,
    valor: fila.medianaDias,
    meta: parametros.diasParaResponder,
    tono: !fila.suficiente ? 'neutro' : fila.fueraDeMeta ? 'rojo' : 'verde',
    texto: t('dashboard.hallazgos.diasYCasos', {
      dias: fila.medianaDias,
      detalle: conMuestra(fila.casos, fila.suficiente),
    }),
  }));

  const aFilaDeCierre = (fila: RespuestaVistaHallazgos['cierre'][number]): FilaConMeta => ({
    clave: fila.riesgo,
    etiqueta: t(`hallazgos.riesgo.${fila.riesgo}`),
    valor: fila.medianaDias,
    meta: fila.plazoMaximo,
    tono:
      fila.medianaDias === null || !fila.suficiente
        ? 'neutro'
        : fila.medianaDias > fila.plazoMaximo
          ? 'rojo'
          : 'verde',
    texto:
      fila.medianaDias === null
        ? t('dashboard.hallazgos.sinCierres')
        : t('dashboard.hallazgos.cierreTexto', {
            dias: fila.medianaDias,
            fuera: fila.fueraDelPlazo,
            detalle: conMuestra(fila.casos, fila.suficiente),
          }),
  });

  const filasDeCumplimiento: FilaConMeta[] = vista.cumplimiento
    .filter((fila) => fila.riesgo === null)
    .map((fila) => ({
      clave: fila.clave,
      etiqueta: fila.nombre,
      valor: fila.porcentaje,
      meta: parametros.metaCumplimiento,
      tono:
        !fila.suficiente || fila.porcentaje === null
          ? 'neutro'
          : parametros.metaCumplimiento !== null && fila.porcentaje < parametros.metaCumplimiento
            ? 'rojo'
            : 'verde',
      texto: `${fila.porcentaje === null ? '—' : `${String(fila.porcentaje)} %`} · ${t('dashboard.base', { parte: fila.cumplen, total: fila.exigibles })}${fila.suficiente ? '' : ` · ${t('dashboard.hallazgos.pocosCasosCorto')}`}`,
    }));

  const filasConMuestra = filasDeCumplimiento.filter((fila) => fila.tono !== 'neutro');

  return {
    conclusiones:
      vista.conclusiones.length > 0 ? (
        <Tarjeta key="conclusiones" titulo={t('dashboard.hallazgos.conclusiones')}>
          <Lista textos={vista.conclusiones} vacio="" />
        </Tarjeta>
      ) : null,

    respuesta: (
      <Tarjeta key="respuesta" titulo={t('dashboard.hallazgos.preguntas.respuesta')}>
        <p className="dashboard__ayuda">
          {t('dashboard.hallazgos.respuestaAyuda', { dias: parametros.diasParaResponder })}
        </p>
        {vista.respuesta.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinRespuestas')}</p>
        ) : filasDeRespuesta.some((fila) => fila.tono === 'rojo') ? (
          <BarrasConMeta
            filas={filasDeRespuesta}
            etiquetaDeMeta={(meta) => t('dashboard.hallazgos.marcaDias', { dias: meta })}
          />
        ) : (
          <p>
            <strong>
              {t('dashboard.hallazgos.todasEnMeta', {
                dias: Math.max(...vista.respuesta.map((fila) => fila.medianaDias)),
                meta: parametros.diasParaResponder,
              })}
            </strong>
          </p>
        )}
      </Tarjeta>
    ),

    cierre: (
      <Tarjeta key="cierre" titulo={t('dashboard.hallazgos.preguntas.cierre')}>
        <p className="dashboard__ayuda">{t('dashboard.hallazgos.cierreAyuda')}</p>
        {vista.cierre.some((fila) => fila.suficiente) ? (
          <BarrasConMeta
            filas={vista.cierre.filter((fila) => fila.suficiente).map(aFilaDeCierre)}
            etiquetaDeMeta={(meta) => t('dashboard.hallazgos.marcaDias', { dias: meta })}
          />
        ) : (
          <p className="dashboard__vacio">
            {t('dashboard.hallazgos.sinMuestraDeCierre', {
              minimo: vista.minimoDeCasos,
              cierres: vista.cierre.reduce((suma, fila) => suma + fila.casos, 0),
            })}
          </p>
        )}
      </Tarjeta>
    ),

    cumplimiento: (
      <Tarjeta key="cumplimiento" titulo={t('dashboard.hallazgos.preguntas.cumplimiento')}>
        <p className="dashboard__ayuda">
          {parametros.metaCumplimiento === null
            ? t('dashboard.hallazgos.cumplimientoAyuda')
            : `${t('dashboard.hallazgos.cumplimientoAyuda')} ${t('dashboard.hallazgos.meta', { meta: parametros.metaCumplimiento })}`}
        </p>
        {filasConMuestra.length > 0 ? (
          <BarrasConMeta
            filas={filasConMuestra}
            maximo={100}
            etiquetaDeMeta={(meta) => `${String(meta)} %`}
          />
        ) : (
          <p className="dashboard__vacio">
            {t('dashboard.hallazgos.sinMuestraDeCumplimiento', {
              minimo: vista.minimoDeCasos,
              exigibles: vista.cumplimiento
                .filter((fila) => fila.riesgo === null)
                .reduce((suma, fila) => suma + fila.exigibles, 0),
            })}
          </p>
        )}
      </Tarjeta>
    ),

    reprogramaciones: (
      <Tarjeta key="reprogramaciones" titulo={t('dashboard.hallazgos.preguntas.reprogramaciones')}>
        {vista.reprogramaciones.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinReprogramaciones')}</p>
        ) : (
          <BarrasHorizontales
            barras={vista.reprogramaciones.map((fila) => ({
              clave: fila.nombre,
              etiqueta: fila.nombre,
              valor: fila.veces,
              color: 'var(--estado-por-vencer-punto)',
            }))}
            textoDestacado={(barra) => {
              const fila = vista.reprogramaciones.find((f) => f.nombre === barra.clave);
              return t('dashboard.hallazgos.reprogramacionTexto', {
                reprogramados: fila?.reprogramados ?? 0,
                emitidos: fila?.emitidos ?? 0,
                dias: fila?.mayorCorrimientoDias ?? 0,
              });
            }}
          />
        )}
        <p className="dashboard__ayuda">
          {t('dashboard.hallazgos.reincidencia', {
            reincidentes: vista.reincidencia.reincidentes,
            total: vista.reincidencia.total,
          })}
        </p>
      </Tarjeta>
    ),

    concentracion: (
      <Tarjeta key="concentracion" titulo={t('dashboard.hallazgos.preguntas.concentracion')}>
        {vista.concentracion.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinAbiertos')}</p>
        ) : (
          <MapaDeCalor
            descripcion={t('dashboard.hallazgos.preguntas.concentracion')}
            columnas={[
              { etiqueta: t('hallazgos.riesgo.alto'), tono: 'rojo' },
              { etiqueta: t('hallazgos.riesgo.medio'), tono: 'amarillo' },
              { etiqueta: t('hallazgos.riesgo.bajo'), tono: 'verde' },
            ]}
            filas={vista.concentracion.map((fila) => ({
              nombre: fila.nombre,
              valores: [fila.alto, fila.medio, fila.bajo],
            }))}
          />
        )}
      </Tarjeta>
    ),
  };
}
