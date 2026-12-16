import {
  describirMeses,
  type RespuestaActividad,
  type RespuestaSolicitudCambio,
} from '@sigaud/shared';
import {
  Boton,
  CampoAreaTexto,
  CampoSeleccion,
  EstadoVacio,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
  type TonoPildora,
} from '@sigaud/ui';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan, useSolicitudes } from './api';

const MESES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const nombreMes = (mes: number): string => t(`paar.meses.${String(mes - 1)}`);

/** ¿Se aplica en el acto? Lo hace quien también resuelve las solicitudes (la Jefatura, F-03 paso 5). */
function useSeAplicaAlInstante(): boolean {
  return useSesionActiva().permisos.includes('plan.resolver_cambio');
}

interface PropiedadesDialogo {
  anio: number;
  actividad: RespuestaActividad;
  alCerrar: () => void;
}

/** Pide mover una actividad a otro mes de inicio, con su motivo (RF-18). */
export function DialogoReprogramar({ anio, actividad, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const seAplica = useSeAplicaAlInstante();
  const primero = actividad.meses[0];
  const [mesDestino, setMesDestino] = useState(String(primero ?? 1));
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function enviar(): Promise<void> {
    setError(undefined);
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    try {
      await ejecutar<{ estado: string }>(
        {
          metodo: 'POST',
          ruta: `/${String(anio)}/solicitudes-cambio`,
          cuerpo: {
            tipo: 'reprogramar',
            actividadId: actividad.id,
            motivo,
            datos: { mesDestino: Number(mesDestino) },
          },
        },
        (resultado) =>
          resultado.estado === 'aplicada' ? t('paar.cambios.aplicada') : t('paar.cambios.enviada'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.cambios.reprogramarTitulo', { codigo: actividad.codigo })}
      descripcion={t('paar.cambios.reprogramarDescripcion', {
        meses:
          actividad.meses.length > 0
            ? describirMeses(actividad.meses)
            : t('paar.actividades.sinMeses'),
      })}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void enviar();
            }}
          >
            {seAplica ? t('paar.cambios.aplicar') : t('paar.cambios.enviar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoSeleccion
          etiqueta={t('paar.cambios.mesDestino')}
          ayuda={t('paar.cambios.mesDestinoAyuda')}
          value={mesDestino}
          error={erroresDeCampo.datos}
          opciones={MESES.map((mes) => ({ valor: String(mes), etiqueta: nombreMes(mes) }))}
          onChange={(e) => {
            setMesDestino(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('paar.cambios.motivo')}
          ayuda={t('paar.cambios.motivoAyuda')}
          value={motivo}
          error={erroresDeCampo.motivo}
          onChange={(e) => {
            setMotivo(e.target.value);
          }}
        />
      </div>
    </Modal>
  );
}

/** Pide cancelar una actividad aprobada: no se elimina, queda como cancelada (RF-18). */
export function DialogoCancelar({ anio, actividad, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const seAplica = useSeAplicaAlInstante();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function enviar(): Promise<void> {
    setError(undefined);
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    try {
      await ejecutar<{ estado: string }>(
        {
          metodo: 'POST',
          ruta: `/${String(anio)}/solicitudes-cambio`,
          cuerpo: { tipo: 'cancelar', actividadId: actividad.id, motivo },
        },
        (resultado) =>
          resultado.estado === 'aplicada' ? t('paar.cambios.aplicada') : t('paar.cambios.enviada'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.cambios.cancelarTitulo', { codigo: actividad.codigo })}
      descripcion={t('paar.cambios.cancelarDescripcion')}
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
              void enviar();
            }}
          >
            {seAplica ? t('paar.cambios.cancelarAplicar') : t('paar.cambios.cancelarEnviar')}
          </Boton>
        </>
      }
    >
      <CampoAreaTexto
        etiqueta={t('paar.cambios.motivo')}
        ayuda={t('paar.cambios.motivoAyuda')}
        value={motivo}
        error={erroresDeCampo.motivo}
        onChange={(e) => {
          setMotivo(e.target.value);
        }}
      />
    </Modal>
  );
}

const TONO_ESTADO: Record<RespuestaSolicitudCambio['estado'], TonoPildora> = {
  pendiente: 'por_vencer',
  aprobada: 'completado',
  aplicada: 'completado',
  rechazada: 'vencido',
};

/** Resumen de lo que pide una solicitud, en palabras de la persona. */
export function resumen(solicitud: RespuestaSolicitudCambio): string {
  const meses = solicitud.datos.meses;
  switch (solicitud.tipo) {
    case 'agregar':
      return typeof solicitud.datos.nombre === 'string' ? solicitud.datos.nombre : '';
    case 'modificar':
      return Object.keys(solicitud.datos)
        .map((campo) => t(`paar.cambios.campos.${campo}`))
        .join(', ');
    case 'reprogramar':
      return Array.isArray(meses)
        ? describirMeses(meses.filter((mes): mes is number => typeof mes === 'number'))
        : '';
    case 'cancelar':
      return t('paar.cambios.resumenCancelar');
  }
}

/**
 * Solicitudes de cambio del plan (F-03): las pendientes con «Aprobar» y «Rechazar» para quien resuelve
 * y las ya resueltas con su resultado. Nadie aprueba lo que pidió (el servidor lo impide; el botón no se ofrece).
 */
export function PanelSolicitudes({ anio }: { anio: number }) {
  const sesion = useSesionActiva();
  const puedeResolver = sesion.permisos.includes('plan.resolver_cambio');
  const consulta = useSolicitudes(anio);
  const { ejecutarConAviso } = useCambioPlan();
  const [rechazando, setRechazando] = useState<RespuestaSolicitudCambio | undefined>(undefined);

  const datos = consulta.data ?? [];
  if (datos.length === 0) return null;

  const columnas: ColumnaTabla<RespuestaSolicitudCambio>[] = [
    {
      clave: 'tipo',
      titulo: t('paar.cambios.tipo'),
      celda: (fila) => t(`paar.cambios.tipos.${fila.tipo}`),
    },
    {
      clave: 'actividad',
      titulo: t('paar.cambios.actividad'),
      celda: (fila) => (
        <>
          <strong>{fila.codigoActividad ?? ''}</strong> {fila.nombreActividad ?? ''}
          <span className="sg-cronograma__detalle">{resumen(fila)}</span>
        </>
      ),
    },
    {
      clave: 'motivo',
      titulo: t('paar.cambios.motivo'),
      celda: (fila) => (
        <>
          {fila.motivo}
          {fila.motivoRechazo ? (
            <span className="sg-cronograma__detalle">
              {t('paar.cambios.motivoRechazo', { motivo: fila.motivoRechazo })}
            </span>
          ) : null}
        </>
      ),
    },
    {
      clave: 'solicitante',
      titulo: t('paar.cambios.solicitadoPor'),
      celda: (fila) => fila.solicitadoPor,
    },
    {
      clave: 'estado',
      titulo: t('paar.cambios.estado'),
      celda: (fila) => (
        <Pildora tono={TONO_ESTADO[fila.estado]}>
          {t(`paar.cambios.estados.${fila.estado}`)}
        </Pildora>
      ),
    },
    ...(puedeResolver
      ? [
          {
            clave: 'acciones',
            fijada: true,
            titulo: t('paar.matriz.acciones'),
            alineacion: 'derecha' as const,
            celda: (fila: RespuestaSolicitudCambio) =>
              fila.estado === 'pendiente' ? (
                <span className="configuracion__acciones">
                  <Boton
                    variante="secundario"
                    onClick={() => {
                      void ejecutarConAviso(
                        {
                          metodo: 'POST',
                          ruta: `/${String(anio)}/solicitudes-cambio/${fila.id}/aprobar`,
                        },
                        t('paar.cambios.aprobada'),
                      );
                    }}
                  >
                    {t('paar.cambios.aprobar')}
                  </Boton>
                  <Boton
                    variante="peligro"
                    onClick={() => {
                      setRechazando(fila);
                    }}
                  >
                    {t('paar.cambios.rechazar')}
                  </Boton>
                </span>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <Tarjeta titulo={t('paar.cambios.titulo')}>
      <p className="configuracion__ayuda">{t('paar.cambios.descripcion')}</p>
      <Tabla
        descripcion={t('paar.cambios.tabla')}
        columnas={columnas}
        filas={datos}
        clave={(fila) => fila.id}
        vacio={<EstadoVacio titulo={t('paar.cambios.vacio')} />}
      />
      {rechazando ? (
        <DialogoRechazo
          anio={anio}
          solicitud={rechazando}
          alCerrar={() => {
            setRechazando(undefined);
          }}
        />
      ) : null}
    </Tarjeta>
  );
}

export function DialogoRechazo({
  anio,
  solicitud,
  alCerrar,
}: {
  anio: number;
  solicitud: RespuestaSolicitudCambio;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function rechazar(): Promise<void> {
    setError(undefined);
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    try {
      await ejecutar(
        {
          metodo: 'POST',
          ruta: `/${String(anio)}/solicitudes-cambio/${solicitud.id}/rechazar`,
          cuerpo: { motivo },
        },
        t('paar.cambios.rechazada'),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.cambios.rechazarTitulo')}
      descripcion={t('paar.cambios.rechazarDescripcion')}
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
              void rechazar();
            }}
          >
            {t('paar.cambios.rechazar')}
          </Boton>
        </>
      }
    >
      <CampoAreaTexto
        etiqueta={t('paar.cambios.motivoRechazoCampo')}
        value={motivo}
        error={erroresDeCampo.motivo}
        onChange={(e) => {
          setMotivo(e.target.value);
        }}
      />
    </Modal>
  );
}
