import {
  esquemaSolicitarReprogramacion,
  type RespuestaDetalleHallazgo,
  type RespuestaSolicitudReprogramacion,
} from '@sigaud/shared';
import {
  Boton,
  CampoAreaTexto,
  CampoTexto,
  DialogoConfirmacion,
  EstadoVacio,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { useState } from 'react';
import { camposDeFallo, erroresPorCampo, textoDeFallo } from '../api/mensajes';
import { DialogoTexto } from '../informes/Dialogos';
import { t } from '../i18n/textos';
import { useCambioHallazgo } from './api';

type Reprogramacion = RespuestaDetalleHallazgo['reprogramaciones'][number];

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });
const enFecha = (fecha: string): string => formatoFecha.format(new Date(`${fecha}T00:00:00`));
const nivelEnTexto = (nivel: string): string => t(`hallazgos.reprogramacion.niveles.${nivel}`);

/**
 * Reprogramaciones de la fecha compromiso (F-07, RF-48): el historial con la fecha anterior, la nueva, la
 * justificación y quién la aprueba; el área pide una nueva y quien corresponde al nivel la aprueba o la
 * rechaza. La fecha original se conserva siempre.
 */
export function TarjetaReprogramaciones({ hallazgo }: { hallazgo: RespuestaDetalleHallazgo }) {
  const { ejecutar, ejecutarConAviso, ejecutando } = useCambioHallazgo();
  const [dialogo, setDialogo] = useState<'solicitar' | 'aprobar' | 'rechazar' | undefined>(
    undefined,
  );
  const { acciones, reprogramaciones } = hallazgo;
  const pendiente = reprogramaciones.find(
    (reprogramacion) => reprogramacion.estado === 'pendiente',
  );
  const cerrar = () => {
    setDialogo(undefined);
  };

  const columnas: ColumnaTabla<Reprogramacion>[] = [
    {
      clave: 'fechas',
      titulo: t('hallazgos.reprogramacion.nueva'),
      celda: (fila) => (
        <>
          <strong>{enFecha(fila.fechaNueva)}</strong>
          <span className="sg-cronograma__detalle">
            {t('hallazgos.reprogramacion.origen')}: {enFecha(fila.fechaOrigen)}
          </span>
        </>
      ),
    },
    {
      clave: 'motivo',
      titulo: t('hallazgos.reprogramacion.motivo'),
      celda: (fila) => (
        <>
          {fila.motivo}
          {fila.notaDecision ? (
            <span className="sg-cronograma__detalle">
              {t('hallazgos.reprogramacion.nota')}: {fila.notaDecision}
            </span>
          ) : null}
        </>
      ),
    },
    {
      clave: 'nivel',
      titulo: t('hallazgos.reprogramacion.nivel'),
      celda: (fila) => nivelEnTexto(fila.nivel),
    },
    {
      clave: 'estado',
      titulo: t('hallazgos.reprogramacion.estado'),
      celda: (fila) => (
        <Pildora
          tono={
            fila.estado === 'aprobada'
              ? 'completado'
              : fila.estado === 'rechazada'
                ? 'vencido'
                : 'por_vencer'
          }
        >
          {t(`hallazgos.reprogramacion.estados.${fila.estado}`)}
        </Pildora>
      ),
    },
  ];

  return (
    <>
      <Tarjeta
        titulo={t('hallazgos.reprogramacion.titulo')}
        acciones={
          <div className="informes__acciones">
            {acciones.solicitarReprogramacion ? (
              <Boton
                variante="secundario"
                onClick={() => {
                  setDialogo('solicitar');
                }}
              >
                {t('hallazgos.acciones.solicitarReprogramacion')}
              </Boton>
            ) : null}
            {acciones.decidirReprogramacion && pendiente ? (
              <>
                <Boton
                  onClick={() => {
                    setDialogo('aprobar');
                  }}
                >
                  {t('hallazgos.acciones.aprobarReprogramacion')}
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => {
                    setDialogo('rechazar');
                  }}
                >
                  {t('hallazgos.acciones.rechazarReprogramacion')}
                </Boton>
              </>
            ) : null}
          </div>
        }
      >
        {hallazgo.fechaCompromisoOriginal && reprogramaciones.length > 0 ? (
          <p>
            {t('hallazgos.reprogramacion.original', {
              fecha: enFecha(hallazgo.fechaCompromisoOriginal),
            })}
          </p>
        ) : null}
        {hallazgo.estado === 'en_curso' ? (
          <p>
            {t('hallazgos.reprogramacion.proxima', {
              nivel: nivelEnTexto(hallazgo.proximaReprogramacion),
            })}
          </p>
        ) : null}
        <Tabla
          descripcion={t('hallazgos.reprogramacion.tabla')}
          columnas={columnas}
          filas={reprogramaciones}
          clave={(fila) => fila.id}
          vacio={<EstadoVacio titulo={t('hallazgos.reprogramacion.vacio')} />}
        />
      </Tarjeta>

      {dialogo === 'solicitar' ? <DialogoSolicitar hallazgo={hallazgo} alCerrar={cerrar} /> : null}
      {dialogo === 'rechazar' && pendiente ? (
        <DialogoTexto
          titulo={t('hallazgos.reprogramacion.rechazarTitulo')}
          descripcion={t('hallazgos.reprogramacion.rechazarDescripcion')}
          etiqueta={t('hallazgos.reprogramacion.motivoRechazo')}
          textoAccion={t('hallazgos.reprogramacion.rechazar')}
          alCerrar={cerrar}
          alEnviar={async (nota) => {
            await ejecutar(
              {
                metodo: 'POST',
                ruta: '',
                rutaCompleta: `/api/v1/reprogramaciones/${pendiente.id}/rechazar`,
                cuerpo: { nota },
              },
              t('hallazgos.reprogramacion.rechazada'),
            );
          }}
        />
      ) : null}
      <DialogoConfirmacion
        abierto={dialogo === 'aprobar' && pendiente !== undefined}
        alCerrar={cerrar}
        titulo={t('hallazgos.reprogramacion.aprobarTitulo')}
        descripcion={t('hallazgos.reprogramacion.aprobarDescripcion', {
          fecha: pendiente ? enFecha(pendiente.fechaNueva) : '',
        })}
        textoConfirmar={t('hallazgos.reprogramacion.aprobar')}
        cargando={ejecutando}
        alConfirmar={() => {
          if (!pendiente) return;
          void (async () => {
            const { exito } = await ejecutarConAviso(
              {
                metodo: 'POST',
                ruta: '',
                rutaCompleta: `/api/v1/reprogramaciones/${pendiente.id}/aprobar`,
                cuerpo: {},
              },
              t('hallazgos.reprogramacion.aprobada'),
            );
            if (exito) cerrar();
          })();
        }}
      />
    </>
  );
}

