/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import type { RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoSeleccion,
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
import { DialogoAlta } from '../administracion/PaginaUsuarios';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion, usePersonasDelDirectorio } from './api';

type Integrante = RespuestaConfiguracionAuditoria['equipo'][number];

interface Formulario {
  nombre: string;
  puesto: string;
  especialidad: string;
}
const FORMULARIO_VACIO: Formulario = { nombre: '', puesto: '', especialidad: '' };

/** Pestaña «Equipo» (RF-91, CA-13.2): quién integra Auditoría Interna y cuál es su columna de horas. */
export function PestanaEquipo({ equipo }: { equipo: Integrante[] }) {
  const { guardar, guardarConAviso } = useGuardarConfiguracion();
  const personas = usePersonasDelDirectorio();
  // `undefined` = cerrado; `'nuevo'` = alta; un integrante = edición.
  const [editando, setEditando] = useState<Integrante | 'nuevo' | undefined>(undefined);
  const [quitando, setQuitando] = useState<Integrante | undefined>(undefined);
  const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_VACIO);
  const [personaId, setPersonaId] = useState<string>('');
  const [altaUsuario, setAltaUsuario] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  const persona = (personas.data ?? []).find((candidata) => candidata.id === personaId);

  function abrir(destino: Integrante | 'nuevo'): void {
    if (destino === 'nuevo') {
      setFormulario(FORMULARIO_VACIO);
      setPersonaId('');
    } else {
      setFormulario({
        nombre: destino.nombre,
        puesto: destino.puesto,
        especialidad: destino.especialidad,
      });
    }
    setError(undefined);
    setEditando(destino);
  }

  function elegirPersona(id: string): void {
    setPersonaId(id);
    const elegida = (personas.data ?? []).find((candidata) => candidata.id === id);
    // Nombre y cargo vienen de la cuenta (AD o local); la especialidad sigue siendo editable.
    setFormulario((anterior) => ({
      ...anterior,
      nombre: elegida?.nombreCompleto ?? '',
      puesto: elegida?.cargo ?? '',
    }));
  }

  async function enviar(): Promise<void> {
    if (!editando) return;
    if (editando === 'nuevo' && personaId === '') {
      setError(t('configuracion.equipo.sinPersonaElegida'));
      return;
    }
    setGuardando(true);
    setError(undefined);
    try {
      if (editando === 'nuevo') {
        await guardar({
          metodo: 'POST',
          ruta: '/integrantes',
          cuerpo: { ...formulario, usuarioId: personaId },
        });
      } else {
        await guardar({
          metodo: 'PATCH',
          ruta: `/integrantes/${editando.id}`,
          cuerpo: { version: editando.version, ...formulario },
        });
      }
      setEditando(undefined);
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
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
      fijada: true,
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
        {editando === 'nuevo' ? (
          <div className="configuracion__campos">
            <div className="configuracion__persona">
              <CampoSeleccion
                etiqueta={t('configuracion.equipo.persona')}
                ayuda={
                  (personas.data ?? []).length === 0
                    ? t('configuracion.equipo.sinPersonas')
                    : t('configuracion.equipo.personaAyuda')
                }
                opciones={[
                  { valor: '', etiqueta: '—' },
                  ...(personas.data ?? []).map((candidata) => ({
                    valor: candidata.id,
                    etiqueta:
                      candidata.origen === 'ldap'
                        ? `${candidata.nombreCompleto} (AD)`
                        : candidata.nombreCompleto,
                  })),
                ]}
                value={personaId}
                error={erroresDeCampo.usuarioId}
                onChange={(evento) => {
                  elegirPersona(evento.target.value);
                }}
              />
              <Boton
                variante="secundario"
                icono={<UserPlus size={16} />}
                onClick={() => {
                  setEditando(undefined);
                  setAltaUsuario(true);
                }}
              >
                {t('configuracion.equipo.nuevoUsuario')}
              </Boton>
            </div>
            <CampoTexto
              etiqueta={t('configuracion.equipo.nombre')}
              value={formulario.nombre}
              disabled
              onChange={() => undefined}
            />
            <CampoTexto
              etiqueta={t('configuracion.equipo.puesto')}
              value={formulario.puesto}
              disabled
              onChange={() => undefined}
            />
            <CampoTexto
              etiqueta={t('configuracion.equipo.area')}
              value={persona?.departamento ?? ''}
              disabled
              onChange={() => undefined}
            />
            <CampoTexto
              etiqueta={t('configuracion.equipo.especialidad')}
              {...campo('especialidad')}
            />
          </div>
        ) : (
          <div className="configuracion__campos">
            <CampoTexto
              etiqueta={t('configuracion.equipo.codigoAutomatico')}
              ayuda={t('configuracion.equipo.codigoAyuda')}
              value={editando?.codigo ?? ''}
              disabled
              onChange={() => undefined}
            />
            <CampoTexto etiqueta={t('configuracion.equipo.nombre')} {...campo('nombre')} />
            <CampoTexto etiqueta={t('configuracion.equipo.puesto')} {...campo('puesto')} />
            <CampoTexto
              etiqueta={t('configuracion.equipo.especialidad')}
              {...campo('especialidad')}
            />
          </div>
        )}
      </Modal>

      {altaUsuario ? (
        <DialogoAlta
          alCerrar={() => {
            setAltaUsuario(false);
            void personas.refetch();
          }}
        />
      ) : null}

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
