import { esquemaAnioPlan, type RespuestaReportePaar } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  EstadoVacio,
  Esqueleto,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, CalendarCheck, SearchX } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { useFiltrosUrl } from '../api/filtros-url';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import { rutaPaar, useReportePaar } from './api';
import {
  AccionesDelReporte,
  Cifra,
  Lista,
  SIMBOLO,
  fechaLegible,
  formatoMomento,
} from './componentes';

type Trabajo = RespuestaReportePaar['delMes'][number];

const MESES = Array.from({ length: 12 }, (_, indice) => indice + 1);

const nombreDelMes = (mes: number): string =>
  new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, mes - 1, 1)),
  );

function TablaDeTrabajos<T extends Trabajo>({
  filas,
  descripcion,
  extra,
}: {
  filas: readonly T[];
  descripcion: string;
  extra?: ColumnaTabla<T>;
}) {
  const columnas: ColumnaTabla<T>[] = [
    { clave: 'codigo', titulo: t('reportes.paar.tabla.codigo'), celda: (fila) => fila.codigo },
    { clave: 'nombre', titulo: t('reportes.paar.tabla.trabajo'), celda: (fila) => fila.nombre },
    {
      clave: 'estado',
      titulo: t('reportes.paar.tabla.estado'),
      celda: (fila) => t(`reportes.paar.estado.${fila.estado}`),
    },
    {
      clave: 'meses',
      titulo: t('reportes.paar.tabla.meses'),
      celda: (fila) =>
        fila.mesInicio === fila.mesFin
          ? nombreDelMes(fila.mesInicio)
          : t('reportes.paar.mesesRango', {
              desde: nombreDelMes(fila.mesInicio),
              hasta: nombreDelMes(fila.mesFin),
            }),
    },
    ...(extra ? [extra] : []),
  ];
  return (
    <Tabla
      descripcion={descripcion}
      columnas={columnas}
      filas={filas}
      clave={(fila) => fila.codigo}
    />
  );
}

/**
 * Resumen mensual del PAAR (R3): cómo va el plan contra lo que ya debía estar terminado, qué sigue en los próximos
 * meses y qué espera una decisión. El mes del corte se elige en la propia pantalla y queda en la dirección.
 */
