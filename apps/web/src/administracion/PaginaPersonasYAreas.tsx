import { CabeceraPagina, Pestanas } from '@sigaud/ui';
import { useSearchParams } from 'react-router';
import { t } from '../i18n/textos';
import { PestanaAreas } from './PaginaCargos';
import { PestanaPersonas } from './PaginaUsuarios';

/**
 * Personas y áreas (ADR-070): las cuentas con su rol y los cargos con su titular son dos caras de lo mismo (una persona
 * representa un área), así que viven en una sola pantalla con dos pestañas. La pestaña va en la dirección
 * (`?pestana=areas`) para poder enlazarla; `/administracion/usuarios` y `/administracion/cargos` redirigen aquí.
 */
export default function PaginaPersonasYAreas() {
  const [parametros, fijarParametros] = useSearchParams();
  const pestana = parametros.get('pestana') === 'areas' ? 'areas' : 'personas';

  return (
    <>
      <CabeceraPagina titulo={t('personas.titulo')} subtitulo={t('personas.subtitulo')} />
      <Pestanas
        descripcion={t('personas.pestanas.descripcion')}
        valor={pestana}
        alCambiar={(valor) => {
          fijarParametros(valor === 'areas' ? { pestana: 'areas' } : {}, { replace: true });
        }}
        elementos={[
          {
            valor: 'personas',
            etiqueta: t('personas.pestanas.personas'),
            contenido: <PestanaPersonas />,
          },
          { valor: 'areas', etiqueta: t('personas.pestanas.areas'), contenido: <PestanaAreas /> },
        ]}
      />
    </>
  );
}
