import type { ItemBandeja, TonoItemBandeja } from '@sigaud/shared';
import { CabeceraPagina, Esqueleto, EstadoVacio, Pildora } from '@sigaud/ui';
import { CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { t } from '../i18n/textos';
import { useBandeja } from './api';
import { PanelHallazgo } from '../hallazgos/PanelHallazgo';
import { ResumenPersonal } from './ResumenPersonal';
import { DecisionEnModal, idDeHallazgo, sePuedeDecidirEnModal } from './DecisionEnModal';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });
const enFecha = (fecha: string): string => formatoFecha.format(new Date(`${fecha}T00:00:00`));

/** Cada tono es una pastilla con color y texto: el color nunca es el único indicador (06 §9). */
function textoDelPlazo(item: ItemBandeja): string | null {
  if (item.fecha === null) return null;
  return t(`bandeja.plazo.${item.tono}`, { fecha: enFecha(item.fecha) });
}

const ETIQUETA_DEL_TONO: Readonly<Record<TonoItemBandeja, string>> = {
  vencido: 'bandeja.tono.vencido',
  por_vencer: 'bandeja.tono.por_vencer',
  en_plazo: 'bandeja.tono.en_plazo',
  neutro: 'bandeja.tono.neutro',
};

/**
 * «Por aprobar» (RF-72, 02 §6): lo que espera una acción de la persona, lo más urgente primero. El mismo
 * componente sirve a todos los roles; para el área auditada se llama «Mis pendientes».
 */
export default function PaginaBandeja({ titulo }: { titulo: string }) {
  const consulta = useBandeja();
  const items = consulta.data?.datos ?? [];
  const [enDecision, setEnDecision] = useState<ItemBandeja | undefined>(undefined);
  const [hallazgoAbierto, setHallazgoAbierto] = useState<string | undefined>(undefined);

  return (
    <>
      <CabeceraPagina
        titulo={titulo}
        subtitulo={
          consulta.data
            ? t('bandeja.resumen', { cantidad: consulta.data.total })
            : t('comun.cargando')
        }
      />
      <ResumenPersonal items={items} />
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <p role="alert">{t('bandeja.error')}</p>
      ) : consulta.isSuccess && items.length === 0 ? (
        <EstadoVacio
          icono={<CheckCheck size={32} />}
          titulo={t('bandeja.vacio.titulo')}
          descripcion={t('bandeja.vacio.descripcion')}
        />
      ) : (
        <ul className="bandeja">
          {items.map((item) => {
            const plazo = textoDelPlazo(item);
            return (
              <li key={item.id} className="bandeja__item">
                <div className="bandeja__texto">
                  <p className="bandeja__tipo">{t(`bandeja.tipo.${item.tipo}`)}</p>
                  <p className="bandeja__descripcion">
                    <strong>{item.referencia}</strong> · {item.descripcion}
                  </p>
                </div>
                <div className="bandeja__plazo">
                  {item.tono === 'neutro' ? null : (
                    <Pildora tono={item.tono}>{t(ETIQUETA_DEL_TONO[item.tono])}</Pildora>
                  )}
                  {plazo ? <span>{plazo}</span> : null}
                </div>
                {sePuedeDecidirEnModal(item) || idDeHallazgo(item) ? (
                  <button
                    type="button"
                    className="bandeja__abrir"
                    onClick={() => {
                      const hallazgo = idDeHallazgo(item);
                      if (hallazgo) setHallazgoAbierto(hallazgo);
                      else setEnDecision(item);
                    }}
                  >
                    {t('bandeja.revisar')}
                    <span className="sg-solo-lectores"> {item.referencia}</span>
                  </button>
                ) : (
                  <Link className="bandeja__abrir" to={item.enlace}>
                    {t('bandeja.abrir')}
                    <span className="sg-solo-lectores"> {item.referencia}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {hallazgoAbierto ? (
        <PanelHallazgo
          id={hallazgoAbierto}
          alCerrar={() => {
            setHallazgoAbierto(undefined);
          }}
        />
      ) : null}
      {enDecision ? (
        <DecisionEnModal
          item={enDecision}
          alCerrar={() => {
            setEnDecision(undefined);
          }}
        />
      ) : null}
    </>
  );
}
