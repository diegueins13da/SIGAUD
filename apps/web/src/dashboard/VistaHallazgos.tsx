import type { RespuestaVistaHallazgos } from '@sigaud/shared';
import { Boton, EstadoVacio, Esqueleto, Tabla, Tarjeta } from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';
import { t } from '../i18n/textos';
import { Lista } from '../reportes/componentes';
import { BarrasHorizontales } from './graficos';
import { useVistaHallazgos } from './api';

const numero = (valor: number | null): string => (valor === null ? '—' : String(valor));

/** Aclara cuando la cifra sale de pocos casos: se muestra, pero no se la presenta como tendencia. */
const conMuestra = (casos: number, suficiente: boolean): string =>
  suficiente
    ? t('dashboard.hallazgos.casos', { casos })
    : t('dashboard.hallazgos.pocosCasos', { casos });

/**
 * Vista de hallazgos del dashboard (H2 a H7): cada tarjeta responde una pregunta y dice con cuántos casos. Las
 * conclusiones salen de reglas explícitas y solo con muestra suficiente.
 */
export function VistaHallazgos({ origen }: { origen: string }) {
  const consulta = useVistaHallazgos(origen);
  const vista = consulta.data;

  if (consulta.isError) {
    return (
      <EstadoVacio
        icono={<AlertCircle size={32} />}
        titulo={t('dashboard.error.titulo')}
        accion={
          <Boton
            onClick={() => {
              void consulta.refetch();
            }}
          >
            {t('informes.reintentar')}
          </Boton>
        }
      />
    );
  }
  if (!vista) return <Esqueleto forma="tarjetas" cantidad={4} etiqueta={t('comun.cargando')} />;
  return <Contenido vista={vista} />;
}

