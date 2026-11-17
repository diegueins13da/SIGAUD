import { Boton, Esqueleto } from '@sigaud/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, LinkIcon, MailCheck } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { t } from '../i18n/textos';
import { confirmarTraspaso, verTraspaso } from './api-cargos';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'UTC' });

/**
 * Enlace que recibe por correo el nuevo titular de un cargo (F-09). No pide ingresar: el enlace es de un solo uso y
 * vence a los 15 días. Aquí ve qué hallazgos pasan a su cargo y confirma con un clic que los recibió.
 */
export default function PaginaTraspaso() {
  const { token = '' } = useParams();
  const consulta = useQuery({
    queryKey: ['traspaso', token],
    queryFn: () => verTraspaso(token),
    retry: false,
  });
  const confirmacion = useMutation({
    mutationFn: () => confirmarTraspaso(token),
    onSuccess: () => consulta.refetch(),
  });
  const datos = consulta.data;

  return (
    <main className="ingreso">
      <section className="ingreso__panel" aria-labelledby="traspaso-titulo">
        <h1 id="traspaso-titulo" className="ingreso__marca">
          <MailCheck size={24} aria-hidden="true" /> {t('traspasoPublico.titulo')}
        </h1>

        {consulta.isPending ? (
          <Esqueleto forma="tabla" etiqueta={t('traspasoPublico.cargando')} />
        ) : null}

        {consulta.isError ? (
          <p className="ingreso__aviso" role="alert">
            <LinkIcon size={16} aria-hidden="true" /> {t('traspasoPublico.invalido')}
          </p>
        ) : null}

        {datos ? (
          <>
            <p className="ingreso__subtitulo">
              {t('traspasoPublico.introduccion', {
                desde: formatoFecha.format(new Date(`${datos.desde}T00:00:00Z`)),
                cargo: datos.cargo,
              })}
            </p>
            {datos.hallazgos.length === 0 ? (
              <p>{t('traspasoPublico.sinHallazgos')}</p>
            ) : (
              <>
                <p>{t('traspasoPublico.conHallazgos')}</p>
                <ul className="cargos__hallazgos">
                  {datos.hallazgos.map((hallazgo) => (
                    <li key={hallazgo.codigo}>
                      <ClipboardCheck size={16} aria-hidden="true" />
                      <span>
                        <strong>{hallazgo.codigo}</strong> {hallazgo.titulo}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {datos.confirmado ? (
              <p className="ingreso__aviso" role="status">
                <CheckCircle2 size={16} aria-hidden="true" /> {t('traspasoPublico.confirmado')}
              </p>
            ) : (
              <>
                <Boton
                  icono={<CheckCircle2 size={16} />}
                  cargando={confirmacion.isPending}
                  onClick={() => {
                    confirmacion.mutate();
                  }}
                >
                  {t('traspasoPublico.confirmar')}
                </Boton>
                {confirmacion.isError ? <p role="alert">{t('traspasoPublico.fallo')}</p> : null}
                <p className="configuracion__ayuda">
                  {t('traspasoPublico.vence', {
                    fecha: formatoFecha.format(new Date(datos.vence)),
                  })}
                </p>
              </>
            )}
            <p>
              <Link to="/">{t('traspasoPublico.ingresar')}</Link>
            </p>
          </>
        ) : null}
      </section>
    </main>
  );
}
