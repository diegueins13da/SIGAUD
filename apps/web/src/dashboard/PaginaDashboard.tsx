import {
  ORIGENES_INFORME,
  type EstadoHallazgo,
  type RespuestaTablero,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import { CabeceraPagina, CampoSeleccion, Esqueleto, EstadoVacio, Tarjeta } from '@sigaud/ui';
import { AlertCircle, BarChart3 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { t } from '../i18n/textos';
import { useTablero } from './api';
import { BarrasHorizontales, Dona, Lineas } from './graficos';

const COLOR_ESTADO: Record<EstadoHallazgo, string> = {
  esperando_respuesta: 'var(--estado-por-vencer-punto)',
  plan_devuelto: 'var(--estado-por-vencer-punto)',
  plan_por_aprobar_auditor: 'var(--estado-neutro-punto)',
  plan_por_aprobar_jefatura: 'var(--estado-neutro-punto)',
  discrepancia: 'var(--estado-asumido-punto)',
  riesgo_por_aprobar_gerencia: 'var(--estado-asumido-punto)',
  en_curso: 'var(--estado-en-plazo-punto)',
  evidencia_por_validar_auditor: 'var(--estado-completado-punto)',
  evidencia_por_aprobar_jefatura: 'var(--estado-completado-punto)',
  completado: 'var(--estado-completado-punto)',
  riesgo_asumido: 'var(--estado-asumido-punto)',
  desestimado: 'var(--estado-neutro-punto)',
};

const COLOR_RIESGO: Record<RiesgoHallazgo, string> = {
  alto: 'var(--riesgo-rojo-relleno)',
  medio: 'var(--riesgo-amarillo-relleno)',
  bajo: 'var(--riesgo-verde-relleno)',
};

const formatoMes = new Intl.DateTimeFormat('es-EC', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

/** `AAAA-MM` como «mar. 27», para el eje y la tabla del gráfico de tendencia. */
const nombreDelMes = (mes: string): string => formatoMes.format(new Date(`${mes}-01T00:00:00Z`));

function Indicador({
  etiqueta,
  valor,
  detalle,
  tono,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: 'vencido' | 'por_vencer' | undefined;
}) {
  return (
    <div className={`dashboard__indicador${tono ? ` dashboard__indicador--${tono}` : ''}`}>
      <p className="dashboard__indicador-etiqueta">{etiqueta}</p>
      <p className="dashboard__indicador-valor">{valor}</p>
      {detalle ? <p className="dashboard__indicador-detalle">{detalle}</p> : null}
    </div>
  );
}

const porcentaje = (valor: number | null): string => (valor === null ? '—' : `${String(valor)} %`);
const promedio = (valor: number): string => `${valor.toLocaleString('es-EC')} / 5`;

function IndicadorSatisfaccion({
  satisfaccion,
}: {
  satisfaccion: RespuestaTablero['satisfaccion'];
}) {
  const { claridad, utilidad, conducta, respuestas, minimoParaPublicar } = satisfaccion;
  if (claridad === null || utilidad === null || conducta === null) {
    return (
      <Indicador
        etiqueta={t('dashboard.indicador.satisfaccion')}
        valor="—"
        detalle={t('dashboard.indicador.satisfaccionPocas', {
          respuestas,
          minimo: minimoParaPublicar,
        })}
      />
    );
  }
  const general = Math.round(((claridad + utilidad + conducta) / 3) * 10) / 10;
  return (
    <Indicador
      etiqueta={t('dashboard.indicador.satisfaccion')}
      valor={promedio(general)}
      detalle={t('dashboard.indicador.satisfaccionDetalle', {
        claridad: claridad.toLocaleString('es-EC'),
        utilidad: utilidad.toLocaleString('es-EC'),
        conducta: conducta.toLocaleString('es-EC'),
        respuestas,
      })}
    />
  );
}

function Graficos({ tablero }: { tablero: RespuestaTablero }) {
  const { indicadores } = tablero;
  return (
    <div className="dashboard__graficos">
      <Tarjeta titulo={t('dashboard.preguntas.estado')}>
        {tablero.porEstado.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.sinCasos')}</p>
        ) : (
          <BarrasHorizontales
            barras={tablero.porEstado.map((fila) => ({
              clave: fila.estado,
              etiqueta: t(`hallazgos.estado.${fila.estado}`),
              valor: fila.cantidad,
              color: COLOR_ESTADO[fila.estado],
            }))}
          />
        )}
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.preguntas.riesgo')}>
        {tablero.porRiesgo.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.sinCasos')}</p>
        ) : (
          <Dona
            total={String(indicadores.abiertos)}
            porciones={tablero.porRiesgo.map((fila) => ({
              clave: fila.riesgo,
              etiqueta: t(`hallazgos.riesgo.${fila.riesgo}`),
              valor: fila.cantidad,
              color: COLOR_RIESGO[fila.riesgo],
            }))}
          />
        )}
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.preguntas.areas')}>
        {tablero.porCargo.length === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.sinCasos')}</p>
        ) : (
          <BarrasHorizontales
            barras={tablero.porCargo.map((fila) => ({
              clave: fila.cargoId,
              etiqueta: fila.nombre,
              valor: fila.abiertos,
              color: 'var(--estado-en-plazo-punto)',
              destacado: fila.vencidos,
              colorDestacado: 'var(--estado-vencido-punto)',
            }))}
            textoDestacado={(barra) =>
              t('dashboard.abiertosConVencidos', { vencidos: barra.destacado ?? 0 })
            }
          />
        )}
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.preguntas.antiguedad')}>
        {indicadores.vencidos === 0 ? (
          <p className="dashboard__vacio">{t('dashboard.sinVencidos')}</p>
        ) : (
          <BarrasHorizontales
            barras={tablero.antiguedad.map((fila) => ({
              clave: fila.tramo,
              etiqueta: t(`dashboard.tramo.${fila.tramo}`),
              valor: fila.cantidad,
              color: 'var(--estado-vencido-punto)',
            }))}
          />
        )}
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.preguntas.tendencia')}>
        <Lineas
          categorias={tablero.tendencia.map((fila) => nombreDelMes(fila.mes))}
          series={[
            {
              clave: 'nuevos',
              etiqueta: t('dashboard.serie.nuevos'),
              color: 'var(--estado-en-plazo-punto)',
              valores: tablero.tendencia.map((fila) => fila.nuevos),
            },
            {
              clave: 'cerrados',
              etiqueta: t('dashboard.serie.cerrados'),
              color: 'var(--estado-completado-punto)',
              valores: tablero.tendencia.map((fila) => fila.cerrados),
            },
          ]}
        />
      </Tarjeta>

      <Tarjeta titulo={t('dashboard.preguntas.riesgosAsumidos')}>
        <BarrasHorizontales
          barras={[
            {
              clave: 'pendientes',
              etiqueta: t('dashboard.riesgosAsumidos.pendientes'),
              valor: tablero.riesgosAsumidos.pendientesDeGerencia,
              color: 'var(--estado-asumido-punto)',
            },
            {
              clave: 'porConocer',
              etiqueta: t('dashboard.riesgosAsumidos.porConocer'),
              valor: tablero.riesgosAsumidos.porConocer,
              color: 'var(--estado-por-vencer-punto)',
            },
            {
              clave: 'conocidos',
              etiqueta: t('dashboard.riesgosAsumidos.conocidos'),
              valor: tablero.riesgosAsumidos.conocidos,
              color: 'var(--estado-completado-punto)',
            },
          ]}
        />
      </Tarjeta>
    </div>
  );
}

