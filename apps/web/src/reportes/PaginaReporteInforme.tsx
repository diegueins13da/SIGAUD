import type { RespuestaReporteInforme } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  EstadoVacio,
  Esqueleto,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, Download, FileSpreadsheet, FileText, Printer, SearchX } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { t } from '../i18n/textos';
import { BarrasHorizontales } from '../dashboard/graficos';
import { AlertaDeHallazgo, RiesgoDeHallazgo, textoDeEstado } from '../hallazgos/Etiquetas';
import { useMigas } from '../shell/migas';
import { rutaDeDescarga, useReporteInforme } from './api';

type FilaReporte = RespuestaReporteInforme['hallazgos'][number];

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' });
const formatoMomento = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const fechaLegible = (texto: string | null): string =>
  texto === null
    ? t('informes.detalle.sinDato')
    : formatoFecha.format(new Date(`${texto}T00:00:00Z`));

const SIMBOLO = { '>=': '≥', '<=': '≤' } as const;

function Cifra({
  etiqueta,
  valor,
  detalle,
  atencion = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  atencion?: boolean;
}) {
  return (
    <div className={`reporte__cifra${atencion ? ' reporte__cifra--atencion' : ''}`}>
      <dt>{etiqueta}</dt>
      <dd>
        <strong>{valor}</strong>
        {detalle ? <span>{detalle}</span> : null}
      </dd>
    </div>
  );
}

function Indicadores({ reporte }: { reporte: RespuestaReporteInforme }) {
  const { indicadores } = reporte;
  const fechas = indicadores.cumplimientoDeFechas;
  return (
    <dl className="reporte__cifras">
      <Cifra
        etiqueta={t('reportes.informe.indicadores.hallazgos')}
        valor={String(indicadores.total)}
        detalle={t('reportes.informe.indicadores.abiertosCerrados', {
          abiertos: indicadores.abiertos,
          cerrados: indicadores.cerrados,
        })}
      />
      <Cifra
        etiqueta={t('reportes.informe.indicadores.vencidos')}
        valor={String(indicadores.vencidos)}
        atencion={indicadores.vencidos > 0}
        {...(indicadores.porVencer > 0
          ? {
              detalle: t('reportes.informe.indicadores.porVencer', {
                cantidad: indicadores.porVencer,
              }),
            }
          : {})}
      />
      <Cifra
        etiqueta={t('reportes.informe.indicadores.cumplimiento')}
        valor={fechas.valor === null ? '—' : `${String(fechas.valor)} %`}
        atencion={fechas.semaforo === 'rojo'}
        detalle={
          fechas.valor === null
            ? t('reportes.informe.indicadores.sinBase')
            : `${t('dashboard.base', { parte: fechas.cumplen, total: fechas.exigibles })}${
                fechas.meta !== null && fechas.operador !== null
                  ? ` · ${t('dashboard.meta', { operador: SIMBOLO[fechas.operador], meta: fechas.meta })}`
                  : ''
              }`
        }
      />
      <Cifra
        etiqueta={t('reportes.informe.indicadores.avance')}
        valor={
          indicadores.avancePromedio === null ? '—' : `${String(indicadores.avancePromedio)} %`
        }
        detalle={t('reportes.informe.indicadores.avanceAyuda')}
      />
      <Cifra
        etiqueta={t('reportes.informe.indicadores.sinPlan')}
        valor={String(indicadores.sinPlan)}
        atencion={indicadores.sinPlan > 0}
      />
      <Cifra
        etiqueta={t('reportes.informe.indicadores.reprogramados')}
        valor={String(indicadores.reprogramadosDosOMas)}
        atencion={indicadores.reprogramadosDosOMas > 0}
      />
      <Cifra
        etiqueta={t('reportes.informe.indicadores.decisiones', { dias: reporte.umbralDias })}
        valor={String(indicadores.decisionesEstancadas)}
        atencion={indicadores.decisionesEstancadas > 0}
      />
    </dl>
  );
}

function Lista({ textos, vacio }: { textos: readonly string[]; vacio: string }) {
  return textos.length === 0 ? (
    <p className="dashboard__vacio">{vacio}</p>
  ) : (
    <ul className="reporte__lista">
      {textos.map((texto) => (
        <li key={texto}>{texto}</li>
      ))}
    </ul>
  );
}

