import type { ItemBandeja, TipoItemBandeja } from '@sigaud/shared';
import { Boton, DialogoConfirmacion, EstadoVacio, Esqueleto, Modal, Pildora } from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { ControlDeEmision, motivosParaEmitir } from '../informes/ControlDeEmision';
import { useCambioInforme, useInforme } from '../informes/api';
import { DialogoTexto } from '../informes/Dialogos';
import { useCambioPlan, useSolicitudes } from '../paar/api';
import { DialogoRechazo, resumen } from '../paar/SolicitudesCambio';

/**
 * Los pendientes que se deciden sin salir de «Por aprobar»: un sí o un no, con lo necesario para decidir a la vista.
 * Los demás (planes de acción, evidencias, reprogramaciones…) exigen leer el expediente completo y siguen abriéndose
 * en su pantalla.
 */
const TIPOS_CON_MODAL: ReadonlySet<TipoItemBandeja> = new Set([
  'informe_por_emitir',
  'acuse_pendiente',
  'solicitud_cambio_plan',
]);

export const sePuedeDecidirEnModal = (item: ItemBandeja): boolean => TIPOS_CON_MODAL.has(item.tipo);

/**
 * El id del hallazgo cuando el pendiente se resuelve en su detalle (planes de acción, evidencias, reprogramaciones,
 * riesgos, verificaciones…). Esos se revisan en el panel lateral del hallazgo, sin salir de la bandeja y con la lista
 * a la vista, porque exigen leer el expediente.
 */
export function idDeHallazgo(item: ItemBandeja): string | undefined {
  const id = segmentoDelEnlace(item.enlace, '/hallazgos/');
  return id === '' ? undefined : id;
}

/** El segmento que sigue a `/prefijo/` en el enlace del pendiente (el id del informe o el año del plan). */
function segmentoDelEnlace(enlace: string, prefijo: string): string {
  const resto = enlace.startsWith(prefijo) ? enlace.slice(prefijo.length) : '';
  return resto.split('/')[0] ?? '';
}

interface PropiedadesDecision {
  item: ItemBandeja;
  alCerrar: () => void;
}

export function DecisionEnModal({ item, alCerrar }: PropiedadesDecision) {
  switch (item.tipo) {
    case 'informe_por_emitir':
      return (
        <EmitirInforme
          item={item}
          informeId={segmentoDelEnlace(item.enlace, '/informes/')}
          alCerrar={alCerrar}
        />
      );
    case 'acuse_pendiente':
      return (
        <AcusarInforme
          informeId={segmentoDelEnlace(item.enlace, '/informes/')}
          item={item}
          alCerrar={alCerrar}
        />
      );
    case 'solicitud_cambio_plan':
      return (
        <ResolverSolicitud
          item={item}
          anio={Number(segmentoDelEnlace(item.enlace, '/paar/'))}
          solicitudId={item.id.slice(item.id.indexOf(':') + 1)}
          alCerrar={alCerrar}
        />
      );
    default:
      return null;
  }
}

/** Mientras carga o si falla, el modal lo dice y deja cerrar; no deja a la persona sin salida. */
function EstadoDelModal({
  titulo,
  cargando,
  alCerrar,
}: {
  titulo: string;
  cargando: boolean;
  alCerrar: () => void;
}) {
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={titulo}
      pie={
        <Boton variante="secundario" onClick={alCerrar}>
          {t('comun.cerrar')}
        </Boton>
      }
    >
      {cargando ? (
        <Esqueleto forma="lineas" etiqueta={t('comun.cargando')} />
      ) : (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('bandeja.decision.error')} />
      )}
    </Modal>
  );
}

// ───── Revisar y emitir un informe (Jefatura) ─────