/** El área pide una fecha compromiso nueva; el diálogo le dice quién la aprobará. */
function DialogoSolicitar({
  hallazgo,
  alCerrar,
}: {
  hallazgo: RespuestaDetalleHallazgo;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioHallazgo();
  const [fecha, setFecha] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function enviar(): Promise<void> {
    setError(undefined);
    const analizado = esquemaSolicitarReprogramacion.safeParse({ fechaNueva: fecha, motivo });
    if (!analizado.success) {
      setErroresDeCampo(erroresPorCampo(analizado.error.issues));
      setError(t('errores.ERROR_VALIDACION'));
      return;
    }
    try {
      await ejecutar<RespuestaSolicitudReprogramacion>(
        { metodo: 'POST', ruta: `/${hallazgo.id}/reprogramaciones`, cuerpo: analizado.data },
        (resultado) =>
          t('hallazgos.reprogramacion.solicitada', { nivel: nivelEnTexto(resultado.nivel) }),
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
      titulo={t('hallazgos.reprogramacion.solicitarTitulo')}
      descripcion={t('hallazgos.reprogramacion.solicitarDescripcion', {
        nivel: nivelEnTexto(hallazgo.proximaReprogramacion),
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
            {t('hallazgos.reprogramacion.solicitar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('hallazgos.reprogramacion.fechaNueva')}
          type="date"
          value={fecha}
          error={erroresDeCampo.fechaNueva}
          onChange={(evento) => {
            setFecha(evento.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('hallazgos.reprogramacion.justificacion')}
          value={motivo}
          error={erroresDeCampo.motivo}
          maxLength={1000}
          onChange={(evento) => {
            setMotivo(evento.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
