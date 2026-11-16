import type { RespuestaReporteVencidos } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  EstadoVacio,
  Esqueleto,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router';
import { BarrasHorizontales } from '../dashboard/graficos';
import { RiesgoDeHallazgo, textoDeEstado } from '../hallazgos/Etiquetas';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import { RUTA_VENCIDOS, useReporteVencidos } from './api';
import { AccionesDelReporte, Cifra, Lista, fechaLegible, formatoMomento } from './componentes';

type FilaVencida = RespuestaReporteVencidos['vencidos'][number];

const TONO_DE_NIVEL = { area: 'por_vencer', escalar: 'vencido', organo: 'rojo' } as const;

/**
 * Vencidos y escalamiento (R4): lo atrasado, a quién le toca actuar según los niveles de la regla de alertas de la
 * cooperativa y qué conviene hacer. Las frases salen de reglas explícitas sobre las cifras, no de un texto libre.
 */
export default function PaginaReporteVencidos() {
  const consulta = useReporteVencidos();
  const reporte = consulta.data;
  useMigas([{ texto: t('reportes.vencidos.titulo') }]);

  const volver = (
    <p className="informes__migas reporte__no-imprimir">
      <Link to="/reportes">{t('reportes.informe.volver')}</Link>
    </p>
  );
  if (consulta.isPending) {
    return <Esqueleto forma="lineas" etiqueta={t('reportes.informe.cargando')} />;
  }
  if (consulta.isError || !reporte) {
    return (
      <>
        {volver}
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('reportes.informe.error')}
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
      </>
    );
  }

  const { indicadores, umbrales } = reporte;
  const columnas: ColumnaTabla<FilaVencida>[] = [
    {
      clave: 'codigo',
      titulo: t('hallazgos.lista.codigo'),
      celda: (fila) => (
        <Link className="sg-codigo sg-codigo--enlace" to={`/hallazgos/${fila.id}`}>
          {fila.codigo}
        </Link>
      ),
    },
    { clave: 'informe', titulo: t('hallazgos.lista.informe'), celda: (fila) => fila.informe },
    {
      clave: 'riesgo',
      titulo: t('hallazgos.lista.riesgo'),
      celda: (fila) => <RiesgoDeHallazgo riesgo={fila.riesgo} />,
    },
    { clave: 'area', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.area },
    {
      clave: 'fecha',
      titulo: t('hallazgos.lista.fecha'),
      celda: (fila) => fechaLegible(fila.fechaCompromiso),
    },
    {
      clave: 'dias',
      titulo: t('reportes.vencidos.tabla.dias'),
      alineacion: 'derecha',
      celda: (fila) => String(fila.diasVencido),
    },
    {
      clave: 'reprogramaciones',
      titulo: t('reportes.vencidos.tabla.reprogramaciones'),
      alineacion: 'derecha',
      celda: (fila) => String(fila.reprogramaciones),
    },
    {
      clave: 'accion',
      titulo: t('reportes.vencidos.tabla.accion'),
      celda: (fila) => (
        <>
          <Pildora tono={TONO_DE_NIVEL[fila.nivel]}>
            {t(`reportes.vencidos.nivel.${fila.nivel}`)}
          </Pildora>{' '}
          {fila.accion}
        </>
      ),
    },
  ];

  return (
    <article className="reporte">
      {volver}
      <CabeceraPagina
        titulo={t('reportes.vencidos.titulo')}
        subtitulo={t('reportes.vencidos.subtitulo', { fecha: fechaLegible(reporte.hoy) })}
        acciones={<AccionesDelReporte ruta={RUTA_VENCIDOS} />}
      />

      <Tarjeta titulo={t('reportes.informe.seccion.alcance')}>
        <dl className="reporte__ficha">
          <div>
            <dt>{t('reportes.informe.organizacion')}</dt>
            <dd>{reporte.organizacion}</dd>
          </div>
          <div>
            <dt>{t('reportes.informe.objetivo')}</dt>
            <dd>{reporte.objetivo}</dd>
          </div>
        </dl>
      </Tarjeta>

      <Tarjeta titulo={t('reportes.informe.seccion.resumen')}>
        <Lista textos={reporte.resumen} vacio={t('reportes.informe.sinResumen')} />
      </Tarjeta>

      <Tarjeta titulo={t('reportes.informe.seccion.indicadores')}>
        <dl className="reporte__cifras">
          <Cifra
            etiqueta={t('reportes.vencidos.indicadores.vencidos')}
            valor={String(indicadores.vencidos)}
            atencion={indicadores.vencidos > 0}
            detalle={t('reportes.vencidos.indicadores.deAbiertos', {
              abiertos: indicadores.abiertos,
            })}
          />
          <Cifra
            etiqueta={t('reportes.vencidos.indicadores.escalamiento', {
              dias: umbrales.escalamientoDias,
            })}
            valor={String(indicadores.enEscalamiento)}
            atencion={indicadores.enEscalamiento > 0}
          />
          <Cifra
            etiqueta={t('reportes.vencidos.indicadores.organo', { dias: umbrales.organoDias })}
            valor={String(indicadores.alOrgano)}
            atencion={indicadores.alOrgano > 0}
          />
          <Cifra
            etiqueta={t('reportes.vencidos.indicadores.riesgoAlto')}
            valor={String(indicadores.riesgoAlto)}
            atencion={indicadores.riesgoAlto > 0}
          />
          <Cifra
            etiqueta={t('reportes.vencidos.indicadores.tercerNivel')}
            valor={String(indicadores.reprogramadosTercerNivel)}
            atencion={indicadores.reprogramadosTercerNivel > 0}
          />
          <Cifra
            etiqueta={t('reportes.vencidos.indicadores.verificaciones')}
            valor={String(indicadores.verificacionesVencidas)}
            atencion={indicadores.verificacionesVencidas > 0}
          />
          <Cifra
            etiqueta={t('reportes.informe.indicadores.decisiones', { dias: umbrales.decisionDias })}
            valor={String(indicadores.decisionesEstancadas)}
            atencion={indicadores.decisionesEstancadas > 0}
          />
        </dl>
      </Tarjeta>

      {indicadores.vencidos > 0 ? (
        <div className="reporte__dos-columnas">
          <Tarjeta titulo={t('reportes.vencidos.seccion.antiguedad')}>
            <BarrasHorizontales
              barras={reporte.tramos.map((fila) => ({
                clave: fila.tramo,
                etiqueta: t(`dashboard.tramo.${fila.tramo}`),
                valor: fila.cantidad,
                color: 'var(--estado-vencido-punto)',
              }))}
            />
          </Tarjeta>
          <Tarjeta titulo={t('reportes.vencidos.seccion.areas')}>
            <BarrasHorizontales
              barras={reporte.porArea.map((fila) => ({
                clave: fila.nombre,
                etiqueta: fila.nombre,
                valor: fila.vencidos,
                color: 'var(--estado-vencido-punto)',
              }))}
              textoDestacado={(barra) => {
                const fila = reporte.porArea.find((a) => a.nombre === barra.clave);
                return t('reportes.vencidos.areaDetalle', {
                  abiertos: fila?.abiertos ?? 0,
                  dias: fila?.masAntiguoDias ?? 0,
                });
              }}
            />
          </Tarjeta>
        </div>
      ) : null}

      <Tarjeta titulo={t('reportes.informe.seccion.conclusiones')}>
        <Lista textos={reporte.conclusiones} vacio={t('reportes.informe.sinConclusiones')} />
      </Tarjeta>
      <Tarjeta titulo={t('reportes.informe.seccion.recomendaciones')}>
        <Lista textos={reporte.recomendaciones} vacio={t('reportes.informe.sinRecomendaciones')} />
      </Tarjeta>

      <Tarjeta titulo={t('reportes.vencidos.seccion.vencidos')}>
        <Tabla
          descripcion={t('reportes.vencidos.seccion.vencidos')}
          columnas={columnas}
          filas={reporte.vencidos}
          clave={(fila) => fila.id}
          vacio={
            <EstadoVacio
              icono={<CheckCircle2 size={32} />}
              titulo={t('reportes.vencidos.sinVencidos')}
            />
          }
        />
      </Tarjeta>

      {reporte.verificaciones.length > 0 ? (
        <Tarjeta titulo={t('reportes.vencidos.seccion.verificaciones')}>
          <Tabla
            descripcion={t('reportes.vencidos.seccion.verificaciones')}
            columnas={[
              { clave: 'hallazgo', titulo: t('hallazgos.lista.codigo'), celda: (f) => f.hallazgo },
              { clave: 'informe', titulo: t('hallazgos.lista.informe'), celda: (f) => f.informe },
              { clave: 'area', titulo: t('hallazgos.lista.area'), celda: (f) => f.area },
              {
                clave: 'vence',
                titulo: t('reportes.vencidos.tabla.venciaEl'),
                celda: (f) => fechaLegible(f.venceEl),
              },
              {
                clave: 'dias',
                titulo: t('reportes.vencidos.tabla.diasVencida'),
                alineacion: 'derecha',
                celda: (f) => String(f.diasVencida),
              },
            ]}
            filas={reporte.verificaciones}
            clave={(fila) => fila.hallazgo}
          />
        </Tarjeta>
      ) : null}

      {reporte.enEspera.length > 0 ? (
        <Tarjeta titulo={t('reportes.vencidos.seccion.enEspera')}>
          <Tabla
            descripcion={t('reportes.vencidos.seccion.enEspera')}
            columnas={[
              { clave: 'codigo', titulo: t('hallazgos.lista.codigo'), celda: (f) => f.codigo },
              { clave: 'informe', titulo: t('hallazgos.lista.informe'), celda: (f) => f.informe },
              { clave: 'area', titulo: t('hallazgos.lista.area'), celda: (f) => f.area },
              {
                clave: 'estado',
                titulo: t('hallazgos.lista.estado'),
                celda: (f) => textoDeEstado(f.estado),
              },
              {
                clave: 'dias',
                titulo: t('reportes.vencidos.tabla.diasEsperando'),
                alineacion: 'derecha',
                celda: (f) => String(f.dias),
              },
            ]}
            filas={reporte.enEspera}
            clave={(fila) => fila.id}
          />
        </Tarjeta>
      ) : null}

      <p className="reporte__pie">
        {t('reportes.informe.pie', {
          fecha: formatoMomento.format(new Date(reporte.generadoEn)),
          persona: reporte.generadoPor,
        })}
        <br />
        {t('reportes.vencidos.notaReglas')}
      </p>
    </article>
  );
}
