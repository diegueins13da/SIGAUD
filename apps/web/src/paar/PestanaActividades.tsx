import { describirMeses, type RespuestaActividad, type RespuestaPlan } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoTexto,
  type ColumnaTabla,
  DialogoConfirmacion,
  Esqueleto,
  EstadoVacio,
  Pildora,
  Tabla,
  Tarjeta,
  type TonoPildora,
} from '@sigaud/ui';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  Ban,
  FileUp,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { DialogoCatalogo } from './DialogoCatalogo';
import { AccionesEjecucion } from './Ejecucion';
import { FormularioActividad } from './FormularioActividad';
import { ImportarPlan } from './ImportarPlan';
import { DialogoCancelar, DialogoReprogramar, PanelSolicitudes } from './SolicitudesCambio';
import { useActividades, useCambioPlan } from './api';

const TONO_ESTADO_ACTIVIDAD: Record<RespuestaActividad['estado'], TonoPildora> = {
  planificada: 'neutro',
  inicio_por_aprobar: 'por_vencer',
  en_ejecucion: 'en_plazo',
  reprogramada: 'por_vencer',
  ejecutada: 'completado',
  cancelada: 'vencido',
};

/** Pestaña «Actividades» (RF-12, RF-13, RF-15, RF-21): el listado de trabajos del año con sus horas. */
export function PestanaActividades({ plan }: { plan: RespuestaPlan }) {
  const permisos = useSesionActiva().permisos;
  const editable = plan.estado === 'borrador' && permisos.includes('plan.editar_borrador');
  // Con el plan aprobado o enviado, los cambios se piden con una solicitud y un motivo (F-03).
  const solicitable = plan.estado !== 'borrador' && permisos.includes('plan.solicitar_cambio');
  const actividades = useActividades(plan.anio);
  const { ejecutarConAviso } = useCambioPlan();
  const [formulario, setFormulario] = useState<RespuestaActividad | 'nueva' | undefined>(undefined);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const [importando, setImportando] = useState(false);
  const [eliminando, setEliminando] = useState<RespuestaActividad | undefined>(undefined);
  const [motivo, setMotivo] = useState('');
  const [solicitando, setSolicitando] = useState<RespuestaActividad | 'nueva' | undefined>(
    undefined,
  );
  const [reprogramando, setReprogramando] = useState<RespuestaActividad | undefined>(undefined);
  const [cancelando, setCancelando] = useState<RespuestaActividad | undefined>(undefined);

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
          {fila.cambioPendiente ? (
            <span className="sg-cronograma__pendiente">
              {fila.cambioPendiente.tipo === 'agregar'
                ? t('paar.cronograma.pendienteAlta')
                : t('paar.cronograma.pendienteCambio')}
            </span>
          ) : null}
          {fila.solicitadaPor ? (
            <span className="sg-cronograma__detalle">
              {t('paar.actividades.solicitadaPor', { quien: fila.solicitadaPor })}
            </span>
          ) : null}
          {fila.inicio ? (
            <span className="sg-cronograma__detalle">
              {t('paar.ejecucion.programaDe', {
                programa: fila.inicio.referenciaPrograma,
                area: fila.inicio.cargoNotificado ?? '—',
              })}
              {fila.inicio.notaDevolucion
                ? ` · ${t('paar.ejecucion.devueltoCon', { nota: fila.inicio.notaDevolucion })}`
                : ''}
            </span>
          ) : null}
          {fila.horasReales !== null ? (
            <span className="sg-cronograma__detalle">
              {t('paar.ejecucion.horasRealesDe', {
                reales: fila.horasReales,
                planificadas: fila.totalHoras,
              })}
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
    ...(plan.estado === 'borrador'
      ? []
      : [
          {
            clave: 'estado',
            titulo: t('paar.ejecucion.estado'),
            celda: (fila: RespuestaActividad) => (
              <Pildora tono={TONO_ESTADO_ACTIVIDAD[fila.estado]}>
                {t(`paar.ejecucion.estados.${fila.estado}`)}
              </Pildora>
            ),
          },
        ]),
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
            fijada: true,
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
    ...(solicitable
      ? [
          {
            clave: 'acciones',
            fijada: true,
            titulo: t('paar.actividades.acciones'),
            alineacion: 'derecha' as const,
            celda: (fila: RespuestaActividad) => {
              const cerrada = fila.estado === 'ejecutada' || fila.estado === 'cancelada';
              const bloqueada = cerrada || fila.cambioPendiente !== null;
              return (
                <span className="configuracion__acciones">
                  <AccionesEjecucion anio={plan.anio} actividad={fila} />
                  <BotonIcono
                    etiqueta={`${t('paar.cambios.solicitarCambio')} ${fila.codigo}`}
                    icono={<Pencil />}
                    disabled={bloqueada}
                    onClick={() => {
                      setSolicitando(fila);
                    }}
                  />
                  <BotonIcono
                    etiqueta={`${t('paar.cambios.reprogramar')} ${fila.codigo}`}
                    icono={<CalendarClock />}
                    disabled={bloqueada || fila.meses.length === 0}
                    onClick={() => {
                      setReprogramando(fila);
                    }}
                  />
                  <BotonIcono
                    etiqueta={`${t('paar.cambios.cancelarActividad')} ${fila.codigo}`}
                    icono={<Ban />}
                    variante="peligro"
                    disabled={bloqueada}
                    onClick={() => {
                      setCancelando(fila);
                    }}
                  />
                </span>
              );
            },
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
                icono={<FileUp size={16} />}
                onClick={() => {
                  setImportando(true);
                }}
              >
                {t('paar.actividades.importar')}
              </Boton>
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
          ) : solicitable ? (
            <Boton
              icono={<Plus size={16} />}
              onClick={() => {
                setSolicitando('nueva');
              }}
            >
              {t('paar.cambios.solicitarAlta')}
            </Boton>
          ) : undefined
        }
      >
        <p className="configuracion__ayuda">
          {solicitable ? t('paar.cambios.ayudaAprobado') : t('paar.actividades.descripcion')}
        </p>
        {actividades.isPending ? <Esqueleto forma="tabla" etiqueta={t('paar.cargando')} /> : null}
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
      {solicitando !== undefined ? (
        <FormularioActividad
          anio={plan.anio}
          modo="solicitud"
          actividad={solicitando === 'nueva' ? undefined : solicitando}
          alCerrar={() => {
            setSolicitando(undefined);
          }}
        />
      ) : null}
      {reprogramando ? (
        <DialogoReprogramar
          anio={plan.anio}
          actividad={reprogramando}
          alCerrar={() => {
            setReprogramando(undefined);
          }}
        />
      ) : null}
      {cancelando ? (
        <DialogoCancelar
          anio={plan.anio}
          actividad={cancelando}
          alCerrar={() => {
            setCancelando(undefined);
          }}
        />
      ) : null}
      {plan.estado !== 'borrador' ? <PanelSolicitudes anio={plan.anio} /> : null}
      {importando ? (
        <ImportarPlan
          anio={plan.anio}
          modo="actividades"
          alCerrar={() => {
            setImportando(false);
          }}
          alTerminar={() => {
            setImportando(false);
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
