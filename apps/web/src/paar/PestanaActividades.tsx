import { describirMeses, type RespuestaActividad, type RespuestaPlan } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoTexto,
  DialogoConfirmacion,
  EstadoVacio,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { DialogoCatalogo } from './DialogoCatalogo';
import { FormularioActividad } from './FormularioActividad';
import { useActividades, useCambioPlan } from './api';

/** Pestaña «Actividades» (RF-12, RF-13, RF-15, RF-21): el listado de trabajos del año con sus horas. */
export function PestanaActividades({ plan }: { plan: RespuestaPlan }) {
  const permisos = useSesionActiva().permisos;
  const editable = plan.estado === 'borrador' && permisos.includes('plan.editar_borrador');
  const actividades = useActividades(plan.anio);
  const { ejecutarConAviso } = useCambioPlan();
  const [formulario, setFormulario] = useState<RespuestaActividad | 'nueva' | undefined>(undefined);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const [eliminando, setEliminando] = useState<RespuestaActividad | undefined>(undefined);
  const [motivo, setMotivo] = useState('');

  const columnas: ColumnaTabla<RespuestaActividad>[] = [
    {
      clave: 'codigo',
      titulo: t('paar.actividades.codigo'),
      celda: (fila) => <strong>{fila.codigo}</strong>,
    },
    {
      clave: 'nombre',
      titulo: t('paar.actividades.nombre'),
      celda: (fila) => (
        <>
          {fila.nombre}
          {fila.solicitadaPor ? (
            <span className="sg-cronograma__detalle">
              {t('paar.actividades.solicitadaPor', { quien: fila.solicitadaPor })}
            </span>
          ) : null}
        </>
      ),
    },
    {
      clave: 'tipo',
      titulo: t('paar.actividades.tipo'),
      celda: (fila) => (
        <Pildora tono={fila.tipo === 'basada_en_riesgo' ? 'azul' : 'neutro'}>
          {t(`paar.tipos.${fila.tipo}`)}
        </Pildora>
      ),
    },
    {
      clave: 'unidad',
      titulo: t('paar.actividades.unidad'),
      celda: (fila) => fila.codigoUnidad ?? t('paar.actividades.sinUnidad'),
    },
    {
      clave: 'periodo',
      titulo: t('paar.actividades.periodo'),
      celda: (fila) =>
        fila.meses.length > 0 ? describirMeses(fila.meses) : t('paar.actividades.sinMeses'),
    },
    {
      clave: 'horas',
      titulo: t('paar.actividades.horas'),
      alineacion: 'derecha',
      celda: (fila) => fila.totalHoras,
    },
    ...(editable
      ? [
          {
            clave: 'acciones',
            titulo: t('paar.actividades.acciones'),
            alineacion: 'derecha' as const,
            celda: (fila: RespuestaActividad) => (
              <span className="configuracion__acciones">
                <BotonIcono
                  etiqueta={`${t('paar.actividades.editar')} ${fila.codigo}`}
                  icono={<Pencil />}
                  onClick={() => {
                    setFormulario(fila);
                  }}
                />
                <BotonIcono
                  etiqueta={`${t('paar.actividades.eliminar')} ${fila.codigo}`}
                  icono={<Trash2 />}
                  variante="peligro"
                  onClick={() => {
                    setMotivo('');
                    setEliminando(fila);
                  }}
                />
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="configuracion__rejilla">
      <Tarjeta
        titulo={t('paar.actividades.titulo')}
        acciones={
          editable ? (
            <span className="configuracion__acciones">
              <Boton
                variante="secundario"
                icono={<BookOpen size={16} />}
                onClick={() => {
                  setCatalogoAbierto(true);
                }}
              >
                {t('paar.actividades.desdeCatalogo')}
              </Boton>
              <Boton
                icono={<Plus size={16} />}
                onClick={() => {
                  setFormulario('nueva');
                }}
              >
                {t('paar.actividades.agregar')}
              </Boton>
            </span>
          ) : undefined
        }
      >
        <p className="configuracion__ayuda">{t('paar.actividades.descripcion')}</p>
        {actividades.isPending ? <p role="status">{t('paar.cargando')}</p> : null}
        {actividades.isError ? (
          <EstadoVacio icono={<AlertCircle size={28} />} titulo={t('paar.errorCarga')} />
        ) : null}
        {actividades.data ? (
          <Tabla
            descripcion={t('paar.actividades.tabla')}
            columnas={columnas}
            filas={actividades.data}
            clave={(fila) => fila.id}
            vacio={
              <EstadoVacio
                titulo={t('paar.actividades.vacio')}
                descripcion={t('paar.actividades.vacioDescripcion')}
              />
            }
          />
        ) : null}
      </Tarjeta>

      {formulario !== undefined ? (
        <FormularioActividad
          anio={plan.anio}
          actividad={formulario === 'nueva' ? undefined : formulario}
          alCerrar={() => {
            setFormulario(undefined);
          }}
        />
      ) : null}
      {catalogoAbierto ? (
        <DialogoCatalogo
          anio={plan.anio}
          alCerrar={() => {
            setCatalogoAbierto(false);
          }}
        />
      ) : null}

      <DialogoConfirmacion
        abierto={eliminando !== undefined}
        alCerrar={() => {
          setEliminando(undefined);
        }}
        titulo={t('paar.actividades.eliminarTitulo', { codigo: eliminando?.codigo ?? '' })}
        descripcion={t('paar.actividades.eliminarDescripcion')}
        textoConfirmar={t('paar.actividades.eliminar')}
        textoCancelar={t('comun.cancelar')}
        peligro
        contenido={
          <CampoTexto
            etiqueta={t('paar.actividades.eliminarMotivo')}
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
            }}
          />
        }
        alConfirmar={() => {
          const objetivo = eliminando;
          setEliminando(undefined);
          if (objetivo)
            void ejecutarConAviso({
              metodo: 'DELETE',
              ruta: `/${String(plan.anio)}/actividades/${objetivo.id}`,
              ...(motivo.trim() === '' ? {} : { cuerpo: { motivo: motivo.trim() } }),
            });
        }}
      />
    </div>
  );
}