function EmitirInforme({ item, informeId, alCerrar }: PropiedadesDecision & { informeId: string }) {
  const consulta = useInforme(informeId);
  const { ejecutar, ejecutando } = useCambioInforme();
  const [error, setError] = useState<string | undefined>(undefined);
  const [devolviendo, setDevolviendo] = useState(false);
  const informe = consulta.data;

  if (!informe) {
    return (
      <EstadoDelModal
        titulo={t('bandeja.decision.emitir.titulo', { codigo: item.referencia })}
        cargando={consulta.isPending}
        alCerrar={alCerrar}
      />
    );
  }

  const { preparacion, acciones } = informe;
  const motivos = motivosParaEmitir(preparacion);

  if (devolviendo) {
    return (
      <DialogoTexto
        titulo={t('informes.revision.devolverTitulo')}
        descripcion={t('informes.revision.devolverDescripcion')}
        etiqueta={t('informes.revision.nota')}
        textoAccion={t('informes.revision.devolverConfirmar')}
        alCerrar={() => {
          setDevolviendo(false);
        }}
        alEnviar={async (nota) => {
          await ejecutar(
            { metodo: 'POST', ruta: `/${informe.id}/devolver`, cuerpo: { nota } },
            t('informes.revision.devuelto'),
          );
          alCerrar();
        }}
      />
    );
  }

  const idDelInforme = informe.id;
  async function emitir(): Promise<void> {
    setError(undefined);
    try {
      await ejecutar(
        { metodo: 'POST', ruta: `/${idDelInforme}/emitir` },
        t('informes.emision.hecho'),
      );
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('bandeja.decision.emitir.titulo', { codigo: informe.codigo })}
      descripcion={t('informes.emision.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          {acciones.devolver ? (
            <Boton
              variante="peligro"
              onClick={() => {
                setDevolviendo(true);
              }}
            >
              {t('informes.acciones.devolver')}
            </Boton>
          ) : null}
          {acciones.emitir ? (
            <Boton
              cargando={ejecutando}
              disabled={!preparacion.listo}
              onClick={() => {
                void emitir();
              }}
            >
              {t('informes.emision.confirmar')}
            </Boton>
          ) : null}
        </>
      }
    >
      <p>
        <strong>{informe.asunto}</strong>
      </p>
      <p className="configuracion__ayuda">
        {t('bandeja.decision.emitir.hallazgos', { cantidad: informe.cantidadHallazgos })}
        {informe.dueno
          ? ` · ${t('bandeja.decision.emitir.dueno', { nombre: informe.dueno.nombre })}`
          : ''}
      </p>
      <ControlDeEmision preparacion={preparacion} />
      {!preparacion.listo ? (
        <p className="informes__bloqueo" role="status">
          {t('informes.acciones.emitirBloqueado', { motivos: motivos.join(' y ') })}
        </p>
      ) : null}
      {acciones.emitir ? null : (
        <p className="informes__bloqueo" role="status">
          {t('bandeja.decision.emitir.noPuede')}
        </p>
      )}
      <p>
        <Link className="sg-boton sg-boton--secundario" to={item.enlace} onClick={alCerrar}>
          {t('bandeja.decision.verCompleto')}
        </Link>
      </p>
    </Modal>
  );
}

// ───── Dar acuse de recibo (Gerencia y órgano aprobador) ─────

function AcusarInforme({ item, informeId, alCerrar }: PropiedadesDecision & { informeId: string }) {
  const { ejecutarConAviso, ejecutando } = useCambioInforme();
  return (
    <DialogoConfirmacion
      abierto
      alCerrar={alCerrar}
      titulo={`${t('informes.acuse.titulo')} · ${item.referencia}`}
      descripcion={`${item.descripcion}. ${t('informes.acuse.descripcion')}`}
      textoConfirmar={t('informes.acuse.confirmar')}
      cargando={ejecutando}
      alConfirmar={() => {
        void (async () => {
          const { exito } = await ejecutarConAviso(
            { metodo: 'POST', ruta: `/${informeId}/acuse` },
            t('informes.acuse.hecho'),
          );
          if (exito) alCerrar();
        })();
      }}
    />
  );
}

// ───── Resolver una solicitud de cambio al PAAR (Jefatura) ─────

function ResolverSolicitud({
  item,
  anio,
  solicitudId,
  alCerrar,
}: PropiedadesDecision & { anio: number; solicitudId: string }) {
  const consulta = useSolicitudes(anio);
  const { ejecutarConAviso, ejecutando } = useCambioPlan();
  const [rechazando, setRechazando] = useState(false);
  const solicitud = consulta.data?.find((fila) => fila.id === solicitudId);

  if (!solicitud) {
    return (
      <EstadoDelModal
        titulo={t('bandeja.decision.solicitud.titulo', { referencia: item.referencia })}
        cargando={consulta.isPending}
        alCerrar={alCerrar}
      />
    );
  }
  if (rechazando) {
    return (
      <DialogoRechazo
        anio={anio}
        solicitud={solicitud}
        alCerrar={() => {
          setRechazando(false);
          alCerrar();
        }}
      />
    );
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('bandeja.decision.solicitud.titulo', { referencia: item.referencia })}
      descripcion={t('paar.cambios.descripcion')}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            variante="peligro"
            onClick={() => {
              setRechazando(true);
            }}
          >
            {t('paar.cambios.rechazar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void (async () => {
                const { exito } = await ejecutarConAviso(
                  {
                    metodo: 'POST',
                    ruta: `/${String(anio)}/solicitudes-cambio/${solicitud.id}/aprobar`,
                  },
                  t('paar.cambios.aprobada'),
                );
                if (exito) alCerrar();
              })();
            }}
          >
            {t('paar.cambios.aprobar')}
          </Boton>
        </>
      }
    >
      <dl className="reporte__ficha">
        <div>
          <dt>{t('paar.cambios.tipo')}</dt>
          <dd>
            <Pildora>{t(`paar.cambios.tipos.${solicitud.tipo}`)}</Pildora>
          </dd>
        </div>
        <div>
          <dt>{t('paar.cambios.actividad')}</dt>
          <dd>
            <strong>{solicitud.codigoActividad ?? ''}</strong> {solicitud.nombreActividad ?? ''}
            {resumen(solicitud) ? (
              <span className="sg-cronograma__detalle">{resumen(solicitud)}</span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>{t('paar.cambios.motivo')}</dt>
          <dd>{solicitud.motivo}</dd>
        </div>
        <div>
          <dt>{t('paar.cambios.solicitadoPor')}</dt>
          <dd>{solicitud.solicitadoPor}</dd>
        </div>
      </dl>
    </Modal>
  );
}