const TONO_DE_RIESGO = {
  alto: 'var(--estado-vencido-punto)',
  medio: 'var(--estado-por-vencer-punto)',
  bajo: 'var(--estado-en-plazo-punto)',
} as const;

/**
 * Reporte por informe (RF-81): objetivo, periodo, indicadores, resumen, desviaciones, conclusiones y
 * recomendaciones. Las frases las producen reglas explícitas sobre las cifras de este informe (`dominio/reporte-informe`),
 * no un texto libre. Se imprime o se guarda como PDF desde el navegador, o se descarga en Excel y PDF del servidor.
 */
export default function PaginaReporteInforme() {
  const { id = '' } = useParams();
  const consulta = useReporteInforme(id);
  const reporte = consulta.data;
  useMigas(reporte ? [{ texto: reporte.informe.codigo }] : []);

  if (consulta.isPending) {
    return <Esqueleto forma="lineas" etiqueta={t('reportes.informe.cargando')} />;
  }
  if (consulta.isError || !reporte) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.estado === 404;
    return (
      <>
        <p className="informes__migas">
          <Link to="/reportes">{t('reportes.informe.volver')}</Link>
        </p>
        <EstadoVacio
          icono={noExiste ? <SearchX size={32} /> : <AlertCircle size={32} />}
          titulo={noExiste ? t('reportes.informe.noExiste') : t('reportes.informe.error')}
          {...(noExiste
            ? { descripcion: t('reportes.informe.noExisteDescripcion') }
            : {
                accion: (
                  <Boton
                    onClick={() => {
                      void consulta.refetch();
                    }}
                  >
                    {t('informes.reintentar')}
                  </Boton>
                ),
              })}
        />
      </>
    );
  }

  const columnas: ColumnaTabla<FilaReporte>[] = [
    {
      clave: 'codigo',
      titulo: t('hallazgos.lista.codigo'),
      celda: (fila) => (
        <Link className="sg-codigo sg-codigo--enlace" to={`/hallazgos/${fila.id}`}>
          {fila.codigo}
        </Link>
      ),
    },
    { clave: 'titulo', titulo: t('hallazgos.lista.titulo'), celda: (fila) => fila.titulo },
    {
      clave: 'riesgo',
      titulo: t('hallazgos.lista.riesgo'),
      celda: (fila) => <RiesgoDeHallazgo riesgo={fila.riesgo} />,
    },
    { clave: 'area', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.area },
    {
      clave: 'estado',
      titulo: t('hallazgos.lista.estado'),
      celda: (fila) => (
        <>
          {textoDeEstado(fila.estado)} <AlertaDeHallazgo alerta={fila.alerta} />
        </>
      ),
    },
    {
      clave: 'fecha',
      titulo: t('hallazgos.lista.fecha'),
      celda: (fila) => fechaLegible(fila.fechaCompromiso),
    },
    {
      clave: 'atraso',
      titulo: t('reportes.informe.tabla.atraso'),
      alineacion: 'derecha',
      celda: (fila) => (fila.diasVencido === null ? '—' : String(fila.diasVencido)),
    },
    {
      clave: 'avance',
      titulo: t('hallazgos.lista.avance'),
      alineacion: 'derecha',
      celda: (fila) => `${String(fila.avance)} %`,
    },
  ];

  const areasConHallazgos = reporte.porArea.filter(
    (fila) => fila.abiertos > 0 || fila.vencidos > 0,
  );

  return (
    <article className="reporte">
      <p className="informes__migas reporte__no-imprimir">
        <Link to="/reportes">{t('reportes.informe.volver')}</Link>
      </p>
      <CabeceraPagina
        titulo={t('reportes.informe.titulo', { codigo: reporte.informe.codigo })}
        subtitulo={reporte.informe.asunto}
        acciones={
          <div className="reporte__acciones reporte__no-imprimir">
            <Boton
              variante="secundario"
              icono={<Printer size={16} />}
              onClick={() => {
                window.print();
              }}
            >
              {t('reportes.informe.imprimir')}
            </Boton>
            <a
              className="sg-boton sg-boton--secundario"
              href={rutaDeDescarga(reporte.informe.id, 'xlsx')}
              download
            >
              <FileSpreadsheet size={16} aria-hidden="true" /> {t('reportes.informe.excel')}
            </a>
            <a
              className="sg-boton sg-boton--secundario"
              href={rutaDeDescarga(reporte.informe.id, 'pdf')}
              download
            >
              <Download size={16} aria-hidden="true" /> {t('reportes.informe.pdf')}
            </a>
          </div>
        }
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
          <div>
            <dt>{t('reportes.informe.periodo')}</dt>
            <dd>
              {t('reportes.informe.periodoTexto', {
                desde: fechaLegible(reporte.periodo.desde),
                hasta: fechaLegible(reporte.periodo.hasta),
              })}
              {reporte.periodo.dias === null
                ? ''
                : ` ${t('reportes.informe.periodoDias', { dias: reporte.periodo.dias })}`}
            </dd>
          </div>
        </dl>
      </Tarjeta>

      <Tarjeta titulo={t('reportes.informe.seccion.resumen')}>
        <Lista textos={reporte.resumen} vacio={t('reportes.informe.sinResumen')} />
      </Tarjeta>

      {reporte.indicadores.total > 0 ? (
        <>
          <Tarjeta titulo={t('reportes.informe.seccion.indicadores')}>
            <Indicadores reporte={reporte} />
          </Tarjeta>

          <div className="reporte__dos-columnas">
            <Tarjeta titulo={t('reportes.informe.seccion.riesgo')}>
              <BarrasHorizontales
                barras={reporte.porRiesgo.map((fila) => ({
                  clave: fila.riesgo,
                  etiqueta: t(`hallazgos.riesgo.${fila.riesgo}`),
                  valor: fila.abiertos,
                  color: TONO_DE_RIESGO[fila.riesgo],
                }))}
                textoDestacado={(barra) => {
                  const fila = reporte.porRiesgo.find((f) => f.riesgo === barra.clave);
                  return t('reportes.informe.deTotal', { total: fila?.total ?? 0 });
                }}
              />
            </Tarjeta>
            <Tarjeta titulo={t('reportes.informe.seccion.areas')}>
              {areasConHallazgos.length === 0 ? (
                <p className="dashboard__vacio">{t('reportes.informe.sinAbiertos')}</p>
              ) : (
                <BarrasHorizontales
                  barras={areasConHallazgos.map((fila) => ({
                    clave: fila.nombre,
                    etiqueta: fila.nombre,
                    valor: fila.abiertos,
                    color: 'var(--estado-neutro-punto)',
                    destacado: fila.vencidos,
                    colorDestacado: 'var(--estado-vencido-punto)',
                  }))}
                  textoDestacado={(barra) =>
                    t('reportes.informe.areaDetalle', { vencidos: barra.destacado ?? 0 })
                  }
                />
              )}
            </Tarjeta>
          </div>

          <Tarjeta titulo={t('reportes.informe.seccion.conclusiones')}>
            <Lista textos={reporte.conclusiones} vacio={t('reportes.informe.sinConclusiones')} />
          </Tarjeta>
          <Tarjeta titulo={t('reportes.informe.seccion.recomendaciones')}>
            <Lista
              textos={reporte.recomendaciones}
              vacio={t('reportes.informe.sinRecomendaciones')}
            />
          </Tarjeta>
        </>
      ) : null}

      <Tarjeta titulo={t('reportes.informe.seccion.detalle')}>
        <Tabla
          descripcion={t('reportes.informe.tabla.descripcion')}
          columnas={columnas}
          filas={reporte.hallazgos}
          clave={(fila) => fila.id}
          vacio={
            <EstadoVacio
              icono={<FileText size={32} />}
              titulo={t('reportes.informe.sinHallazgos')}
            />
          }
        />
      </Tarjeta>

      <p className="reporte__pie">
        {t('reportes.informe.pie', {
          fecha: formatoMomento.format(new Date(reporte.generadoEn)),
          persona: reporte.generadoPor,
        })}
        <br />
        {t('reportes.informe.notaReglas')}
      </p>
    </article>
  );
}
