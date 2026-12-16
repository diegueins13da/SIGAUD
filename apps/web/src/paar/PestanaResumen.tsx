import type { RespuestaPlan } from '@sigaud/shared';
import { CampoAreaTexto, Tarjeta } from '@sigaud/ui';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan } from './api';

function fechaLegible(iso: string | null): string {
  if (!iso) return t('paar.resumen.sinDato');
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia ?? ''}/${mes ?? ''}/${anio ?? ''}`;
}

function textoOrigen(origen: string): string {
  if (origen.startsWith('importacion:')) {
    return t('paar.resumen.origenImportacion', { archivo: origen.slice('importacion:'.length) });
  }
  if (origen.startsWith('copia:'))
    return t('paar.resumen.origenCopia', { anio: origen.slice('copia:'.length) });
  return origen === 'en_blanco' ? t('paar.resumen.origenEnBlanco') : origen;
}

/** Pestaña «Resumen»: datos del plan, contexto, objetivos y brechas (RF-10, RF-16). */
export function PestanaResumen({ plan }: { plan: RespuestaPlan }) {
  const permisos = useSesionActiva().permisos;
  const editable = plan.estado === 'borrador' && permisos.includes('plan.editar_matriz');

  const datos: [string, string][] = [
    [t('paar.resumen.estado'), t(`paar.estado.${plan.estado}`)],
    [t('paar.resumen.acta'), plan.numeroActaAprobacion ?? t('paar.resumen.sinDato')],
    [t('paar.resumen.aprobadoEn'), fechaLegible(plan.aprobadoEn)],
    [t('paar.resumen.enviadoEn'), fechaLegible(plan.enviadoEn)],
    [
      t('paar.resumen.fechaLimite'),
      plan.fechaLimiteEnvio
        ? t('paar.resumen.fechaLimiteValor', { fecha: plan.fechaLimiteEnvio })
        : t('paar.resumen.sinDato'),
    ],
    [t('paar.resumen.origen'), textoOrigen(plan.origen)],
    [t('paar.resumen.unidades'), String(plan.cantidadUnidades)],
    [t('paar.resumen.actividades'), String(plan.cantidadActividades)],
  ];

  return (
    <div className="configuracion__rejilla">
      <Tarjeta titulo={t('paar.pestana.resumen')}>
        <dl className="paar__datos">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta}>
              <dt>{etiqueta}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
      </Tarjeta>

      <Tarjeta titulo={t('paar.resumen.contexto')}>
        {plan.contexto.length === 0 ? (
          <p className="configuracion__ayuda">{t('paar.resumen.sinContexto')}</p>
        ) : (
          <dl className="paar__datos">
            {plan.contexto.map((par) => (
              <div key={par.etiqueta}>
                <dt>{par.etiqueta}</dt>
                <dd>{par.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </Tarjeta>

      <ListaEditable
        titulo={t('paar.resumen.objetivos')}
        etiquetaCampo={t('paar.resumen.objetivosCampo')}
        ayuda={t('paar.resumen.objetivosAyuda')}
        vacio={t('paar.resumen.sinObjetivos')}
        elementos={plan.objetivos}
        editable={editable}
        version={plan.version}
        anio={plan.anio}
        campo="objetivos"
      />
      <ListaEditable
        titulo={t('paar.resumen.brechas')}
        etiquetaCampo={t('paar.resumen.brechasCampo')}
        ayuda={t('paar.resumen.brechasAyuda')}
        vacio={t('paar.resumen.sinBrechas')}
        elementos={plan.brechas}
        editable={editable}
        version={plan.version}
        anio={plan.anio}
        campo="brechas"
      />
    </div>
  );
}

interface PropiedadesListaEditable {
  titulo: string;
  etiquetaCampo: string;
  ayuda: string;
  vacio: string;
  elementos: string[];
  editable: boolean;
  version: number;
  anio: number;
  campo: 'objetivos' | 'brechas';
}

/** Lista de textos: se muestra como viñetas y, en borrador, se edita con un elemento por línea. */
function ListaEditable({
  titulo,
  etiquetaCampo,
  ayuda,
  vacio,
  elementos,
  editable,
  version,
  anio,
  campo,
}: PropiedadesListaEditable) {
  const { ejecutar } = useCambioPlan();
  const original = elementos.join('\n');
  const [texto, setTexto] = useState(original);
  const [error, setError] = useState<string | undefined>(undefined);
  // Si el servidor trae otra versión (la guardamos nosotros u otra persona), se parte de ella.
  const [huella, setHuella] = useState(original);
  if (huella !== original) {
    setHuella(original);
    setTexto(original);
  }

  async function guardar(): Promise<void> {
    if (texto === original) return;
    setError(undefined);
    try {
      const lista = texto
        .split('\n')
        .map((linea) => linea.trim())
        .filter((linea) => linea !== '');
      await ejecutar({
        metodo: 'PATCH',
        ruta: `/${String(anio)}`,
        cuerpo: { version, [campo]: lista },
      });
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
      setTexto(original);
    }
  }

  return (
    <Tarjeta titulo={titulo}>
      {editable ? (
        <CampoAreaTexto
          etiqueta={etiquetaCampo}
          ayuda={ayuda}
          value={texto}
          error={error}
          rows={5}
          onChange={(evento) => {
            setTexto(evento.target.value);
          }}
          onBlur={() => {
            void guardar();
          }}
        />
      ) : elementos.length === 0 ? (
        <p className="configuracion__ayuda">{vacio}</p>
      ) : (
        <ul className="paar__lista">
          {elementos.map((elemento) => (
            <li key={elemento}>{elemento}</li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
