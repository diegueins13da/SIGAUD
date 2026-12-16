/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import { esquemaResponderEncuesta, type RespuestaEncuestaDelArea } from '@sigaud/shared';
import {
  Esqueleto,
  Boton,
  CabeceraPagina,
  CampoAreaTexto,
  CampoSeleccion,
  EstadoVacio,
  Tarjeta,
} from '@sigaud/ui';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { solicitar } from '../api/cliente';
import { textoDeFallo, textoDeValidacion, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useMigas } from '../shell/migas';
import { useCambioInforme } from './api';

const NOTAS = ['1', '2', '3', '4', '5'] as const;
const CRITERIOS = ['claridad', 'utilidad', 'conducta'] as const;

/** Encuesta de satisfacción del área auditada (RF-35). Es anónima para el equipo de auditoría. */
export default function PaginaEncuesta() {
  const { id = '' } = useParams();
  const consulta = useQuery({
    queryKey: ['informes', 'encuesta', id],
    queryFn: () => solicitar<RespuestaEncuestaDelArea[]>('GET', `/api/v1/informes/${id}/encuesta`),
  });
  // Informes › INF2027-1 › Encuesta: la persona vuelve al informe desde la ruta.
  useMigas([
    { texto: t('informes.encuesta.pagina.migaInforme'), ruta: `/informes/${id}` },
    { texto: t('informes.encuesta.pagina.titulo') },
  ]);

  return (
    <>
      <CabeceraPagina
        titulo={t('informes.encuesta.pagina.titulo')}
        subtitulo={t('informes.encuesta.pagina.subtitulo')}
      />
      {consulta.isPending ? (
        <Esqueleto forma="lineas" etiqueta={t('informes.encuesta.pagina.cargando')} />
      ) : null}
      {consulta.isError ? (
        <EstadoVacio
          icono={<AlertCircle size={32} />}
          titulo={t('informes.encuesta.pagina.errorCarga')}
          accion={
            <Boton
              onClick={() => {
                void consulta.refetch();
              }}
            >
              {t('informes.reintentar')}
            </Boton>
          }
        />
      ) : null}
      {consulta.data?.length === 0 ? (
        <EstadoVacio
          icono={<ClipboardList size={32} />}
          titulo={t('informes.encuesta.pagina.vacio')}
        />
      ) : null}
      {consulta.data?.map((encuesta) => (
        <EncuestaDelArea key={encuesta.id} encuesta={encuesta} />
      ))}
    </>
  );
}

function EncuestaDelArea({ encuesta }: { encuesta: RespuestaEncuestaDelArea }) {
  const { ejecutar, ejecutando } = useCambioInforme();
  const [notas, setNotas] = useState<Record<string, string>>({});
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function enviar(): Promise<void> {
    setError(undefined);
    const analizado = esquemaResponderEncuesta.safeParse({
      claridad: Number(notas.claridad),
      utilidad: Number(notas.utilidad),
      conducta: Number(notas.conducta),
      ...(comentario.trim() !== '' ? { comentario } : {}),
    });
    if (!analizado.success) {
      setError(textoDeValidacion(analizado.error.issues));
      return;
    }
    try {
      await ejecutar(
        {
          metodo: 'POST',
          ruta: '',
          rutaCompleta: `/api/v1/encuestas/${encuesta.id}/responder`,
          cuerpo: analizado.data,
        },
        t('informes.encuesta.pagina.enviada'),
      );
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Tarjeta titulo={t('informes.encuesta.pagina.area', { area: encuesta.area })}>
      {encuesta.respondida ? (
        <p className="informes__requisitos">
          <CheckCircle2 size={18} aria-hidden="true" /> {t('informes.encuesta.pagina.yaRespondida')}
        </p>
      ) : (
        <div className="configuracion__campos">
          {CRITERIOS.map((criterio) => (
            <CampoSeleccion
              key={criterio}
              etiqueta={t(`informes.encuesta.${criterio}`)}
              value={notas[criterio] ?? ''}
              opciones={[
                { valor: '', etiqueta: t('informes.encuesta.pagina.elegir') },
                ...NOTAS.map((nota) => ({
                  valor: nota,
                  etiqueta: t(`informes.encuesta.escala.${nota}`),
                })),
              ]}
              onChange={(evento) => {
                setNotas({ ...notas, [criterio]: evento.target.value });
              }}
            />
          ))}
          <CampoAreaTexto
            etiqueta={t('informes.encuesta.pagina.comentario')}
            value={comentario}
            error={erroresDeCampo.comentario}
            maxLength={1000}
            onChange={(evento) => {
              setComentario(evento.target.value);
            }}
          />
          {error ? (
            <p role="alert" className="campo-error">
              {error}
            </p>
          ) : null}
          <div>
            <Boton
              cargando={ejecutando}
              onClick={() => {
                void enviar();
              }}
            >
              {t('informes.encuesta.pagina.enviar')}
            </Boton>
          </div>
        </div>
      )}
    </Tarjeta>
  );
}