function Contenido({ vista }: { vista: RespuestaVistaHallazgos }) {
  const { parametros } = vista;
  const porArea = vista.cumplimiento.filter((fila) => fila.riesgo === null);
  const porRiesgo = vista.cumplimiento.filter((fila) => fila.riesgo !== null);
  return (
    <div className="dashboard__graficos">
      {vista.conclusiones.length > 0 ? (
        <Tarjeta titulo={t('dashboard.hallazgos.conclusiones')}>
          <Lista textos={vista.conclusiones} vacio="" />
        </Tarjeta>
      ) : null}

      <Tarjeta titulo={t('dashboard.hallazgos.preguntas.respuesta')}>
        <p className="dashboard__ayuda">
          {t('dashboard.hallazgos.respuestaAyuda', { dias: parametros.diasParaResponder })}
        </p>
        {vista.respuesta.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinRespuestas')}</p>
        ) : (
          <BarrasHorizontales
            barras={vista.respuesta.map((fila) => ({
              clave: fila.nombre,
              etiqueta: fila.nombre,
              valor: fila.medianaDias,
              color: fila.fueraDeMeta
                ? 'var(--estado-vencido-punto)'
                : 'var(--estado-neutro-punto)',
            }))}
            textoDestacado={(barra) => {
              const fila = vista.respuesta.find((f) => f.nombre === barra.clave);
              return t('dashboard.hallazgos.diasYCasos', {
                dias: fila?.medianaDias ?? 0,
                detalle: conMuestra(fila?.casos ?? 0, fila?.suficiente ?? false),
              });
            }}
          />
        )}
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.hallazgos.preguntas.cierre')}>
        <p className="dashboard__ayuda">{t('dashboard.hallazgos.cierreAyuda')}</p>
        <Tabla
          descripcion={t('dashboard.hallazgos.preguntas.cierre')}
          columnas={[
            {
              clave: 'riesgo',
              titulo: t('hallazgos.lista.riesgo'),
              celda: (fila) => t(`hallazgos.riesgo.${fila.riesgo}`),
            },
            {
              clave: 'mediana',
              titulo: t('dashboard.hallazgos.tabla.mediana'),
              alineacion: 'derecha',
              celda: (fila) => numero(fila.medianaDias),
            },
            {
              clave: 'plazo',
              titulo: t('dashboard.hallazgos.tabla.plazo'),
              alineacion: 'derecha',
              celda: (fila) => String(fila.plazoMaximo),
            },
            {
              clave: 'fuera',
              titulo: t('dashboard.hallazgos.tabla.fuera'),
              alineacion: 'derecha',
              celda: (fila) => String(fila.fueraDelPlazo),
            },
            {
              clave: 'casos',
              titulo: t('dashboard.hallazgos.tabla.casos'),
              alineacion: 'derecha',
              celda: (fila) => conMuestra(fila.casos, fila.suficiente),
            },
          ]}
          filas={vista.cierre}
          clave={(fila) => fila.riesgo}
        />
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.hallazgos.preguntas.cumplimiento')}>
        <p className="dashboard__ayuda">
          {parametros.metaCumplimiento === null
            ? t('dashboard.hallazgos.cumplimientoAyuda')
            : `${t('dashboard.hallazgos.cumplimientoAyuda')} ${t('dashboard.hallazgos.meta', { meta: parametros.metaCumplimiento })}`}
        </p>
        {porArea.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinExigibles')}</p>
        ) : (
          <Tabla
            descripcion={t('dashboard.hallazgos.preguntas.cumplimiento')}
            columnas={[
              { clave: 'nombre', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.nombre },
              {
                clave: 'porcentaje',
                titulo: t('dashboard.hallazgos.tabla.cumplimiento'),
                alineacion: 'derecha',
                celda: (fila) => (fila.porcentaje === null ? '—' : `${String(fila.porcentaje)} %`),
              },
              {
                clave: 'base',
                titulo: t('dashboard.hallazgos.tabla.casos'),
                alineacion: 'derecha',
                celda: (fila) =>
                  `${t('dashboard.base', { parte: fila.cumplen, total: fila.exigibles })}${fila.suficiente ? '' : ` · ${t('dashboard.hallazgos.pocosCasosCorto')}`}`,
              },
            ]}
            filas={[
              ...porArea,
              ...porRiesgo.map((fila) => ({
                ...fila,
                nombre: t(`hallazgos.riesgo.${fila.riesgo ?? 'alto'}`),
              })),
            ]}
            clave={(fila) => fila.clave}
          />
        )}
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.hallazgos.preguntas.reprogramaciones')}>
        {vista.reprogramaciones.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinReprogramaciones')}</p>
        ) : (
          <Tabla
            descripcion={t('dashboard.hallazgos.preguntas.reprogramaciones')}
            columnas={[
              { clave: 'nombre', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.nombre },
              {
                clave: 'reprogramados',
                titulo: t('dashboard.hallazgos.tabla.reprogramados'),
                alineacion: 'derecha',
                celda: (fila) =>
                  t('dashboard.base', { parte: fila.reprogramados, total: fila.emitidos }),
              },
              {
                clave: 'veces',
                titulo: t('dashboard.hallazgos.tabla.veces'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.veces),
              },
              {
                clave: 'corrimiento',
                titulo: t('dashboard.hallazgos.tabla.corrimiento'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.mayorCorrimientoDias),
              },
            ]}
            filas={vista.reprogramaciones}
            clave={(fila) => fila.nombre}
          />
        )}
        <p className="dashboard__ayuda">
          {t('dashboard.hallazgos.reincidencia', {
            reincidentes: vista.reincidencia.reincidentes,
            total: vista.reincidencia.total,
          })}
        </p>
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.hallazgos.preguntas.concentracion')}>
        {vista.concentracion.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.hallazgos.sinAbiertos')}</p>
        ) : (
          <Tabla
            descripcion={t('dashboard.hallazgos.preguntas.concentracion')}
            columnas={[
              { clave: 'nombre', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.nombre },
              {
                clave: 'alto',
                titulo: t('hallazgos.riesgo.alto'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.alto),
              },
              {
                clave: 'medio',
                titulo: t('hallazgos.riesgo.medio'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.medio),
              },
              {
                clave: 'bajo',
                titulo: t('hallazgos.riesgo.bajo'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.bajo),
              },
              {
                clave: 'total',
                titulo: t('dashboard.hallazgos.tabla.total'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.total),
              },
            ]}
            filas={vista.concentracion}
            clave={(fila) => fila.nombre}
          />
        )}
      </Tarjeta>
    </div>
  );
}
