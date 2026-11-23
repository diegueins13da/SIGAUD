import type { HallazgoDelPanel, RespuestaPanelArea } from '@sigaud/shared';
import { CabeceraPagina, EstadoVacio, Esqueleto, Tarjeta } from '@sigaud/ui';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { AlertaDeHallazgo, RiesgoDeHallazgo, textoDeEstado } from '../hallazgos/Etiquetas';
import { useMiPanel } from './api';
import { BarrasHorizontales } from './graficos';
import { Anillo } from './graficos-modernos';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });
const enFecha = (fecha: string): string => formatoFecha.format(new Date(`${fecha}T00:00:00`));

/** Cuánto falta o cuánto lleva vencido, en palabras. */
function textoDeDias(dias: number | null): string {
  if (dias === null) return t('miPanel.sinFecha');
  if (dias === 0) return t('miPanel.venceHoy');
  if (dias > 0) return t('miPanel.faltan', { dias });
  return t('miPanel.vencidoHace', { dias: Math.abs(dias) });
}

/**
 * Mi panel (Auditado): lo que su área debe hacer y cuándo, con los hallazgos de sus cargos. Es solo de lectura: cada
 * fila lleva al hallazgo, donde se responde, se registra el avance y se suben las evidencias. No compara con otras
 * áreas ni muestra cifras gerenciales.
 */
export default function PaginaMiPanel() {
  const consulta = useMiPanel();
  return (
    <>
      <CabeceraPagina
        titulo={t('miPanel.titulo')}
        subtitulo={
          consulta.data && consulta.data.areas.length > 0
            ? t('miPanel.subtituloAreas', { areas: consulta.data.areas.join(', ') })
            : t('miPanel.subtitulo')
        }
      />
      {consulta.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('miPanel.error')} />
      ) : null}
      {consulta.data ? <Contenido panel={consulta.data} /> : null}
    </>
  );
}

function Indicador({
  etiqueta,
  valor,
  pregunta,
  atencion,
}: {
  etiqueta: string;
  valor: number;
  pregunta: string;
  atencion?: boolean;
}) {
  return (
    <div
      className={`dashboard__indicador${atencion && valor > 0 ? ' dashboard__indicador--atencion' : ''}`}
      role="listitem"
    >
      <p className="dashboard__indicador-etiqueta">{etiqueta}</p>
      <div className="dashboard__indicador-fila">
        <p className="dashboard__indicador-valor">{valor}</p>
      </div>
      <p className="dashboard__indicador-pregunta">{pregunta}</p>
    </div>
  );
}

