import { Boton, PanelLateral } from '@sigaud/ui';
import { t } from '../i18n/textos';
import { useHallazgo } from './api';
import { DetalleHallazgo } from './PaginaHallazgo';

/**
 * Panel lateral con el detalle de un hallazgo (RF-52, 06 §4): se abre desde la lista sin salir de ella y trae las
 * mismas secciones y acciones que la pantalla completa.
 */
export function PanelHallazgo({ id, alCerrar }: { id: string; alCerrar: () => void }) {
  const consulta = useHallazgo(id, true);
  if (consulta.data) return <DetalleHallazgo hallazgo={consulta.data} enPanel={{ alCerrar }} />;
  return (
    <PanelLateral abierto alCerrar={alCerrar} titulo={t('hallazgos.detalle.cargando')}>
      {consulta.isError ? (
        <>
          <p role="alert">{t('hallazgos.detalle.errorCarga')}</p>
          <Boton
            onClick={() => {
              void consulta.refetch();
            }}
          >
            {t('hallazgos.reintentar')}
          </Boton>
        </>
      ) : (
        <p role="status">{t('hallazgos.detalle.cargando')}</p>
      )}
    </PanelLateral>
  );
}
