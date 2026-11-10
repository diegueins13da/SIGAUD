import { CabeceraPagina, EstadoVacio } from '@sigaud/ui';
import { Hammer } from 'lucide-react';
import { t } from '../i18n/textos';

/** Pantalla provisional de cada sección: se reemplaza a medida que se construyen los módulos. */
export default function PaginaEnConstruccion({ titulo }: { titulo: string }) {
  return (
    <>
      <CabeceraPagina titulo={titulo} />
      <EstadoVacio
        icono={<Hammer size={32} />}
        titulo={t('shell.enConstruccion.titulo')}
        descripcion={t('shell.enConstruccion.descripcion')}
      />
    </>
  );
}
