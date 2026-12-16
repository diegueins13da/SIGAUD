import type { ResumenTrimestral } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoSeleccion,
  EstadoVacio,
  Esqueleto,
  Modal,
  Pildora,
  Tarjeta,
  useAvisos,
  type TonoPildora,
} from '@sigaud/ui';
import {
  AlertCircle,
  CalendarRange,
  CheckCheck,
  ChevronRight,
  FilePen,
  FilePlus2,
  Send,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useGenerarTrimestral, useInformesTrimestrales } from './api';
import { etiquetaDePeriodo, periodosGenerables } from './periodos';

const TONO: Readonly<Record<ResumenTrimestral['estado'], TonoPildora>> = {
  borrador: 'por_vencer',
  enviado: 'en_plazo',
  conocido: 'completado',
};
const ICONO = { borrador: FilePen, enviado: Send, conocido: CheckCheck } as const;

/**
 * Informes trimestrales de seguimiento al órgano aprobador (RF-82, F-11). El sistema genera el borrador el primer día
 * hábil después del cierre del trimestre; la Jefatura lo revisa y lo envía, y el órgano registra el acta en que lo conoció.
 */
export default function PaginaTrimestral() {
  const consulta = useInformesTrimestrales();
  const puedeGenerar = useSesionActiva().permisos.includes('trimestral.enviar');
  const [generando, setGenerando] = useState(false);

  return (
    <>
      <CabeceraPagina
        titulo={t('trimestral.titulo')}
        subtitulo={t('trimestral.subtitulo')}
        acciones={
          puedeGenerar ? (
            <Boton
              variante="secundario"
              icono={<FilePlus2 size={16} />}
              onClick={() => {
                setGenerando(true);
              }}
            >
              {t('trimestral.generar')}
            </Boton>
          ) : undefined
        }
      />
      {consulta.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('trimestral.error')} />
      ) : null}
      {consulta.data?.length === 0 ? (
        <EstadoVacio
          icono={<CalendarRange size={32} />}
          titulo={t('trimestral.vacio')}
          descripcion={t('trimestral.vacioAyuda')}
        />
      ) : null}
      <ul className="trimestral__lista">
        {consulta.data?.map((informe) => {
          const Icono = ICONO[informe.estado];
          return (
            <li key={informe.periodo}>
              <Link className="trimestral__tarjeta" to={`/trimestral/${informe.periodo}`}>
                <Icono size={24} aria-hidden="true" />
                <span className="trimestral__texto">
                  <strong>{etiquetaDePeriodo(informe.periodo)}</strong>
                  <span className="sg-cronograma__detalle">
                    {informe.estado === 'conocido'
                      ? t('trimestral.conocidoCon', { acta: informe.actaOrgano ?? '' })
                      : informe.estado === 'enviado'
                        ? t('trimestral.esperaAlOrgano')
                        : t('trimestral.esperaLaRevision')}
                  </span>
                </span>
                <Pildora tono={TONO[informe.estado]}>
                  {t(`trimestral.estado.${informe.estado}`)}
                </Pildora>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
      {generando ? (
        <DialogoGenerar
          existentes={(consulta.data ?? []).map((informe) => informe.periodo)}
          alCerrar={() => {
            setGenerando(false);
          }}
        />
      ) : null}
    </>
  );
}

function DialogoGenerar({ existentes, alCerrar }: { existentes: string[]; alCerrar: () => void }) {
  const avisos = useAvisos();
  const generar = useGenerarTrimestral();
  const opciones = periodosGenerables(new Date(), existentes);
  const [periodo, setPeriodo] = useState(opciones[0] ?? '');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function confirmar(): Promise<void> {
    setError(undefined);
    try {
      await generar.mutateAsync(periodo);
      avisos.mostrar(t('trimestral.generado', { periodo: etiquetaDePeriodo(periodo) }));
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
      titulo={t('trimestral.generarTitulo')}
      descripcion={t('trimestral.generarDescripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            icono={<FilePlus2 size={16} />}
            cargando={generar.isPending}
            disabled={periodo === ''}
            onClick={() => {
              void confirmar();
            }}
          >
            {t('trimestral.generarConfirmar')}
          </Boton>
        </>
      }
    >
      {opciones.length === 0 ? (
        <Tarjeta>
          <p>{t('trimestral.todosGenerados')}</p>
        </Tarjeta>
      ) : (
        <CampoSeleccion
          etiqueta={t('trimestral.trimestre')}
          opciones={opciones.map((valor) => ({ valor, etiqueta: etiquetaDePeriodo(valor) }))}
          value={periodo}
          error={erroresDeCampo.periodo}
          onChange={(evento) => {
            setPeriodo(evento.target.value);
          }}
        />
      )}
    </Modal>
  );
}
