import type { PasoInstalacion, RespuestaEstadoInstalacion } from '@sigaud/shared';
import { Pasos } from '@sigaud/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ErrorApi, solicitar } from '../api/cliente';
import { mensajeDeError, t } from '../i18n/textos';
import { guardarToken, leerTokenGuardado } from './api';
import { MensajeError } from './comun';
import { PasoBaseDatos } from './PasoBaseDatos';
import { PasoBienvenida } from './PasoBienvenida';
import { PasoCooperativa } from './PasoCooperativa';
import { PasoCuenta } from './PasoCuenta';
import { PasoInstalacion as PasoInstalacionBd } from './PasoInstalacion';
import { PasoListo } from './PasoListo';
import { PasoOpcional } from './PasoOpcional';
import { PasoRequisitos } from './PasoRequisitos';

const PASOS = [
  'bienvenida',
  'requisitos',
  'baseDatos',
  'instalacion',
  'cooperativa',
  'administrador',
  'jefatura',
  'opcional',
  'listo',
] as const;
type ClavePaso = (typeof PASOS)[number];

/** Primer paso pendiente según lo que el servidor ya completó; permite retomar tras recargar la página. */
export function pasoParaRetomar(completos: readonly PasoInstalacion[]): ClavePaso {
  if (!completos.includes('base_datos')) return 'requisitos';
  if (!completos.includes('organizacion')) return 'cooperativa';
  if (!completos.includes('administrador')) return 'administrador';
  if (!completos.includes('jefatura')) return 'jefatura';
  return 'opcional';
}

type Fase =
  | { tipo: 'cargando' }
  | { tipo: 'instalado' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'asistente'; completos: readonly PasoInstalacion[] };

/** Asistente de instalación (T-201b, 10 §3.4): nueve pasos que usan las rutas de `/instalacion` con el token. */
export function PaginaInstalacion() {
  const [fase, setFase] = useState<Fase>({ tipo: 'cargando' });
  const [token, setToken] = useState(leerTokenGuardado);
  const [pasoElegido, setPaso] = useState<ClavePaso | undefined>(undefined);

  useEffect(() => {
    let vigente = true;
    solicitar<RespuestaEstadoInstalacion>('GET', '/instalacion/estado', {
      sinAvisoDeExpiracion: true,
    })
      .then((estado) => {
        if (!vigente) return;
        if (estado.bloqueado) setFase({ tipo: 'instalado' });
        else setFase({ tipo: 'asistente', completos: estado.pasosCompletos });
      })
      .catch((error: unknown) => {
        if (!vigente) return;
        // En modo normal el asistente no existe (404): la instalación ya terminó.
        if (error instanceof ErrorApi && error.estado === 404) setFase({ tipo: 'instalado' });
        else
          setFase({
            tipo: 'error',
            mensaje: mensajeDeError(error instanceof ErrorApi ? error.codigo : 'ERROR_INTERNO'),
          });
      });
    return () => {
      vigente = false;
    };
  }, []);

  // Con un token recordado de esta pestaña se retoma donde se quedó el servidor (el token se vuelve a comprobar en cada llamada).
  const paso: ClavePaso =
    pasoElegido ??
    (fase.tipo === 'asistente' && token !== '' ? pasoParaRetomar(fase.completos) : 'bienvenida');

  const siguiente = (): void => {
    const indice = PASOS.indexOf(paso);
    setPaso(PASOS[Math.min(indice + 1, PASOS.length - 1)] ?? 'listo');
  };

  function contenido() {
    if (fase.tipo === 'cargando') return <p role="status">{t('comun.cargando')}</p>;
    if (fase.tipo === 'error') return <MensajeError texto={fase.mensaje} />;
    if (fase.tipo === 'instalado') {
      return (
        <div className="ingreso__formulario">
          <h2>{t('instalacion.yaInstalado.titulo')}</h2>
          <p>{t('instalacion.yaInstalado.descripcion')}</p>
          <Link className="sg-boton sg-boton--primario asistente__enlace" to="/ingreso">
            {t('instalacion.yaInstalado.ir')}
          </Link>
        </div>
      );
    }
    switch (paso) {
      case 'bienvenida':
        return (
          <PasoBienvenida
            alValidar={(valido) => {
              guardarToken(valido);
              setToken(valido);
              setPaso(pasoParaRetomar(fase.completos));
            }}
          />
        );
      case 'requisitos':
        return <PasoRequisitos token={token} alContinuar={siguiente} />;
      case 'baseDatos':
        return <PasoBaseDatos token={token} alContinuar={siguiente} />;
      case 'instalacion':
        return (
          <PasoInstalacionBd
            token={token}
            alContinuar={siguiente}
            alVolver={() => {
              setPaso('baseDatos');
            }}
          />
        );
      case 'cooperativa':
        return <PasoCooperativa token={token} alContinuar={siguiente} />;
      case 'administrador':
        return <PasoCuenta token={token} alContinuar={siguiente} cuenta="administrador" />;
      case 'jefatura':
        return <PasoCuenta token={token} alContinuar={siguiente} cuenta="jefatura" />;
      case 'opcional':
        return <PasoOpcional token={token} alContinuar={siguiente} />;
      case 'listo':
        return <PasoListo token={token} />;
    }
  }

  const indice = PASOS.indexOf(paso);
  return (
    <main className="ingreso">
      <section className="ingreso__panel asistente" aria-labelledby="asistente-titulo">
        <h1 id="asistente-titulo" className="ingreso__marca">
          {t('instalacion.titulo')}
        </h1>
        <p className="ingreso__subtitulo">{t('instalacion.subtitulo')}</p>
        {fase.tipo === 'asistente' ? (
          <>
            <div className="asistente__pasos">
              <Pasos
                descripcion={t('instalacion.pasosDescripcion')}
                actual={indice}
                pasos={PASOS.map((clave) => ({ titulo: t(`instalacion.pasos.${clave}`) }))}
              />
            </div>
            <p className="asistente__contador">
              {`${String(indice + 1)} / ${String(PASOS.length)} · ${t(`instalacion.pasos.${paso}`)}`}
            </p>
          </>
        ) : null}
        {/* Con `key` cada paso empieza limpio: si no, el formulario de la Jefatura heredaría los datos del Administrador. */}
        <div key={paso}>{contenido()}</div>
      </section>
    </main>
  );
}