export default function PaginaReportePaar() {
  const { anio: anioTexto = '' } = useParams();
  const anio = esquemaAnioPlan.safeParse(anioTexto);
  const [filtro, actualizarFiltro] = useFiltrosUrl<{ mes: string }>({ mes: '' });
  const mes = filtro.mes === '' ? undefined : Number(filtro.mes);
  const consulta = useReportePaar(anio.success ? anio.data : 0, mes);
  const reporte = consulta.data;
  useMigas([{ texto: t('reportes.paar.titulo', { anio: anioTexto }) }]);

  const volver = (
    <p className="informes__migas reporte__no-imprimir">
      <Link to="/reportes">{t('reportes.informe.volver')}</Link>
    </p>
  );
  if (!anio.success) {
    return (
      <>
        {volver}
        <EstadoVacio icono={<SearchX size={32} />} titulo={t('reportes.paar.noExiste')} />
      </>
    );
  }
  if (consulta.isPending) {
    return <Esqueleto forma="lineas" etiqueta={t('reportes.informe.cargando')} />;
  }
  if (consulta.isError || !reporte) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.estado === 404;
    return (
      <>
        {volver}
        <EstadoVacio
          icono={noExiste ? <SearchX size={32} /> : <AlertCircle size={32} />}
          titulo={noExiste ? t('reportes.paar.noExiste') : t('reportes.informe.error')}
          {...(noExiste
            ? { descripcion: t('reportes.paar.noExisteDescripcion') }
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

  const { avance } = reporte;
  return (
    <article className="reporte">
      {volver}
      <CabeceraPagina
        titulo={t('reportes.paar.titulo', { anio: reporte.anio })}
        subtitulo={t('reportes.paar.subtitulo', {
          mes: nombreDelMes(reporte.mes),
          fecha: fechaLegible(reporte.hoy),
        })}
        acciones={
          <div className="reporte__acciones reporte__no-imprimir">
            <CampoSeleccion
              etiqueta={t('reportes.paar.mesDelCorte')}
              value={String(reporte.mes)}
              opciones={MESES.map((valor) => ({
                valor: String(valor),
                etiqueta: nombreDelMes(valor),
              }))}
              onChange={(evento) => {
                actualizarFiltro({ mes: evento.target.value });
              }}
            />
            <AccionesDelReporte ruta={rutaPaar(reporte.anio, reporte.mes)} />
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
        </dl>
      </Tarjeta>

      <Tarjeta titulo={t('reportes.informe.seccion.resumen')}>
        <Lista textos={reporte.resumen} vacio={t('reportes.informe.sinResumen')} />
      </Tarjeta>

      <Tarjeta titulo={t('reportes.informe.seccion.indicadores')}>
        <dl className="reporte__cifras">
          <Cifra
            etiqueta={t('reportes.paar.indicadores.avance')}
            valor={avance.porcentaje === null ? '—' : `${String(avance.porcentaje)} %`}
            atencion={avance.semaforo === 'rojo'}
            detalle={
              avance.porcentaje === null
                ? t('reportes.informe.indicadores.sinBase')
                : `${t('dashboard.base', { parte: avance.ejecutadas, total: avance.planificadas })}${
                    avance.meta !== null && avance.operador !== null
                      ? ` · ${t('dashboard.meta', { operador: SIMBOLO[avance.operador], meta: avance.meta })}`
                      : ''
                  }`
            }
          />
          <Cifra
            etiqueta={t('reportes.paar.indicadores.atrasados')}
            valor={String(reporte.atrasadas.length)}
            atencion={reporte.atrasadas.length > 0}
          />
          <Cifra
            etiqueta={t('reportes.paar.indicadores.vigentes')}
            valor={String(reporte.vigentes)}
            detalle={t('reportes.paar.indicadores.ejecutadas', {
              cantidad: reporte.ejecutadasEnElAnio,
            })}
          />
          <Cifra
            etiqueta={t('reportes.paar.indicadores.solicitudes')}
            valor={String(reporte.solicitudes.length)}
            atencion={reporte.solicitudes.length > 0}
          />
          <Cifra
            etiqueta={t('reportes.paar.indicadores.noPlanificadas')}
            valor={String(reporte.noPlanificadas)}
          />
        </dl>
      </Tarjeta>

      <Tarjeta titulo={t('reportes.informe.seccion.conclusiones')}>
        <Lista textos={reporte.conclusiones} vacio={t('reportes.informe.sinConclusiones')} />
      </Tarjeta>
      <Tarjeta titulo={t('reportes.informe.seccion.recomendaciones')}>
        <Lista textos={reporte.recomendaciones} vacio={t('reportes.informe.sinRecomendaciones')} />
      </Tarjeta>

      <Tarjeta titulo={t('reportes.paar.seccion.atrasados')}>
        {reporte.atrasadas.length === 0 ? (
          <p className="dashboard__vacio">{t('reportes.paar.sinAtrasados')}</p>
        ) : (
          <TablaDeTrabajos
            filas={reporte.atrasadas}
            descripcion={t('reportes.paar.seccion.atrasados')}
            extra={{
              clave: 'atraso',
              titulo: t('reportes.paar.tabla.atraso'),
              alineacion: 'derecha',
              celda: (fila) => String(fila.mesesDeAtraso),
            }}
          />
        )}
      </Tarjeta>
      <Tarjeta titulo={t('reportes.paar.seccion.delMes')}>
        {reporte.delMes.length === 0 ? (
          <p className="dashboard__vacio">{t('reportes.paar.sinDelMes')}</p>
        ) : (
          <TablaDeTrabajos filas={reporte.delMes} descripcion={t('reportes.paar.seccion.delMes')} />
        )}
      </Tarjeta>
      <Tarjeta titulo={t('reportes.paar.seccion.proximas')}>
        {reporte.proximas.length === 0 ? (
          <p className="dashboard__vacio">{t('reportes.paar.sinProximas')}</p>
        ) : (
          <TablaDeTrabajos
            filas={reporte.proximas}
            descripcion={t('reportes.paar.seccion.proximas')}
          />
        )}
      </Tarjeta>

      {reporte.solicitudes.length > 0 ? (
        <Tarjeta titulo={t('reportes.paar.seccion.solicitudes')}>
          <Tabla
            descripcion={t('reportes.paar.seccion.solicitudes')}
            columnas={[
              {
                clave: 'tipo',
                titulo: t('reportes.paar.tabla.tipo'),
                celda: (fila) => t(`reportes.paar.tipoSolicitud.${fila.tipo}`),
              },
              {
                clave: 'trabajo',
                titulo: t('reportes.paar.tabla.trabajo'),
                celda: (fila) => fila.codigoActividad ?? '—',
              },
              {
                clave: 'motivo',
                titulo: t('reportes.paar.tabla.motivo'),
                celda: (fila) => fila.motivo,
              },
              {
                clave: 'fecha',
                titulo: t('reportes.paar.tabla.solicitadaEl'),
                celda: (fila) => fechaLegible(fila.solicitadaEl),
              },
              {
                clave: 'dias',
                titulo: t('reportes.paar.tabla.diasEsperando'),
                alineacion: 'derecha',
                celda: (fila) => String(fila.diasEsperando),
              },
            ]}
            filas={reporte.solicitudes}
            clave={(fila) =>
              `${fila.tipo}-${fila.codigoActividad ?? ''}-${fila.solicitadaEl}-${fila.motivo}`
            }
          />
        </Tarjeta>
      ) : null}

      {reporte.obligatoriasSinTrabajo.length > 0 ? (
        <Tarjeta titulo={t('reportes.paar.seccion.obligatorias')}>
          <Tabla
            descripcion={t('reportes.paar.seccion.obligatorias')}
            columnas={[
              { clave: 'codigo', titulo: t('reportes.paar.tabla.codigo'), celda: (f) => f.codigo },
              { clave: 'nombre', titulo: t('reportes.paar.tabla.unidad'), celda: (f) => f.nombre },
              { clave: 'nivel', titulo: t('reportes.paar.tabla.nivel'), celda: (f) => f.nivel },
              {
                clave: 'justificacion',
                titulo: t('reportes.paar.tabla.justificacion'),
                celda: (f) =>
                  f.justificada
                    ? t('reportes.paar.conJustificacion')
                    : t('reportes.paar.sinJustificar'),
              },
            ]}
            filas={reporte.obligatoriasSinTrabajo}
            clave={(fila) => fila.codigo}
          />
        </Tarjeta>
      ) : null}

      <p className="reporte__pie">
        <CalendarCheck size={14} aria-hidden="true" />{' '}
        {t('reportes.informe.pie', {
          fecha: formatoMomento.format(new Date(reporte.generadoEn)),
          persona: reporte.generadoPor,
        })}
        <br />
        {t('reportes.paar.notaReglas')}
      </p>
    </article>
  );
}