/**
 * Dashboard gerencial (RF-80, 06 §5). Cada gráfico responde una pregunta escrita como su título; las
 * cifras salen de `GET /tablero` ya calculadas, la pantalla solo las dibuja.
 */
export default function PaginaDashboard() {
  const [origen, setOrigen] = useState('');
  const consulta = useTablero(origen);
  const tablero = consulta.data;

  let contenido: ReactNode;
  if (consulta.isError) {
    contenido = (
      <EstadoVacio
        icono={<AlertCircle size={32} />}
        titulo={t('dashboard.error.titulo')}
        descripcion={t('dashboard.error.descripcion')}
      />
    );
  } else if (!tablero) {
    contenido = <Esqueleto forma="tarjetas" cantidad={9} etiqueta={t('comun.cargando')} />;
  } else if (
    tablero.indicadores.abiertos +
      tablero.indicadores.completados +
      tablero.indicadores.riesgosAsumidos ===
    0
  ) {
    contenido = (
      <EstadoVacio
        icono={<BarChart3 size={32} />}
        titulo={t('dashboard.vacio.titulo')}
        descripcion={t('dashboard.vacio.descripcion')}
      />
    );
  } else {
    const { indicadores } = tablero;
    contenido = (
      <>
        <div className="dashboard__indicadores" role="list">
          <Indicador
            etiqueta={t('dashboard.indicador.abiertos')}
            valor={String(indicadores.abiertos)}
          />
          <Indicador
            etiqueta={t('dashboard.indicador.vencidos')}
            valor={String(indicadores.vencidos)}
            tono={indicadores.vencidos > 0 ? 'vencido' : undefined}
          />
          <Indicador
            etiqueta={t('dashboard.indicador.porVencer')}
            valor={String(indicadores.porVencer)}
            tono={indicadores.porVencer > 0 ? 'por_vencer' : undefined}
          />
          <Indicador
            etiqueta={t('dashboard.indicador.sinPlan')}
            valor={String(indicadores.sinPlan)}
          />
          <Indicador
            etiqueta={t('dashboard.indicador.enPlazo')}
            valor={porcentaje(tablero.recomendacionesEnPlazo.porcentaje)}
            detalle={t('dashboard.indicador.enPlazoDetalle', {
              cumplen: tablero.recomendacionesEnPlazo.cumplen,
              total: tablero.recomendacionesEnPlazo.total,
            })}
          />
          <Indicador
            etiqueta={t('dashboard.indicador.paar', {
              anio: tablero.cumplimientoPaar?.anio ?? tablero.hoy.slice(0, 4),
            })}
            valor={porcentaje(tablero.cumplimientoPaar?.porcentaje ?? null)}
            detalle={
              tablero.cumplimientoPaar
                ? t('dashboard.indicador.paarDetalle', {
                    ejecutados: tablero.cumplimientoPaar.ejecutados,
                    vigentes: tablero.cumplimientoPaar.vigentes,
                  })
                : t('dashboard.indicador.paarSinPlan')
            }
          />
          <Indicador
            etiqueta={t('dashboard.indicador.completados')}
            valor={String(indicadores.completados)}
          />
          <Indicador
            etiqueta={t('dashboard.indicador.riesgosAsumidos')}
            valor={String(indicadores.riesgosAsumidos)}
          />
          <IndicadorSatisfaccion satisfaccion={tablero.satisfaccion} />
        </div>
        <Graficos tablero={tablero} />
      </>
    );
  }

  return (
    <>
      <CabeceraPagina
        titulo={t('navegacion.dashboard')}
        subtitulo={
          tablero
            ? t('dashboard.subtitulo', { fecha: tablero.hoy.split('-').reverse().join('/') })
            : t('dashboard.subtituloCargando')
        }
        acciones={
          <CampoSeleccion
            etiqueta={t('dashboard.filtroOrigen')}
            value={origen}
            opciones={[
              { valor: '', etiqueta: t('dashboard.todosLosOrigenes') },
              ...ORIGENES_INFORME.map((valor) => ({
                valor,
                etiqueta: t(`informes.origen.${valor}`),
              })),
            ]}
            onChange={(evento) => {
              setOrigen(evento.target.value);
            }}
          />
        }
      />
      {contenido}
    </>
  );
}
