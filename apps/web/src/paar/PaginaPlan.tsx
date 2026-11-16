import { Boton, CabeceraPagina, EstadoVacio, Pasos, Pestanas, Esqueleto } from '@sigaud/ui';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { usePestanaUrl } from '../api/filtros-url';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import { AccionesPlan } from './AccionesPlan';
import { usePlan } from './api';
import { PestanaActividades } from './PestanaActividades';
import { PestanaCambios } from './PestanaCambios';
import { PestanaCronograma } from './PestanaCronograma';
import { PestanaIndicadores } from './PestanaIndicadores';
import { PestanaMatriz } from './PestanaMatriz';
import { PestanaRecursos } from './PestanaRecursos';
import { PestanaResumen } from './PestanaResumen';

const PESTANAS = [
  'resumen',
  'matriz',
  'cronograma',
  'actividades',
  'recursos',
  'indicadores',
  'cambios',
] as const;

const ETAPA = { borrador: 0, aprobado: 1, enviado: 2 } as const;

/** Detalle de un plan anual: estado, acciones y las pestañas Resumen, Matriz de riesgos, Cronograma, Actividades y Recursos. */
export default function PaginaPlan() {
  const { anio: textoAnio } = useParams();
  const anio = Number(textoAnio);
  const consulta = usePlan(anio);
  useMigas(Number.isNaN(anio) ? [] : [{ texto: t('paar.migaPlan', { anio }) }]);
  const [pestana, setPestana] = usePestanaUrl(PESTANAS, 'resumen');

  const volver = (
    <Link className="sg-boton sg-boton--secundario asistente__enlace" to="/paar">
      <ArrowLeft size={16} aria-hidden="true" /> {t('comun.volver')}
    </Link>
  );

  if (consulta.isPending) {
    return <Esqueleto forma="lineas" etiqueta={t('paar.cargando')} />;
  }
  if (consulta.isError) {
    const noExiste = consulta.error instanceof ErrorApi && consulta.error.estado === 404;
    return (
      <>
        <CabeceraPagina titulo={t('navegacion.paar')} acciones={volver} />
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={noExiste ? t('errores.NO_ENCONTRADO') : t('paar.errorCarga')}
          accion={
            noExiste ? undefined : (
              <Boton
                onClick={() => {
                  void consulta.refetch();
                }}
              >
                {t('paar.reintentar')}
              </Boton>
            )
          }
        />
      </>
    );
  }

  const plan = consulta.data;
  return (
    <>
      <CabeceraPagina
        titulo={`${t('navegacion.paar')} ${String(plan.anio)}`}
        subtitulo={t('paar.subtitulo')}
        acciones={
          <>
            {volver}
            <AccionesPlan plan={plan} />
          </>
        }
      />
      <div className="paar__pasos">
        <Pasos
          descripcion={t('paar.pasos.descripcion')}
          actual={ETAPA[plan.estado]}
          pasos={[
            { titulo: t('paar.pasos.borrador'), subtitulo: t('paar.pasos.borradorSub') },
            { titulo: t('paar.pasos.aprobado'), subtitulo: t('paar.pasos.aprobadoSub') },
            { titulo: t('paar.pasos.enviado'), subtitulo: t('paar.pasos.enviadoSub') },
          ]}
        />
      </div>
      <Pestanas
        descripcion={t('paar.pestana.descripcion')}
        valor={pestana}
        alCambiar={setPestana}
        elementos={[
          {
            valor: 'resumen',
            etiqueta: t('paar.pestana.resumen'),
            contenido: <PestanaResumen plan={plan} />,
          },
          {
            valor: 'matriz',
            etiqueta: t('paar.pestana.matriz'),
            contenido: <PestanaMatriz plan={plan} />,
          },
          {
            valor: 'cronograma',
            etiqueta: t('paar.pestana.cronograma'),
            contenido: <PestanaCronograma plan={plan} />,
          },
          {
            valor: 'actividades',
            etiqueta: t('paar.pestana.actividades'),
            contenido: <PestanaActividades plan={plan} />,
          },
          {
            valor: 'recursos',
            etiqueta: t('paar.pestana.recursos'),
            contenido: <PestanaRecursos plan={plan} />,
          },
          {
            valor: 'indicadores',
            etiqueta: t('paar.pestana.indicadores'),
            contenido: <PestanaIndicadores plan={plan} />,
          },
          {
            valor: 'cambios',
            etiqueta: t('paar.pestana.cambios'),
            contenido: <PestanaCambios plan={plan} />,
          },
        ]}
      />
    </>
  );
}
