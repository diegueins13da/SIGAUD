import { CabeceraPagina, Modal, Boton } from '@sigaud/ui';
import { useState } from 'react';
import { t } from '../i18n/textos';
import { PestanaAreas } from './PaginaCargos';
import { PestanaPersonas } from './PaginaUsuarios';

/**
 * Personas (ADR-095): una sola pantalla. Las áreas no tienen pestaña propia: se administran en una ventana
 * («Áreas») que se abre desde el botón de la barra de personas. La asignación de responsables se hace desde la
 * fila de cada persona. `/administracion/usuarios` y `/administracion/cargos` redirigen aquí.
 */
export default function PaginaPersonasYAreas() {
  const [areasAbierto, setAreasAbierto] = useState(false);

  return (
    <>
      <CabeceraPagina titulo={t('personas.titulo')} subtitulo={t('personas.subtitulo')} />
      <PestanaPersonas
        alAbrirAreas={() => {
          setAreasAbierto(true);
        }}
      />
      <Modal
        abierto={areasAbierto}
        alCerrar={() => {
          setAreasAbierto(false);
        }}
        titulo={t('personas.areas.titulo')}
        descripcion={t('personas.areas.descripcion')}
        ancho="amplio"
        pie={
          <Boton
            variante="secundario"
            onClick={() => {
              setAreasAbierto(false);
            }}
          >
            {t('personas.areas.cerrar')}
          </Boton>
        }
      >
        {areasAbierto ? <PestanaAreas /> : null}
      </Modal>
    </>
  );
}
