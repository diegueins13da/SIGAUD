import { Boton, CabeceraPagina, EstadoVacio, Pestanas, Esqueleto } from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';
import { usePestanaUrl } from '../api/filtros-url';
import { t } from '../i18n/textos';
import { useConfiguracion } from './api';
import { PestanaAprobacion } from './PestanaAprobacion';
import { PestanaCooperativa } from './PestanaCooperativa';
import { PestanaEquipo } from './PestanaEquipo';
import { PestanaMetodologia } from './PestanaMetodologia';
import { PestanaNormativas } from './PestanaNormativas';
import { PestanaRoles } from './PestanaRoles';

/** Pantalla «Configuración» de la Jefatura de Auditoría (Hito 3, RF-90 a RF-97). */
const PESTANAS = [
  'cooperativa',
  'equipo',
  'metodologia',
  'normativas',
  'aprobacion',
  'roles',
] as const;

export default function PaginaConfiguracion() {
  const consulta = useConfiguracion();
  const [pestana, setPestana] = usePestanaUrl(PESTANAS, 'cooperativa');
  const configuracion = consulta.data;

  return (
    <>
      <CabeceraPagina
        titulo={t('navegacion.configuracion')}
        subtitulo={t('configuracion.subtitulo')}
      />
      {consulta.isPending ? (
        <Esqueleto forma="lineas" etiqueta={t('configuracion.cargando')} />
      ) : null}
      {consulta.isError ? (
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('configuracion.errorCarga')}
          accion={
            <Boton
              onClick={() => {
                void consulta.refetch();
              }}
            >
              {t('configuracion.reintentar')}
            </Boton>
          }
        />
      ) : null}
      {configuracion ? (
        <Pestanas
          descripcion={t('configuracion.pestanas')}
          valor={pestana}
          alCambiar={setPestana}
          elementos={[
            {
              valor: 'cooperativa',
              etiqueta: t('configuracion.pestana.cooperativa'),
              contenido: <PestanaCooperativa organizacion={configuracion.organizacion} />,
            },
            {
              valor: 'equipo',
              etiqueta: t('configuracion.pestana.equipo'),
              contenido: <PestanaEquipo equipo={configuracion.equipo} />,
            },
            {
              valor: 'metodologia',
              etiqueta: t('configuracion.pestana.metodologia'),
              contenido: (
                <PestanaMetodologia escala={configuracion.escala} niveles={configuracion.niveles} />
              ),
            },
            {
              valor: 'normativas',
              etiqueta: t('configuracion.pestana.normativas'),
              contenido: (
                <PestanaNormativas
                  actividades={configuracion.actividadesNormativas}
                  indicadores={configuracion.indicadores}
                  equipo={configuracion.equipo}
                />
              ),
            },
            {
              valor: 'aprobacion',
              etiqueta: t('configuracion.pestana.aprobacion'),
              contenido: <PestanaAprobacion aprobacion={configuracion.aprobacion} />,
            },
            {
              valor: 'roles',
              etiqueta: t('configuracion.pestana.roles'),
              contenido: <PestanaRoles roles={configuracion.roles} />,
            },
          ]}
        />
      ) : null}
    </>
  );
}
