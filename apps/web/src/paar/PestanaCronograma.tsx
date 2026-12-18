import type { RespuestaActividad, RespuestaPlan } from '@sigaud/shared';
import { Cronograma, Esqueleto, EstadoVacio, type FilaCronograma, Tarjeta } from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { FormularioActividad } from './FormularioActividad';
import { useActividades, useCambioPlan, useUnidades } from './api';

const nombreMes = (mes: number): string => t(`paar.mesesCortos.${String(mes - 1)}`);
const NOMBRES_MESES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(nombreMes);

/**
 * Pestaña «Cronograma» (RF-13, 06 §4): una fila por actividad y un mes por columna. En borrador, un clic
 * en el mes lo marca o lo desmarca y un clic en el nombre abre la actividad para editarla.
 */
export function PestanaCronograma({ plan }: { plan: RespuestaPlan }) {
  const permisos = useSesionActiva().permisos;
  const editable = plan.estado === 'borrador' && permisos.includes('plan.editar_borrador');
  const actividades = useActividades(plan.anio);
  const unidades = useUnidades(plan.anio);
  const { ejecutarConAviso, ejecutando } = useCambioPlan();
  const [editando, setEditando] = useState<RespuestaActividad | undefined>(undefined);

  if (actividades.isPending) return <Esqueleto forma="tarjetas" etiqueta={t('paar.cargando')} />;
  if (actividades.isError)
    return <EstadoVacio icono={<AlertCircle size={28} />} titulo={t('paar.errorCarga')} />;

  const datos = actividades.data;
  const filas: FilaCronograma[] = datos.map((actividad) => {
    const unidad = unidades.data?.find((candidata) => candidata.codigo === actividad.codigoUnidad);
    const detalle = !unidad
      ? t('paar.cronograma.sinUnidad')
      : unidad.nivel
        ? t('paar.cronograma.unidadNivel', { unidad: unidad.codigo, nivel: unidad.nivel.nombre })
        : t('paar.cronograma.unidad', { unidad: unidad.codigo });
    return {
      id: actividad.id,
      codigo: actividad.codigo,
      nombre: actividad.nombre,
      meses: actividad.meses,
      detalle,
      ...(actividad.cambioPendiente
        ? {
            pendiente:
              actividad.cambioPendiente.tipo === 'agregar'
                ? t('paar.cronograma.pendienteAlta')
                : t('paar.cronograma.pendienteCambio'),
          }
        : {}),
      ...(unidad?.nivel ? { tono: unidad.nivel.color } : {}),
    };
  });

  const alternarMes = (fila: FilaCronograma, mes: number, activo: boolean): void => {
    const actividad = datos.find((candidata) => candidata.id === fila.id);
    // Mientras se guarda el clic anterior no se manda otro: llevaría una versión que ya cambió.
    if (!actividad || ejecutando) return;
    void ejecutarConAviso({
      metodo: 'POST',
      ruta: `/${String(plan.anio)}/actividades/${actividad.id}/meses`,
      cuerpo: { mes, activo, version: actividad.version },
    });
  };

  return (
    <Tarjeta titulo={t('paar.cronograma.titulo')}>
      <p className="configuracion__ayuda">
        {editable
          ? t('paar.cronograma.descripcionEditable')
          : t('paar.cronograma.descripcionLectura')}
      </p>
      <Cronograma
        descripcion={t('paar.cronograma.tabla')}
        etiquetaColumnaActividad={t('paar.cronograma.columna')}
        nombresMeses={NOMBRES_MESES}
        filas={filas}
        etiquetaMes={(fila, mes, activo) =>
          t(
            editable
              ? activo
                ? 'paar.cronograma.desmarcar'
                : 'paar.cronograma.marcar'
              : 'paar.cronograma.programada',
            { codigo: fila.codigo, mes: nombreMes(mes) },
          )
        }
        {...(editable
          ? {
              alAlternarMes: alternarMes,
              alAbrirFila: (fila: FilaCronograma) => {
                setEditando(datos.find((candidata) => candidata.id === fila.id));
              },
            }
          : {})}
        vacio={
          <EstadoVacio
            titulo={t('paar.cronograma.vacio')}
            descripcion={t('paar.cronograma.vacioDescripcion')}
          />
        }
      />
      <p className="configuracion__ayuda">{t('paar.cronograma.leyenda')}</p>
      {editando ? (
        <FormularioActividad
          anio={plan.anio}
          actividad={editando}
          alCerrar={() => {
            setEditando(undefined);
          }}
        />
      ) : null}
    </Tarjeta>
  );
}
