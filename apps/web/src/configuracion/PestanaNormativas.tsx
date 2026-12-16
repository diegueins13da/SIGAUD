import type { RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoSeleccion,
  CampoTexto,
  CasillaVerificacion,
  DialogoConfirmacion,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion } from './api';

type Actividad = RespuestaConfiguracionAuditoria['actividadesNormativas'][number];
type Indicador = RespuestaConfiguracionAuditoria['indicadores'][number];
type Integrante = RespuestaConfiguracionAuditoria['equipo'][number];

interface FormularioActividad {
  nombre: string;
  periodicidad: string;
  horasSugeridas: string;
  integranteResponsableId: string;
  activa: boolean;
}
interface FormularioIndicador {
  nombre: string;
  criterio: string;
  operador: '>=' | '<=';
  meta: string;
  activo: boolean;
}

/** Pestaña «Normativas e indicadores» (RF-93, RF-94). */
export function PestanaNormativas({
  actividades,
  indicadores,
  equipo,
}: {
  actividades: Actividad[];
  indicadores: Indicador[];
  equipo: Integrante[];
}) {
  return (
    <div className="configuracion__rejilla">
      <CatalogoNormativo actividades={actividades} equipo={equipo} />
      <ListaIndicadores indicadores={indicadores} />
    </div>
  );
}

