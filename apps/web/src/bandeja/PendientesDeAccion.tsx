import type { ItemBandeja, TonoItemBandeja } from '@sigaud/shared';
import { Pildora, Tarjeta } from '@sigaud/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { PanelHallazgo } from '../hallazgos/PanelHallazgo';
import { t } from '../i18n/textos';
import { useBandeja } from './api';
import { DecisionEnModal, idDeHallazgo, sePuedeDecidirEnModal } from './DecisionEnModal';
import { pendientesDe, type SeccionDePendientes } from './seccion';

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
 * Lo que espera una acción de la persona en esta pantalla (RF-72, ADR-056): lo más urgente primero, con su botón para
 * decidir sin salir (modal para un sí o un no, panel lateral para leer el hallazgo) o su enlace. No se muestra si no hay
 * nada pendiente, para no ocupar lugar.
 */
export function PendientesDeAccion({ seccion }: { seccion: SeccionDePendientes }) {
  const consulta = useBandeja();
  const items = pendientesDe(consulta.data?.datos ?? [], seccion);
  const [enDecision, setEnDecision] = useState<ItemBandeja | undefined>(undefined);
  const [hallazgoAbierto, setHallazgoAbierto] = useState<string | undefined>(undefined);
  if (items.length === 0) return null;

  return (
    <div className="pendientes-de-accion">
      <Tarjeta titulo={t('bandeja.pendientes.titulo', { cantidad: items.length })}>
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
      </Tarjeta>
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
    </div>
  );
}
