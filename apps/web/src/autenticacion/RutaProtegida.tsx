import type { Permiso } from '@sigaud/shared';
import { CabeceraPagina, EstadoVacio } from '@sigaud/ui';
import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router';
import { t } from '../i18n/textos';
import { useSesion } from './sesion';

/** Deja pasar solo a quien tiene una sesión completa; el resto va a la pantalla de ingreso. */
export function RutaProtegida() {
  const { estado } = useSesion();
  if (estado === 'cargando') {
    return (
      <p className="pantalla-carga" role="status">
        {t('comun.cargando')}
      </p>
    );
  }
  if (estado !== 'activa') return <Navigate to="/ingreso" replace />;
  return <Outlet />;
}

/** Muestra el contenido solo si el rol tiene el permiso (la API lo vuelve a validar siempre, 02 §3). */
export function RequierePermiso({ permiso, children }: { permiso: Permiso; children: ReactNode }) {
  const { sesion } = useSesion();
  if (sesion?.permisos.includes(permiso)) return <>{children}</>;
  return <PaginaSinAcceso />;
}

export function PaginaSinAcceso() {
  return (
    <>
      <CabeceraPagina titulo={t('shell.sinAcceso.titulo')} />
      <EstadoVacio
        icono={<Lock size={32} />}
        titulo={t('shell.sinAcceso.titulo')}
        descripcion={t('shell.sinAcceso.descripcion')}
      />
    </>
  );
}
