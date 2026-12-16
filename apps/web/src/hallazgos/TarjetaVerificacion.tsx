import {
  RESULTADOS_VERIFICACION,
  esquemaRegistrarVerificacion,
  type RespuestaDetalleHallazgo,
  type RespuestaVerificacion,
} from '@sigaud/shared';
import { Boton, CampoAreaTexto, CampoSeleccion, Modal, Pildora, Tarjeta } from '@sigaud/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { textoDeFallo, textoDeValidacion, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useCambioHallazgo } from './api';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });
const enFecha = (fecha: string): string => formatoFecha.format(new Date(`${fecha}T00:00:00`));

/**
 * Verificación posterior de un hallazgo de riesgo alto cerrado (F-08, RF-49): cuándo vence, su resultado y,
 * si hubo reincidencia, el hallazgo nuevo. El auditor dueño registra el resultado.
 */
export function TarjetaVerificacion({
  hallazgo,
  verificacion,
}: {
  hallazgo: RespuestaDetalleHallazgo;
  verificacion: NonNullable<RespuestaDetalleHallazgo['verificacionPosterior']>;
}) {
  const [registrando, setRegistrando] = useState(false);

  return (
    <>
      <Tarjeta
        titulo={t('hallazgos.verificacion.titulo')}
        acciones={
          hallazgo.acciones.registrarVerificacion ? (
            <Boton
              onClick={() => {
                setRegistrando(true);
              }}
            >
              {t('hallazgos.acciones.registrarVerificacion')}
            </Boton>
          ) : undefined
        }
      >
        <dl className="paar__datos">
          <div>
            <dt>{t('hallazgos.verificacion.titulo')}</dt>
            <dd>
              {t('hallazgos.verificacion.vence', { fecha: enFecha(verificacion.venceEl) })}{' '}
              {verificacion.resultado === null ? (
                <Pildora tono={verificacion.vencida ? 'vencido' : 'en_plazo'}>
                  {verificacion.vencida
                    ? t('hallazgos.verificacion.vencida')
                    : t('hallazgos.verificacion.enPlazo')}
                </Pildora>
              ) : null}
            </dd>
          </div>
          {verificacion.resultado ? (
            <div>
              <dt>{t('hallazgos.verificacion.resultado')}</dt>
              <dd>
                <Pildora tono={verificacion.resultado === 'confirmada' ? 'completado' : 'rojo'}>
                  {t(`hallazgos.verificacion.resultados.${verificacion.resultado}`)}
                </Pildora>
                {verificacion.verificadoEn
                  ? ` ${t('hallazgos.verificacion.verificadoEn', {
                      fecha: formatoFecha.format(new Date(verificacion.verificadoEn)),
                    })}`
                  : null}
              </dd>
            </div>
          ) : null}
          {verificacion.nota ? (
            <div>
              <dt>{t('hallazgos.verificacion.nota')}</dt>
              <dd>{verificacion.nota}</dd>
            </div>
          ) : null}
          {verificacion.hallazgoNuevo ? (
            <div>
              <dt>{t('hallazgos.verificacion.hallazgoNuevo')}</dt>
              <dd>
                <Link to={`/hallazgos/${verificacion.hallazgoNuevo.id}`}>
                  {verificacion.hallazgoNuevo.codigo}
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>
      </Tarjeta>
      {registrando ? (
        <DialogoVerificacion
          hallazgoId={hallazgo.id}
          alCerrar={() => {
            setRegistrando(false);
          }}
        />
      ) : null}
    </>
  );
}

function DialogoVerificacion({
  hallazgoId,
  alCerrar,
}: {
  hallazgoId: string;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioHallazgo();
  const [resultado, setResultado] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function registrar(): Promise<void> {
    setError(undefined);
    const analizado = esquemaRegistrarVerificacion.safeParse({
      resultado,
      ...(nota.trim() !== '' ? { nota } : {}),
    });
    if (!analizado.success) {
      setError(textoDeValidacion(analizado.error.issues));
      return;
    }
    if (analizado.data.resultado === 'reincidente' && nota.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    try {
      await ejecutar<RespuestaVerificacion>(
        { metodo: 'POST', ruta: `/${hallazgoId}/verificacion`, cuerpo: analizado.data },
        (respuesta) =>
          respuesta.hallazgoNuevo
            ? t('hallazgos.verificacion.registradaReincidente', {
                codigo: respuesta.hallazgoNuevo.codigo,
              })
            : t('hallazgos.verificacion.registrada'),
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
      titulo={t('hallazgos.verificacion.registrarTitulo')}
      descripcion={t('hallazgos.verificacion.registrarDescripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            disabled={resultado === ''}
            onClick={() => {
              void registrar();
            }}
          >
            {t('hallazgos.verificacion.registrar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoSeleccion
          etiqueta={t('hallazgos.verificacion.resultado')}
          value={resultado}
          error={erroresDeCampo.resultado}
          opciones={[
            { valor: '', etiqueta: t('hallazgos.verificacion.elegir') },
            ...RESULTADOS_VERIFICACION.map((valor) => ({
              valor,
              etiqueta: t(`hallazgos.verificacion.resultados.${valor}`),
            })),
          ]}
          onChange={(evento) => {
            setResultado(evento.target.value);
          }}
          {...(resultado === '' ? { ayuda: t('hallazgos.verificacion.elijaParaRegistrar') } : {})}
        />
        <CampoAreaTexto
          etiqueta={
            resultado === 'reincidente'
              ? t('hallazgos.verificacion.notaReincidente')
              : t('hallazgos.verificacion.notaConfirmada')
          }
          value={nota}
          error={erroresDeCampo.nota}
          maxLength={2000}
          rows={4}
          onChange={(evento) => {
            setNota(evento.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