function CatalogoNormativo({
  actividades,
  equipo,
}: {
  actividades: Actividad[];
  equipo: Integrante[];
}) {
  const { guardar, guardarConAviso } = useGuardarConfiguracion();
  const [editando, setEditando] = useState<Actividad | 'nueva' | undefined>(undefined);
  const [eliminando, setEliminando] = useState<Actividad | undefined>(undefined);
  const [formulario, setFormulario] = useState<FormularioActividad>({
    nombre: '',
    periodicidad: '',
    horasSugeridas: '0',
    integranteResponsableId: '',
    activa: true,
  });
  const [error, setError] = useState<string | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);

  function abrir(destino: Actividad | 'nueva'): void {
    setFormulario(
      destino === 'nueva'
        ? {
            nombre: '',
            periodicidad: '',
            horasSugeridas: '0',
            integranteResponsableId: '',
            activa: true,
          }
        : {
            nombre: destino.nombre,
            periodicidad: destino.periodicidad,
            horasSugeridas: String(destino.horasSugeridas),
            integranteResponsableId: destino.integranteResponsableId ?? '',
            activa: destino.activa,
          },
    );
    setError(undefined);
    setEditando(destino);
  }

  async function enviar(): Promise<void> {
    if (!editando) return;
    setGuardando(true);
    setError(undefined);
    const cuerpo = {
      nombre: formulario.nombre,
      periodicidad: formulario.periodicidad,
      horasSugeridas: Number(formulario.horasSugeridas),
      integranteResponsableId: formulario.integranteResponsableId || null,
    };
    try {
      if (editando === 'nueva') {
        await guardar({ metodo: 'POST', ruta: '/actividades-normativas', cuerpo });
      } else {
        await guardar({
          metodo: 'PATCH',
          ruta: `/actividades-normativas/${editando.id}`,
          cuerpo: { ...cuerpo, activa: formulario.activa, version: editando.version },
        });
      }
      setEditando(undefined);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    } finally {
      setGuardando(false);
    }
  }

  const nombreDe = (id: string | null): string =>
    equipo.find((integrante) => integrante.id === id)?.nombre ??
    t('configuracion.normativas.sinResponsable');

  const columnas: ColumnaTabla<Actividad>[] = [
    { clave: 'nombre', titulo: t('configuracion.normativas.nombre'), celda: (fila) => fila.nombre },
    {
      clave: 'periodicidad',
      titulo: t('configuracion.normativas.periodicidad'),
      celda: (fila) => fila.periodicidad,
    },
    {
      clave: 'horas',
      titulo: t('configuracion.normativas.horas'),
      alineacion: 'derecha',
      celda: (fila) => fila.horasSugeridas,
    },
    {
      clave: 'responsable',
      titulo: t('configuracion.normativas.responsable'),
      celda: (fila) => nombreDe(fila.integranteResponsableId),
    },
    {
      clave: 'estado',
      titulo: t('configuracion.normativas.estado'),
      celda: (fila) => (
        <Pildora tono={fila.activa ? 'completado' : 'neutro'}>
          {fila.activa
            ? t('configuracion.normativas.activa')
            : t('configuracion.normativas.inactiva')}
        </Pildora>
      ),
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <span className="configuracion__acciones">
          <BotonIcono
            etiqueta={`${t('configuracion.normativas.editar')} ${fila.nombre}`}
            icono={<Pencil />}
            onClick={() => {
              abrir(fila);
            }}
          />
          <BotonIcono
            etiqueta={`${t('configuracion.normativas.eliminar')} ${fila.nombre}`}
            icono={<Trash2 />}
            variante="peligro"
            onClick={() => {
              setEliminando(fila);
            }}
          />
        </span>
      ),
    },
  ];

  return (
    <Tarjeta
      titulo={t('configuracion.normativas.titulo')}
      acciones={
        <Boton
          icono={<Plus size={16} />}
          onClick={() => {
            abrir('nueva');
          }}
        >
          {t('configuracion.normativas.agregar')}
        </Boton>
      }
    >
      <p className="configuracion__ayuda">{t('configuracion.normativas.descripcion')}</p>
      <Tabla
        descripcion={t('configuracion.normativas.tabla')}
        columnas={columnas}
        filas={actividades}
        clave={(fila) => fila.id}
      />

      <Modal
        abierto={editando !== undefined}
        alCerrar={() => {
          setEditando(undefined);
        }}
        titulo={
          editando === 'nueva'
            ? t('configuracion.normativas.nuevoTitulo')
            : t('configuracion.normativas.editarTitulo')
        }
        error={error}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => {
                setEditando(undefined);
              }}
            >
              {t('comun.cancelar')}
            </Boton>
            <Boton
              cargando={guardando}
              onClick={() => {
                void enviar();
              }}
            >
              {t('configuracion.normativas.guardar')}
            </Boton>
          </>
        }
      >
        <div className="configuracion__campos">
          <CampoTexto
            etiqueta={t('configuracion.normativas.nombre')}
            value={formulario.nombre}
            onChange={(e) => {
              setFormulario({ ...formulario, nombre: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('configuracion.normativas.periodicidad')}
            ayuda={t('configuracion.normativas.periodicidadAyuda')}
            value={formulario.periodicidad}
            onChange={(e) => {
              setFormulario({ ...formulario, periodicidad: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('configuracion.normativas.horas')}
            type="number"
            min={0}
            value={formulario.horasSugeridas}
            onChange={(e) => {
              setFormulario({ ...formulario, horasSugeridas: e.target.value });
            }}
          />
          <CampoSeleccion
            etiqueta={t('configuracion.normativas.responsable')}
            value={formulario.integranteResponsableId}
            opciones={[
              { valor: '', etiqueta: t('configuracion.normativas.sinResponsable') },
              ...equipo
                .filter(
                  (integrante) =>
                    integrante.activo || integrante.id === formulario.integranteResponsableId,
                )
                .map((integrante) => ({
                  valor: integrante.id,
                  etiqueta: `${integrante.codigo} · ${integrante.nombre}`,
                })),
            ]}
            onChange={(e) => {
              setFormulario({ ...formulario, integranteResponsableId: e.target.value });
            }}
          />
          {editando !== 'nueva' ? (
            <CasillaVerificacion
              etiqueta={t('configuracion.normativas.activa')}
              checked={formulario.activa}
              onChange={(e) => {
                setFormulario({ ...formulario, activa: e.target.checked });
              }}
            />
          ) : null}
        </div>
      </Modal>

      <DialogoConfirmacion
        abierto={eliminando !== undefined}
        alCerrar={() => {
          setEliminando(undefined);
        }}
        titulo={t('configuracion.normativas.eliminarTitulo', { nombre: eliminando?.nombre ?? '' })}
        descripcion={t('configuracion.normativas.eliminarDescripcion')}
        textoConfirmar={t('configuracion.normativas.eliminar')}
        textoCancelar={t('comun.cancelar')}
        peligro
        alConfirmar={() => {
          const objetivo = eliminando;
          setEliminando(undefined);
          if (objetivo)
            void guardarConAviso({
              metodo: 'DELETE',
              ruta: `/actividades-normativas/${objetivo.id}`,
            });
        }}
      />
    </Tarjeta>
  );
}

function ListaIndicadores({ indicadores }: { indicadores: Indicador[] }) {
  const { guardar, guardarConAviso } = useGuardarConfiguracion();
  const [editando, setEditando] = useState<Indicador | 'nuevo' | undefined>(undefined);
  const [eliminando, setEliminando] = useState<Indicador | undefined>(undefined);
  const [formulario, setFormulario] = useState<FormularioIndicador>({
    nombre: '',
    criterio: '',
    operador: '>=',
    meta: '90',
    activo: true,
  });
  const [error, setError] = useState<string | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);

  function abrir(destino: Indicador | 'nuevo'): void {
    setFormulario(
      destino === 'nuevo'
        ? { nombre: '', criterio: '', operador: '>=', meta: '90', activo: true }
        : {
            nombre: destino.nombre,
            criterio: destino.criterio,
            operador: destino.operador,
            meta: String(destino.meta),
            activo: destino.activo,
          },
    );
    setError(undefined);
    setEditando(destino);
  }

  async function enviar(): Promise<void> {
    if (!editando) return;
    setGuardando(true);
    setError(undefined);
    try {
      if (editando === 'nuevo') {
        await guardar({
          metodo: 'POST',
          ruta: '/indicadores',
          cuerpo: {
            nombre: formulario.nombre,
            criterio: formulario.criterio,
            operador: formulario.operador,
            meta: Number(formulario.meta),
          },
        });
      } else {
        await guardar({
          metodo: 'PATCH',
          ruta: `/indicadores/${editando.id}`,
          cuerpo: {
            version: editando.version,
            nombre: formulario.nombre,
            criterio: formulario.criterio,
            meta: Number(formulario.meta),
            activo: formulario.activo,
            // El operador de un indicador automático es fijo: solo se envía en los manuales.
            ...(editando.tipo === 'manual' ? { operador: formulario.operador } : {}),
          },
        });
      }
      setEditando(undefined);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    } finally {
      setGuardando(false);
    }
  }

  const columnas: ColumnaTabla<Indicador>[] = [
    {
      clave: 'nombre',
      titulo: t('configuracion.indicadores.nombre'),
      celda: (fila) => fila.nombre,
    },
    {
      clave: 'criterio',
      titulo: t('configuracion.indicadores.criterio'),
      celda: (fila) => fila.criterio,
    },
    {
      clave: 'meta',
      titulo: t('configuracion.indicadores.meta'),
      alineacion: 'derecha',
      celda: (fila) => `${fila.operador} ${String(fila.meta)} %`,
    },
    {
      clave: 'tipo',
      titulo: t('configuracion.indicadores.tipo'),
      celda: (fila) =>
        fila.tipo === 'automatico'
          ? t('configuracion.indicadores.automatico')
          : t('configuracion.indicadores.manual'),
    },
    {
      clave: 'estado',
      titulo: t('configuracion.indicadores.estado'),
      celda: (fila) => (
        <Pildora tono={fila.activo ? 'completado' : 'neutro'}>
          {fila.activo
            ? t('configuracion.indicadores.activo')
            : t('configuracion.indicadores.inactivo')}
        </Pildora>
      ),
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <span className="configuracion__acciones">
          <BotonIcono
            etiqueta={`${t('configuracion.indicadores.editar')} ${fila.nombre}`}
            icono={<Pencil />}
            onClick={() => {
              abrir(fila);
            }}
          />
          {fila.tipo === 'manual' ? (
            <BotonIcono
              etiqueta={`${t('configuracion.indicadores.eliminar')} ${fila.nombre}`}
              icono={<Trash2 />}
              variante="peligro"
              onClick={() => {
                setEliminando(fila);
              }}
            />
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <Tarjeta
      titulo={t('configuracion.indicadores.titulo')}
      acciones={
        <Boton
          icono={<Plus size={16} />}
          onClick={() => {
            abrir('nuevo');
          }}
        >
          {t('configuracion.indicadores.agregar')}
        </Boton>
      }
    >
      <p className="configuracion__ayuda">{t('configuracion.indicadores.descripcion')}</p>
      <Tabla
        descripcion={t('configuracion.indicadores.tabla')}
        columnas={columnas}
        filas={indicadores}
        clave={(fila) => fila.id}
      />

      <Modal
        abierto={editando !== undefined}
        alCerrar={() => {
          setEditando(undefined);
        }}
        titulo={
          editando === 'nuevo'
            ? t('configuracion.indicadores.nuevoTitulo')
            : t('configuracion.indicadores.editarTitulo')
        }
        error={error}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => {
                setEditando(undefined);
              }}
            >
              {t('comun.cancelar')}
            </Boton>
            <Boton
              cargando={guardando}
              onClick={() => {
                void enviar();
              }}
            >
              {t('configuracion.indicadores.guardar')}
            </Boton>
          </>
        }
      >
        <div className="configuracion__campos">
          <CampoTexto
            etiqueta={t('configuracion.indicadores.nombre')}
            value={formulario.nombre}
            onChange={(e) => {
              setFormulario({ ...formulario, nombre: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('configuracion.indicadores.criterio')}
            value={formulario.criterio}
            onChange={(e) => {
              setFormulario({ ...formulario, criterio: e.target.value });
            }}
          />
          <CampoSeleccion
            etiqueta={t('configuracion.indicadores.operador')}
            value={formulario.operador}
            disabled={editando !== 'nuevo' && editando?.tipo === 'automatico'}
            opciones={[
              { valor: '>=', etiqueta: t('configuracion.indicadores.mayorIgual') },
              { valor: '<=', etiqueta: t('configuracion.indicadores.menorIgual') },
            ]}
            onChange={(e) => {
              setFormulario({ ...formulario, operador: e.target.value as '>=' | '<=' });
            }}
          />
          <CampoTexto
            etiqueta={t('configuracion.indicadores.meta')}
            ayuda={t('configuracion.indicadores.metaAyuda')}
            type="number"
            min={0}
            max={100}
            value={formulario.meta}
            onChange={(e) => {
              setFormulario({ ...formulario, meta: e.target.value });
            }}
          />
          {editando !== 'nuevo' ? (
            <CasillaVerificacion
              etiqueta={t('configuracion.indicadores.activo')}
              checked={formulario.activo}
              onChange={(e) => {
                setFormulario({ ...formulario, activo: e.target.checked });
              }}
            />
          ) : null}
        </div>
      </Modal>

      <DialogoConfirmacion
        abierto={eliminando !== undefined}
        alCerrar={() => {
          setEliminando(undefined);
        }}
        titulo={t('configuracion.indicadores.eliminarTitulo', { nombre: eliminando?.nombre ?? '' })}
        descripcion={t('configuracion.indicadores.eliminarDescripcion')}
        textoConfirmar={t('configuracion.indicadores.eliminar')}
        textoCancelar={t('comun.cancelar')}
        peligro
        alConfirmar={() => {
          const objetivo = eliminando;
          setEliminando(undefined);
          if (objetivo)
            void guardarConAviso({ metodo: 'DELETE', ruta: `/indicadores/${objetivo.id}` });
        }}
      />
    </Tarjeta>
  );
}
