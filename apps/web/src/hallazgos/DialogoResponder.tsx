import {
  POSTURAS_AUDITADO,
  diasEntre,
  esquemaResponderHallazgo,
  type RespuestaAlResponder,
  type RespuestaDetalleHallazgo,
} from '@sigaud/shared';
import { Boton, CampoAreaTexto, CampoSeleccion, CampoTexto, Modal } from '@sigaud/ui';
import { useState } from 'react';
import { camposDeFallo, erroresPorCampo, textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useCambioHallazgo } from './api';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long' });
const enTexto = (fecha: string): string => formatoFecha.format(new Date(`${fecha}T00:00:00`));

/** El área responde: acepta con un plan, discrepa o propone asumir el riesgo (F-05, RF-41). */
export function DialogoResponder({
  hallazgo,
  alCerrar,
}: {
  hallazgo: RespuestaDetalleHallazgo;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioHallazgo();
  const [postura, setPostura] = useState('');
  const [accion, setAccion] = useState('');
  const [ejecutor, setEjecutor] = useState('');
  const [fecha, setFecha] = useState('');
  const [argumento, setArgumento] = useState('');
  const [justificacion, setJustificacion] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  const { dias, fechaLimite } = hallazgo.plazoMaximo;
  const excede = fecha !== '' && diasEntre(fechaLimite, fecha) > 0;

  async function enviar(): Promise<void> {
    setError(undefined);
    const cuerpo =
      postura === 'acepta'
        ? { postura, accion, ejecutor, fechaPropuesta: fecha }
        : postura === 'discrepa'
          ? { postura, argumento }
          : { postura, justificacion };
    const analizado = esquemaResponderHallazgo.safeParse(cuerpo);
    if (!analizado.success) {
      setErroresDeCampo(erroresPorCampo(analizado.error.issues));
      setError(t('errores.ERROR_VALIDACION'));
      return;
    }
    try {
      await ejecutar<RespuestaAlResponder>(
        { metodo: 'POST', ruta: `/${hallazgo.id}/respuesta`, cuerpo: analizado.data },
        (resultado) =>
          resultado.requiereJefatura
            ? t('hallazgos.responder.enviadaJefatura')
            : t('hallazgos.responder.enviada'),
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
      titulo={t('hallazgos.responder.titulo', { codigo: hallazgo.codigo })}
      descripcion={t('hallazgos.responder.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            disabled={postura === ''}
            onClick={() => {
              void enviar();
            }}
          >
            {t('hallazgos.responder.enviar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoSeleccion
          etiqueta={t('hallazgos.responder.postura')}
          value={postura}
          error={erroresDeCampo.postura}
          opciones={[
            { valor: '', etiqueta: t('hallazgos.responder.elegir') },
            ...POSTURAS_AUDITADO.map((valor) => ({
              valor,
              etiqueta: t(`hallazgos.plan.posturas.${valor}`),
            })),
          ]}
          onChange={(evento) => {
            setPostura(evento.target.value);
          }}
        />
        {postura === 'acepta' ? (
          <>
            <CampoAreaTexto
              etiqueta={t('hallazgos.responder.accion')}
              value={accion}
              error={erroresDeCampo.accion}
              onChange={(evento) => {
                setAccion(evento.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('hallazgos.responder.ejecutor')}
              value={ejecutor}
              error={erroresDeCampo.ejecutor}
              maxLength={200}
              onChange={(evento) => {
                setEjecutor(evento.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('hallazgos.responder.fecha')}
              type="date"
              ayuda={t('hallazgos.responder.plazo', { dias, fecha: enTexto(fechaLimite) })}
              value={fecha}
              error={erroresDeCampo.fechaPropuesta}
              onChange={(evento) => {
                setFecha(evento.target.value);
              }}
            />
            {excede ? (
              <p role="status" className="paar__alerta paar__alerta--orden">
                {t('hallazgos.responder.excede')}
              </p>
            ) : null}
          </>
        ) : null}
        {postura === 'discrepa' ? (
          <CampoAreaTexto
            etiqueta={t('hallazgos.responder.argumento')}
            ayuda={t('hallazgos.responder.argumentoAyuda')}
            value={argumento}
            error={erroresDeCampo.argumento}
            rows={5}
            onChange={(evento) => {
              setArgumento(evento.target.value);
            }}
          />
        ) : null}
        {postura === 'asume_riesgo' ? (
          <CampoAreaTexto
            etiqueta={t('hallazgos.responder.justificacion')}
            ayuda={t('hallazgos.responder.justificacionAyuda')}
            value={justificacion}
            error={erroresDeCampo.justificacion}
            rows={5}
            onChange={(evento) => {
              setJustificacion(evento.target.value);
            }}
          />
        ) : null}
      </div>
    </Modal>
  );
}