function Contenido({ panel }: { panel: RespuestaPanelArea }) {
  const { conteos } = panel;
  if (conteos.abiertos + conteos.completados + conteos.riesgosAsumidos === 0) {
    return (
      <EstadoVacio
        icono={<CheckCircle2 size={32} />}
        titulo={t('miPanel.vacio')}
        descripcion={t('miPanel.vacioDescripcion')}
      />
    );
  }
  const cumplimiento = panel.cumplimiento;
  return (
    <>
      <div className="dashboard__indicadores" role="list" aria-label={t('miPanel.resumen')}>
        <Indicador
          etiqueta={t('miPanel.indicador.abiertos')}
          valor={conteos.abiertos}
          pregunta={t('miPanel.indicador.abiertosPregunta')}
        />
        <Indicador
          etiqueta={t('miPanel.indicador.vencidos')}
          valor={conteos.vencidos}
          pregunta={t('miPanel.indicador.vencidosPregunta')}
          atencion
        />
        <Indicador
          etiqueta={t('miPanel.indicador.porVencer')}
          valor={conteos.porVencer}
          pregunta={t('miPanel.indicador.porVencerPregunta')}
          atencion
        />
        <Indicador
          etiqueta={t('miPanel.indicador.porResponder')}
          valor={conteos.sinPlan}
          pregunta={t('miPanel.indicador.porResponderPregunta')}
          atencion
        />
        <Indicador
          etiqueta={t('miPanel.indicador.completados')}
          valor={conteos.completados}
          pregunta={t('miPanel.indicador.completadosPregunta')}
        />
      </div>

      <div className="dashboard__graficos">
        <Tarjeta titulo={t('miPanel.proximos.titulo')} className="dashboard__tarjeta--ancha">
          <p className="dashboard__ayuda">{t('miPanel.proximos.ayuda')}</p>
          {panel.proximos.length === 0 ? (
            <p className="dashboard__vacio">{t('miPanel.proximos.ninguno')}</p>
          ) : (
            <FilasDeHallazgos filas={panel.proximos} />
          )}
        </Tarjeta>

        <Tarjeta titulo={t('miPanel.porResponder.titulo')} className="dashboard__tarjeta--ancha">
          <p className="dashboard__ayuda">{t('miPanel.porResponder.ayuda')}</p>
          {panel.porResponder.length === 0 ? (
            <p className="dashboard__vacio">{t('miPanel.porResponder.ninguno')}</p>
          ) : (
            <FilasDeHallazgos
              filas={panel.porResponder}
              detalle={(fila) =>
                t('miPanel.esperando', {
                  dias: (fila as HallazgoDelPanel & { diasEsperando: number }).diasEsperando,
                })
              }
            />
          )}
        </Tarjeta>

        <Tarjeta titulo={t('miPanel.porEstado.titulo')}>
          {panel.porEstado.length === 0 ? (
            <p className="dashboard__vacio">{t('miPanel.porEstado.ninguno')}</p>
          ) : (
            <BarrasHorizontales
              barras={panel.porEstado.map((fila) => ({
                clave: fila.estado,
                etiqueta: textoDeEstado(fila.estado),
                valor: fila.cantidad,
                color: 'var(--brand-600)',
              }))}
            />
          )}
        </Tarjeta>

        <Tarjeta titulo={t('miPanel.porRiesgo.titulo')}>
          <BarrasHorizontales
            barras={panel.porRiesgo.map((fila) => ({
              clave: fila.riesgo,
              etiqueta: t(`hallazgos.riesgo.${fila.riesgo}`),
              valor: fila.cantidad,
              color:
                fila.riesgo === 'alto'
                  ? 'var(--estado-vencido-punto)'
                  : fila.riesgo === 'medio'
                    ? 'var(--estado-por-vencer-punto)'
                    : 'var(--estado-completado-punto)',
            }))}
          />
        </Tarjeta>

        <Tarjeta titulo={t('miPanel.cumplimiento.titulo')}>
          {cumplimiento.porcentaje === null ? (
            <p className="dashboard__vacio">{t('miPanel.cumplimiento.ninguno')}</p>
          ) : (
            <div className="dashboard__indicador-fila">
              <p className="dashboard__indicador-valor">{cumplimiento.porcentaje} %</p>
              <div className="dashboard__indicador-visual">
                <Anillo
                  valor={cumplimiento.porcentaje}
                  meta={null}
                  tono={cumplimiento.porcentaje >= 80 ? 'verde' : 'amarillo'}
                  texto=""
                  etiqueta={t('miPanel.cumplimiento.anillo', { valor: cumplimiento.porcentaje })}
                />
              </div>
            </div>
          )}
          <p className="dashboard__ayuda">
            {t('miPanel.cumplimiento.detalle', {
              aTiempo: cumplimiento.aTiempo,
              total: cumplimiento.completados,
            })}
          </p>
          <p className="dashboard__ayuda">
            {panel.reprogramaciones.hallazgos === 0
              ? t('miPanel.reprogramaciones.ninguna')
              : t('miPanel.reprogramaciones.detalle', {
                  hallazgos: panel.reprogramaciones.hallazgos,
                  total: panel.reprogramaciones.total,
                })}
          </p>
        </Tarjeta>
      </div>
    </>
  );
}

function FilasDeHallazgos({
  filas,
  detalle,
}: {
  filas: readonly HallazgoDelPanel[];
  detalle?: (fila: HallazgoDelPanel) => string;
}) {
  return (
    <ul className="panel-area__lista">
      {filas.map((fila) => (
        <li key={fila.id} className="panel-area__fila">
          <div className="panel-area__texto">
            <Link to={`/hallazgos/${fila.id}`}>
              <strong>{fila.codigo}</strong>
            </Link>{' '}
            <span>{fila.titulo}</span>
            <span className="dashboard__ayuda">
              {textoDeEstado(fila.estado)}
              {detalle ? ` · ${detalle(fila)}` : ''}
            </span>
          </div>
          <div className="panel-area__marcas">
            <RiesgoDeHallazgo riesgo={fila.riesgo} />
            <AlertaDeHallazgo alerta={fila.alerta} />
            {fila.fechaCompromiso ? (
              <span className="panel-area__fecha">
                {enFecha(fila.fechaCompromiso)} · {textoDeDias(fila.diasRestantes)}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
