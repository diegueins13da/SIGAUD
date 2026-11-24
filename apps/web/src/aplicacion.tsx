import { CabeceraPagina, EstadoVacio } from '@sigaud/ui';
import { SearchX } from 'lucide-react';
import { lazy, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { PaginaIngreso } from './autenticacion/PaginaIngreso';
import {
  PaginaOlvidoContrasena,
  PaginaRestablecerContrasena,
} from './autenticacion/PaginasContrasena';
import { PaginaSinAcceso, RequierePermiso, RutaProtegida } from './autenticacion/RutaProtegida';
import { useSesion } from './autenticacion/sesion';
import { t } from './i18n/textos';
import { PaginaInstalacion } from './instalacion/PaginaInstalacion';
import { Disposicion } from './shell/Disposicion';
import { ELEMENTOS_NAVEGACION, rutaInicial } from './shell/navegacion';

// Cada sección se carga cuando se visita. Mientras se construyen, todas usan la pantalla provisional.
const PaginaEnConstruccion = lazy(() => import('./paginas/PaginaEnConstruccion'));
const PaginaDashboard = lazy(() => import('./dashboard/PaginaDashboard'));
const PaginaMiPanel = lazy(() => import('./dashboard/PaginaMiPanel'));
const PaginaConfiguracion = lazy(() => import('./configuracion/PaginaConfiguracion'));
const PaginaPaar = lazy(() => import('./paar/PaginaPaar'));
const PaginaPlan = lazy(() => import('./paar/PaginaPlan'));
const PaginaHallazgos = lazy(() => import('./hallazgos/PaginaHallazgos'));
const PaginaHallazgo = lazy(() => import('./hallazgos/PaginaHallazgo'));
const PaginaInformes = lazy(() => import('./informes/PaginaInformes'));
const PaginaInforme = lazy(() => import('./informes/PaginaInforme'));
const PaginaEncuesta = lazy(() => import('./informes/PaginaEncuesta'));
const PaginaBitacora = lazy(() => import('./administracion/PaginaBitacora'));
const PaginaPersonas = lazy(() => import('./administracion/PaginaPersonasYAreas'));
const PaginaCorreo = lazy(() => import('./administracion/PaginaCorreo'));
const PaginaAlmacenamiento = lazy(() => import('./administracion/PaginaAlmacenamiento'));
const PaginaRespaldos = lazy(() => import('./administracion/PaginaRespaldos'));
const PaginaAutenticacion = lazy(() => import('./administracion/PaginaAutenticacion'));
const PaginaReglasAlerta = lazy(() => import('./administracion/PaginaReglasAlerta'));
const PaginaSistema = lazy(() => import('./administracion/PaginaSistema'));
const PaginaTraspaso = lazy(() => import('./administracion/PaginaTraspaso'));
const PaginaTrimestral = lazy(() => import('./trimestral/PaginaTrimestral'));
const PaginaInformeTrimestral = lazy(() => import('./trimestral/PaginaInformeTrimestral'));
const PaginaRevisionAccesos = lazy(() => import('./trimestral/PaginaRevisionAccesos'));
const PaginaReportes = lazy(() => import('./reportes/PaginaReportes'));
const PaginaReporteInforme = lazy(() => import('./reportes/PaginaReporteInforme'));
const PaginaReporteVencidos = lazy(() => import('./reportes/PaginaReporteVencidos'));
const PaginaReportePaar = lazy(() => import('./reportes/PaginaReportePaar'));

function RedirigirAlInicio(): ReactNode {
  const { sesion } = useSesion();
  return <Navigate to={rutaInicial(sesion?.permisos ?? [])} replace />;
}

function PaginaNoEncontrada() {
  return (
    <>
      <CabeceraPagina titulo={t('shell.noEncontrada.titulo')} />
      <EstadoVacio
        icono={<SearchX size={32} />}
        titulo={t('shell.noEncontrada.titulo')}
        descripcion={t('shell.noEncontrada.descripcion')}
      />
    </>
  );
}

/** Rutas de la aplicación. La pantalla de ingreso es pública; el resto exige sesión completa. */
export function Aplicacion() {
  return (
    <Routes>
      <Route path="/ingreso" element={<PaginaIngreso />} />
      <Route path="/olvido-contrasena" element={<PaginaOlvidoContrasena />} />
      <Route path="/restablecer-contrasena" element={<PaginaRestablecerContrasena />} />
      <Route path="/instalacion" element={<PaginaInstalacion />} />
      {/* Enlace del correo de traspaso: público, sin sesión (F-09). */}
      <Route path="/traspaso/:token" element={<PaginaTraspaso />} />
      <Route element={<RutaProtegida />}>
        <Route element={<Disposicion />}>
          <Route index element={<RedirigirAlInicio />} />
          {/* «Por aprobar» y «Mis pendientes» ya no son pantallas (ADR-056): los enlaces viejos llevan al inicio. */}
          <Route path="/por-aprobar" element={<RedirigirAlInicio />} />
          <Route path="/mis-pendientes" element={<RedirigirAlInicio />} />
          {/* «Usuarios y roles» y «Cargos y titulares» se unieron en «Personas y áreas» (ADR-070): los enlaces viejos siguen sirviendo. */}
          <Route
            path="/administracion/usuarios"
            element={<Navigate to="/administracion/personas" replace />}
          />
          <Route
            path="/administracion/cargos"
            element={<Navigate to="/administracion/personas?pestana=areas" replace />}
          />
          {ELEMENTOS_NAVEGACION.map((elemento) => (
            <Route
              key={elemento.ruta}
              path={elemento.ruta}
              element={
                <RequierePermiso permiso={elemento.requiere}>
                  {elemento.clave === 'configuracion' ? (
                    <PaginaConfiguracion />
                  ) : elemento.clave === 'paar' ? (
                    <PaginaPaar />
                  ) : elemento.clave === 'informes' ? (
                    <PaginaInformes />
                  ) : elemento.clave === 'hallazgos' || elemento.clave === 'misHallazgos' ? (
                    <PaginaHallazgos />
                  ) : elemento.clave === 'bitacora' ? (
                    <PaginaBitacora />
                  ) : elemento.clave === 'personas' ? (
                    <PaginaPersonas />
                  ) : elemento.clave === 'correo' ? (
                    <PaginaCorreo />
                  ) : elemento.clave === 'almacenamiento' ? (
                    <PaginaAlmacenamiento />
                  ) : elemento.clave === 'respaldos' ? (
                    <PaginaRespaldos />
                  ) : elemento.clave === 'autenticacion' ? (
                    <PaginaAutenticacion />
                  ) : elemento.clave === 'reglasAlerta' ? (
                    <PaginaReglasAlerta />
                  ) : elemento.clave === 'sistema' ? (
                    <PaginaSistema />
                  ) : elemento.clave === 'trimestral' ? (
                    <PaginaTrimestral />
                  ) : elemento.clave === 'revisionAccesos' ? (
                    <PaginaRevisionAccesos />
                  ) : elemento.clave === 'reportes' ? (
                    <PaginaReportes />
                  ) : elemento.clave === 'miPanel' ? (
                    <PaginaMiPanel />
                  ) : elemento.clave === 'dashboard' ? (
                    <PaginaDashboard />
                  ) : (
                    <PaginaEnConstruccion titulo={t(`navegacion.${elemento.clave}`)} />
                  )}
                </RequierePermiso>
              }
            />
          ))}
          <Route
            path="/paar/:anio"
            element={
              <RequierePermiso permiso="plan.ver">
                <PaginaPlan />
              </RequierePermiso>
            }
          />
          <Route
            path="/hallazgos/:id"
            element={
              <RequierePermiso permiso="hallazgo.ver">
                <PaginaHallazgo />
              </RequierePermiso>
            }
          />
          <Route
            path="/trimestral/:periodo"
            element={
              <RequierePermiso permiso="tablero.ver">
                <PaginaInformeTrimestral />
              </RequierePermiso>
            }
          />
          <Route
            path="/reportes/vencidos"
            element={
              <RequierePermiso permiso="tablero.ver">
                <PaginaReporteVencidos />
              </RequierePermiso>
            }
          />
          <Route
            path="/reportes/paar/:anio"
            element={
              <RequierePermiso permiso="plan.ver">
                <PaginaReportePaar />
              </RequierePermiso>
            }
          />
          <Route
            path="/reportes/informes/:id"
            element={
              <RequierePermiso permiso="informe.ver">
                <PaginaReporteInforme />
              </RequierePermiso>
            }
          />
          <Route
            path="/informes/:id/encuesta"
            element={
              <RequierePermiso permiso="encuesta.responder">
                <PaginaEncuesta />
              </RequierePermiso>
            }
          />
          <Route
            path="/informes/:id"
            element={
              <RequierePermiso permiso="informe.ver">
                <PaginaInforme />
              </RequierePermiso>
            }
          />
          <Route path="/sin-acceso" element={<PaginaSinAcceso />} />
          <Route path="*" element={<PaginaNoEncontrada />} />
        </Route>
      </Route>
    </Routes>
  );
}
