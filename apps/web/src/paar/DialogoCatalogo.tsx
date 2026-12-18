import {
  describirMeses,
  type RespuestaAgregarDesdeCatalogo,
  type RespuestaCatalogoNormativo,
} from '@sigaud/shared';
import { Boton, CasillaVerificacion, Esqueleto, EstadoVacio, Modal, Pildora } from '@sigaud/ui';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useCambioPlan, useCatalogoNormativo } from './api';

/**
 * Agregar actividades normativas del catálogo al plan (RF-21). Cada ítem trae su periodicidad (de la que
 * se entienden los meses), las horas sugeridas y el responsable; los que ya están en el plan no se pueden
 * elegir otra vez.
 */
export function DialogoCatalogo({ anio, alCerrar }: { anio: number; alCerrar: () => void }) {
  const catalogo = useCatalogoNormativo(anio, true);
  const { ejecutar, ejecutando } = useCambioPlan();
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | undefined>(undefined);

  const alternar = (item: RespuestaCatalogoNormativo, marcado: boolean): void => {
    setElegidos((anterior) => {
      const siguiente = new Set(anterior);
      if (marcado) siguiente.add(item.id);
      else siguiente.delete(item.id);
      return siguiente;
    });
  };

  async function agregar(): Promise<void> {
    setError(undefined);
    try {
      await ejecutar<RespuestaAgregarDesdeCatalogo>(
        {
          metodo: 'POST',
          ruta: `/${String(anio)}/actividades/desde-catalogo`,
          cuerpo: { actividadesNormativasIds: [...elegidos] },
        },
        (resultado) =>
          resultado.omitidas.length > 0
            ? t('paar.catalogo.resultadoOmitidas', {
                n: resultado.agregadas.length,
                omitidas: resultado.omitidas.length,
              })
            : resultado.agregadas.length === 1
              ? t('paar.catalogo.resultadoUna')
              : t('paar.catalogo.resultado', { n: resultado.agregadas.length }),
      );
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.catalogo.titulo')}
      descripcion={t('paar.catalogo.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('paar.catalogo.cerrar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            disabled={elegidos.size === 0}
            onClick={() => {
              void agregar();
            }}
          >
            {elegidos.size === 0
              ? t('paar.catalogo.agregar')
              : t('paar.catalogo.agregarN', { n: elegidos.size })}
          </Boton>
        </>
      }
    >
      {catalogo.isPending ? <Esqueleto forma="lineas" etiqueta={t('paar.cargando')} /> : null}
      {catalogo.isError ? <p role="alert">{t('paar.errorCarga')}</p> : null}
      {catalogo.data?.length === 0 ? (
        <EstadoVacio
          titulo={t('paar.catalogo.vacio')}
          descripcion={t('paar.catalogo.vacioDescripcion')}
        />
      ) : null}
      <ul className="paar__catalogo" aria-label={t('paar.catalogo.tabla')}>
        {catalogo.data?.map((item) => (
          <li key={item.id} className="paar__catalogo-item">
            <CasillaVerificacion
              etiqueta={t('paar.catalogo.elegir', { nombre: item.nombre })}
              checked={elegidos.has(item.id)}
              disabled={item.yaEnPlan !== null}
              onChange={(e) => {
                alternar(item, e.target.checked);
              }}
            />
            <div>
              <p>
                <strong>{item.nombre}</strong>{' '}
                {item.yaEnPlan !== null ? (
                  <Pildora tono="completado">
                    {t('paar.catalogo.yaEnPlan', { codigo: item.yaEnPlan })}
                  </Pildora>
                ) : null}
              </p>
              <p className="configuracion__ayuda">
                {item.periodicidad === '' ? '—' : item.periodicidad}
                {' · '}
                {item.periodoReconocido
                  ? describirMeses(item.mesesSugeridos)
                  : t('paar.catalogo.noReconocido')}
                {' · '}
                {item.horasSugeridas} h
                {item.responsable ? ` · ${item.responsable.codigo} ${item.responsable.nombre}` : ''}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
