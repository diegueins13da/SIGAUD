import type { RespuestaActividad, RespuestaCargoNotificable } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoAreaTexto,
  CampoSeleccion,
  CampoTexto,
  DialogoConfirmacion,
  Modal,
} from '@sigaud/ui';
import { CheckCircle2, Play, RotateCcw, Undo2, Check, X } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan, useCargos } from './api';

type Dialogo = 'iniciar' | 'devolver' | 'cerrar' | 'reabrir' | 'revertir' | undefined;

const rutaDe = (anio: number, actividad: RespuestaActividad, accion: string): string =>
  `/${String(anio)}/actividades/${actividad.id}/${accion}`;

/**
 * Botones de ejecución de una actividad de un plan aprobado (F-02, RF-20), según su estado y los
 * permisos: iniciar, aprobar o devolver el programa, cerrar, revertir el inicio y reabrir.
 */
export function AccionesEjecucion({
  anio,
  actividad,
}: {
  anio: number;
  actividad: RespuestaActividad;
}) {
  const permisos = useSesionActiva().permisos;
  const { ejecutarConAviso } = useCambioPlan();
  const [dialogo, setDialogo] = useState<Dialogo>(undefined);
  const puedeEjecutar = permisos.includes('actividad.iniciar');
  const puedeCerrar = permisos.includes('actividad.cerrar');
  const puedeAprobar = permisos.includes('actividad.aprobar_programa');
  const codigo = actividad.codigo;
  const bloqueada = actividad.cambioPendiente !== null;
  const cerrarDialogo = (): void => {
    setDialogo(undefined);
  };

  const botones = [];
  if (puedeEjecutar && !bloqueada && ['planificada', 'reprogramada'].includes(actividad.estado)) {
    botones.push(
      <BotonIcono
        key="iniciar"
        etiqueta={`${t('paar.ejecucion.iniciar')} ${codigo}`}
        icono={<Play />}
        onClick={() => {
          setDialogo('iniciar');
        }}
      />,
    );
  }
  if (actividad.estado === 'inicio_por_aprobar' && puedeAprobar) {
    botones.push(
      <BotonIcono
        key="aprobar"
        etiqueta={`${t('paar.ejecucion.aprobarPrograma')} ${codigo}`}
        icono={<Check />}
        onClick={() => {
          void ejecutarConAviso(
            { metodo: 'POST', ruta: rutaDe(anio, actividad, 'iniciar/aprobar') },
            t('paar.ejecucion.programaAprobado'),
          );
        }}
      />,
      <BotonIcono
        key="devolver"
        etiqueta={`${t('paar.ejecucion.devolverPrograma')} ${codigo}`}
        icono={<X />}
        variante="peligro"
        onClick={() => {
          setDialogo('devolver');
        }}
      />,
    );
  }
  if (actividad.estado === 'en_ejecucion' && puedeCerrar) {
    botones.push(
      <BotonIcono
        key="cerrar"
        etiqueta={`${t('paar.ejecucion.cerrar')} ${codigo}`}
        icono={<CheckCircle2 />}
        onClick={() => {
          setDialogo('cerrar');
        }}
      />,
    );
  }
  if (['inicio_por_aprobar', 'en_ejecucion'].includes(actividad.estado) && puedeEjecutar) {
    botones.push(
      <BotonIcono
        key="revertir"
        etiqueta={`${t('paar.ejecucion.revertir')} ${codigo}`}
        icono={<Undo2 />}
        onClick={() => {
          setDialogo('revertir');
        }}
      />,
    );
  }
  if (actividad.estado === 'ejecutada' && puedeEjecutar) {
    botones.push(
      <BotonIcono
        key="reabrir"
        etiqueta={`${t('paar.ejecucion.reabrir')} ${codigo}`}
        icono={<RotateCcw />}
        onClick={() => {
          setDialogo('reabrir');
        }}
      />,
    );
  }
  if (botones.length === 0) return null;

  return (
    <>
      {botones}
      {dialogo === 'iniciar' ? (
        <DialogoIniciar anio={anio} actividad={actividad} alCerrar={cerrarDialogo} />
      ) : null}
      {dialogo === 'devolver' ? (
        <DialogoDevolver anio={anio} actividad={actividad} alCerrar={cerrarDialogo} />
      ) : null}
      {dialogo === 'cerrar' ? (
        <DialogoCerrar anio={anio} actividad={actividad} alCerrar={cerrarDialogo} />
      ) : null}
      {dialogo === 'revertir' || dialogo === 'reabrir' ? (
        <DialogoConMotivo
          anio={anio}
          actividad={actividad}
          accion={dialogo === 'revertir' ? 'revertir-inicio' : 'reabrir'}
          alCerrar={cerrarDialogo}
        />
      ) : null}
    </>
  );
}

