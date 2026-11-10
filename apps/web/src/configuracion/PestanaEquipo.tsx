/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import type { RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoTexto,
  DialogoConfirmacion,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { Pencil, Power, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion } from './api';

type Integrante = RespuestaConfiguracionAuditoria['equipo'][number];

interface Formulario {
  codigo: string;
  nombre: string;
  puesto: string;
  especialidad: string;
}
const FORMULARIO_VACIO: Formulario = { codigo: '', nombre: '', puesto: '', especialidad: '' };

/** Pestaña «Equipo» (RF-91, CA-13.2): quién integra Auditoría Interna y cuál es su columna de horas. */
export function PestanaEquipo({ equipo }: { equipo: Integrante[] }) {
  const { guardar, guardarConAviso } = useGuardarConfiguracion();
  // `undefined` = cerrado; `'nuevo'` = alta; un integrante = edición.
  const [editando, setEditando] = useState<Integrante | 'nuevo' | undefined>(undefined);
  const [quitando, setQuitando] = useState<Integrante | undefined>(undefined);
  const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_VACIO);
  const [error, setError] = useState<string | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);

  function abrir(destino: Integrante | 'nuevo'): void {
    setFormulario(destino === 'nuevo' ? FORMULARIO_VACIO : { ...destino });
    setError(undefined);
    setEditando(destino);
  }

  async function enviar(): Promise<void> {
    if (!editando) return;
    setGuardando(true);
    setError(undefined);
    try {
      if (editando === 'nuevo') {
        await guardar({ metodo: 'POST', ruta: '/integrantes', cuerpo: formulario });
      } else {
        await guardar({
          metodo: 'PATCH',
          ruta: `/integrantes/${editando.id}`,
          cuerpo: {
            version: editando.version,
            nombre: formulario.nombre,
            puesto: formulario.puesto,
            especialidad: formulario.especialidad,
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

  async function alternarActivo(integrante: Integrante): Promise<void> {
    try {
      await guardar({
        metodo: 'PATCH',
        ruta: `/integrantes/${integrante.id}`,
        cuerpo: { version: integrante.version, activo: !integrante.activo },
      });
    } catch {
      // El error de versión recarga la lista; no hay campo donde mostrarlo.
    }
  }

  const columnas: ColumnaTabla<Integrante>[] = [
    {
      clave: 'codigo',
      titulo: t('configuracion.equipo.codigo'),
      celda: (fila) => <strong>{fila.codigo}</strong>,
    },
    { clave: 'nombre', titulo: t('configuracion.equipo.nombre'), celda: (fila) => fila.nombre },
    { clave: 'puesto', titulo: t('configuracion.equipo.puesto'), celda: (fila) => fila.puesto },
    {
      clave: 'especialidad',
      titulo: t('configuracion.equipo.especialidad'),
      celda: (fila) => fila.especialidad,
    },
    {
      clave: 'estado',
      titulo: t('configuracion.equipo.estado'),
      celda: (fila) => (
        <Pildora tono={fila.activo ? 'completado' : 'neutro'}>
          {fila.activo ? t('configuracion.equipo.activo') : t('configuracion.equipo.inactivo')}
        </Pildora>
      ),
    },
    {
      clave: 'acciones',
      titulo: t('configuracion.equipo.acciones'),
      alineacion: 'derecha',
      celda: (fila) => (
        <span className="configuracion__acciones">
          <BotonIcono
            etiqueta={`${t('configuracion.equipo.editar')} ${fila.nombre}`}
            icono={<Pencil />}
            onClick={() => {
              abrir(fila);
            }}
          />
          <BotonIcono
            etiqueta={`${fila.activo ? t('configuracion.equipo.desactivar') : t('configuracion.equipo.activar')} ${fila.nombre}`}
            icono={<Power />}
            onClick={() => {
              void alternarActivo(fila);
            }}
          />
          <BotonIcono
            etiqueta={`${t('configuracion.equipo.quitar')} ${fila.nombre}`}
            icono={<Trash2 />}
            variante="peligro"
            onClick={() => {
              setQuitando(fila);
            }}
          />
        </span>
      ),
    },
  ];

  const campo = (clave: keyof Formulario) => ({
    value: formulario[clave],
    onChange: (evento: { target: { value: string } }) => {
      setFormulario((anterior) => ({ ...anterior, [clave]: evento.target.value }));
    },
  });

  return (
    <Tarjeta
      titulo={t('configuracion.equipo.titulo')}
      acciones={
        <Boton
          icono={<UserPlus size={16} />}
          onClick={() => {
            abrir('nuevo');
          }}
        >
          {t('configuracion.equipo.agregar')}
        </Boton>
      }
    >
      <p className="configuracion__ayuda">{t('configuracion.equipo.descripcion')}</p>
      <Tabla
        descripcion={t('configuracion.equipo.tabla')}
        columnas={columnas}
        filas={equipo}
        clave={(fila) => fila.id}
      />

      <Modal
        abierto={editando !== undefined}
        alCerrar={() => {
          setEditando(undefined);
        }}
        titulo={
          editando === 'nuevo'
            ? t('configuracion.equipo.nuevoTitulo')
            : t('configuracion.equipo.editarTitulo')
        }
        {...(editando === 'nuevo'
          ? { descripcion: t('configuracion.equipo.nuevoDescripcion') }
          : {})}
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
              {t('configuracion.equipo.guardar')}
            </Boton>
          </>
        }
      >
        <div className="configuracion__campos">
          <CampoTexto
            etiqueta={t('configuracion.equipo.codigo')}
            ayuda={t('configuracion.equipo.codigoAyuda')}
            disabled={editando !== 'nuevo'}
            maxLength={10}
            {...campo('codigo')}
          />
          <CampoTexto etiqueta={t('configuracion.equipo.nombre')} {...campo('nombre')} />
          <CampoTexto etiqueta={t('configuracion.equipo.puesto')} {...campo('puesto')} />
          <CampoTexto
            etiqueta={t('configuracion.equipo.especialidad')}
            {...campo('especialidad')}
          />
        </div>
      </Modal>

      <DialogoConfirmacion
        abierto={quitando !== undefined}
        alCerrar={() => {
          setQuitando(undefined);
        }}
        titulo={
          quitando?.conHoras
            ? t('configuracion.equipo.noSePuedeQuitarTitulo', { nombre: quitando.nombre })
            : t('configuracion.equipo.quitarTitulo', { nombre: quitando?.nombre ?? '' })
        }
        descripcion={
          quitando?.conHoras
            ? t('configuracion.equipo.noSePuedeQuitarDescripcion')
            : t('configuracion.equipo.quitarDescripcion')
        }
        informativo={quitando?.conHoras ?? false}
        peligro
        textoConfirmar={t('configuracion.equipo.quitar')}
        textoCancelar={t('comun.cancelar')}
        alConfirmar={() => {
          const objetivo = quitando;
          setQuitando(undefined);
          if (objetivo) {
            void guardarConAviso({ metodo: 'DELETE', ruta: `/integrantes/${objetivo.id}` });
          }
        }}
      />
    </Tarjeta>
  );
}