interface PropiedadesDialogo {
  anio: number;
  actividad: RespuestaActividad;
  alCerrar: () => void;
}

type Independencia = '' | 'sin_conflicto' | 'conflicto';

/** Inicio formal: programa, área a la que se notifica y declaración de independencia (F-02, paso 1). */
function DialogoIniciar({ anio, actividad, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const cargos = useCargos();
  const apruebaPrograma = useSesionActiva().permisos.includes('actividad.aprobar_programa');
  const [programa, setPrograma] = useState('');
  const [cargoId, setCargoId] = useState('');
  const [independencia, setIndependencia] = useState<Independencia>('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  const lista: RespuestaCargoNotificable[] = cargos.data ?? [];
  const completo = programa.trim() !== '' && cargoId !== '' && independencia === 'sin_conflicto';

  async function iniciar(): Promise<void> {
    setError(undefined);
    try {
      await ejecutar(
        {
          metodo: 'POST',
          ruta: rutaDe(anio, actividad, 'iniciar'),
          cuerpo: {
            referenciaPrograma: programa,
            cargoNotificadoId: cargoId,
            independencia: true,
          },
        },
        apruebaPrograma ? t('paar.ejecucion.iniciada') : t('paar.ejecucion.iniciadaPorAprobar'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.ejecucion.iniciarTitulo', { codigo: actividad.codigo })}
      descripcion={
        apruebaPrograma
          ? t('paar.ejecucion.iniciarDescripcionJefatura')
          : t('paar.ejecucion.iniciarDescripcionAuditor')
      }
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            disabled={!completo}
            onClick={() => {
              void iniciar();
            }}
          >
            {t('paar.ejecucion.iniciar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('paar.ejecucion.programa')}
          ayuda={t('paar.ejecucion.programaAyuda')}
          value={programa}
          error={erroresDeCampo.programa}
          onChange={(e) => {
            setPrograma(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('paar.ejecucion.areaNotificada')}
          ayuda={t('paar.ejecucion.areaNotificadaAyuda')}
          value={cargoId}
          error={erroresDeCampo.cargoId}
          opciones={[
            { valor: '', etiqueta: t('paar.ejecucion.elegirArea') },
            ...lista.map((cargo) => ({ valor: cargo.id, etiqueta: cargo.area })),
          ]}
          onChange={(e) => {
            setCargoId(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('paar.ejecucion.independencia')}
          value={independencia}
          error={erroresDeCampo.independencia}
          opciones={[
            { valor: '', etiqueta: t('paar.ejecucion.elegirDeclaracion') },
            { valor: 'sin_conflicto', etiqueta: t('paar.ejecucion.sinConflicto') },
            { valor: 'conflicto', etiqueta: t('paar.ejecucion.conConflicto') },
          ]}
          onChange={(e) => {
            const valor = e.target.value;
            if (valor === '' || valor === 'sin_conflicto' || valor === 'conflicto') {
              setIndependencia(valor);
            }
          }}
        />
        {independencia === 'conflicto' ? (
          <p role="alert" className="campo-error">
            {t('paar.ejecucion.conflictoAviso')}
          </p>
        ) : null}
        {!completo && independencia !== 'conflicto' ? (
          <p className="configuracion__ayuda">{t('paar.ejecucion.iniciarFaltan')}</p>
        ) : null}
      </div>
    </Modal>
  );
}

/** La Jefatura devuelve el programa con una nota (F-02, paso 2). */
function DialogoDevolver({ anio, actividad, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function devolver(): Promise<void> {
    setError(undefined);
    if (nota.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    try {
      await ejecutar(
        { metodo: 'POST', ruta: rutaDe(anio, actividad, 'iniciar/devolver'), cuerpo: { nota } },
        t('paar.ejecucion.programaDevuelto'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.ejecucion.devolverTitulo', { codigo: actividad.codigo })}
      descripcion={t('paar.ejecucion.devolverDescripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            variante="peligro-solido"
            cargando={ejecutando}
            onClick={() => {
              void devolver();
            }}
          >
            {t('paar.ejecucion.devolverPrograma')}
          </Boton>
        </>
      }
    >
      <CampoAreaTexto
        etiqueta={t('paar.ejecucion.nota')}
        value={nota}
        error={erroresDeCampo.nota}
        onChange={(e) => {
          setNota(e.target.value);
        }}
      />
    </Modal>
  );
}

/** Cierre del trabajo con las horas reales (F-02, paso 3). */
function DialogoCerrar({ anio, actividad, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const [horas, setHoras] = useState('');
  const [dias, setDias] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function cerrar(): Promise<void> {
    setError(undefined);
    const horasReales = Number(horas);
    if (horas.trim() === '' || !Number.isInteger(horasReales) || horasReales < 0) {
      setError(t('paar.ejecucion.horasInvalidas'));
      return;
    }
    try {
      await ejecutar(
        {
          metodo: 'POST',
          ruta: rutaDe(anio, actividad, 'cerrar'),
          cuerpo: {
            horasReales,
            ...(dias.trim() === '' ? {} : { diasTrabajoCampo: Number(dias) }),
          },
        },
        t('paar.ejecucion.cerrada'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.ejecucion.cerrarTitulo', { codigo: actividad.codigo })}
      descripcion={t('paar.ejecucion.cerrarDescripcion', { horas: actividad.totalHoras })}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void cerrar();
            }}
          >
            {t('paar.ejecucion.cerrar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('paar.ejecucion.horasReales')}
          inputMode="numeric"
          value={horas}
          error={erroresDeCampo.horas}
          onChange={(e) => {
            setHoras(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('paar.ejecucion.diasCampo')}
          ayuda={t('paar.ejecucion.diasCampoAyuda')}
          inputMode="numeric"
          value={dias}
          error={erroresDeCampo.dias}
          onChange={(e) => {
            setDias(e.target.value);
          }}
        />
      </div>
    </Modal>
  );
}

/** Revertir el inicio o reabrir un trabajo: pide confirmación y deja escribir un motivo. */
function DialogoConMotivo({
  anio,
  actividad,
  accion,
  alCerrar,
}: PropiedadesDialogo & { accion: 'revertir-inicio' | 'reabrir' }) {
  const { ejecutarConAviso } = useCambioPlan();
  const [motivo, setMotivo] = useState('');
  const clave = accion === 'reabrir' ? 'reabrir' : 'revertir';
  return (
    <DialogoConfirmacion
      abierto
      alCerrar={alCerrar}
      titulo={t(`paar.ejecucion.${clave}Titulo`, { codigo: actividad.codigo })}
      descripcion={t(`paar.ejecucion.${clave}Descripcion`)}
      textoConfirmar={t(`paar.ejecucion.${clave}`)}
      textoCancelar={t('comun.cancelar')}
      peligro
      contenido={
        <CampoTexto
          etiqueta={t('paar.ejecucion.motivoOpcional')}
          value={motivo}
          onChange={(e) => {
            setMotivo(e.target.value);
          }}
        />
      }
      alConfirmar={() => {
        alCerrar();
        void ejecutarConAviso({
          metodo: 'POST',
          ruta: rutaDe(anio, actividad, accion),
          ...(motivo.trim() === '' ? {} : { cuerpo: { motivo: motivo.trim() } }),
        });
      }}
    />
  );
}
