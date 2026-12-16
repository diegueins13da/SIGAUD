import type { RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoAreaTexto,
  CampoSeleccion,
  CampoTexto,
  DialogoConfirmacion,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { Lock, Pencil, ShieldPlus, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion } from './api';

type Rol = RespuestaConfiguracionAuditoria['roles'][number];

const ROLES_BASE_PARA_NUEVOS = [
  'auditor',
  'jefatura_auditoria',
  'auditado',
  'gerencia',
  'organo_aprobador',
];

/**
 * Pestaña «Roles» (RF-96, CA-13.3): renombrar los roles y crear otros con los permisos de un rol base. Cambiar el
 * nombre solo cambia el texto que ven las personas; los permisos siguen siendo los del rol base.
 */
export function PestanaRoles({ roles }: { roles: Rol[] }) {
  const { guardar, guardarConAviso } = useGuardarConfiguracion();
  // `undefined` = cerrado; `'nuevo'` = alta; un rol = edición.
  const [editando, setEditando] = useState<Rol | 'nuevo' | undefined>(undefined);
  const [quitando, setQuitando] = useState<Rol | undefined>(undefined);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [base, setBase] = useState('auditor');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);

  function abrir(destino: Rol | 'nuevo'): void {
    setNombre(destino === 'nuevo' ? '' : destino.nombre);
    setDescripcion(destino === 'nuevo' ? '' : destino.descripcion);
    setBase('auditor');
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
          ruta: '/roles',
          cuerpo: { nombre, descripcion, claveRolBase: base },
        });
      } else {
        await guardar({
          metodo: 'PATCH',
          ruta: `/roles/${editando.clave}`,
          cuerpo: { nombre, descripcion, version: editando.version },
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

  const nombreDeBase = (clave: string): string =>
    roles.find((rol) => rol.clave === clave)?.nombre ?? clave;

  const columnas: ColumnaTabla<Rol>[] = [
    {
      clave: 'nombre',
      titulo: t('configuracion.roles.nombre'),
      celda: (rol) => (
        <span className="roles__nombre">
          {rol.personalizado ? (
            <ShieldPlus size={16} aria-hidden="true" />
          ) : (
            <Lock size={16} aria-hidden="true" />
          )}
          <span>
            <strong>{rol.nombre}</strong>
            {rol.descripcion ? (
              <span className="sg-cronograma__detalle">{rol.descripcion}</span>
            ) : null}
          </span>
        </span>
      ),
    },
    {
      clave: 'tipo',
      titulo: t('configuracion.roles.tipo'),
      celda: (rol) =>
        rol.personalizado ? (
          <Pildora tono="en_plazo">
            {t('configuracion.roles.comoRol', { rol: nombreDeBase(rol.claveBase) })}
          </Pildora>
        ) : (
          <Pildora tono="neutro">{t('configuracion.roles.base')}</Pildora>
        ),
    },
    {
      clave: 'personas',
      titulo: t('configuracion.roles.personas'),
      alineacion: 'derecha',
      celda: (rol) => (
        <span className="roles__personas">
          <Users size={14} aria-hidden="true" /> {rol.usuarios}
        </span>
      ),
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: t('configuracion.roles.acciones'),
      alineacion: 'derecha',
      celda: (rol) => (
        <span className="configuracion__acciones">
          <BotonIcono
            etiqueta={`${t('configuracion.roles.editar')} ${rol.nombre}`}
            icono={<Pencil />}
            onClick={() => {
              abrir(rol);
            }}
          />
          {rol.personalizado ? (
            <BotonIcono
              etiqueta={`${t('configuracion.roles.quitar')} ${rol.nombre}`}
              icono={<Trash2 />}
              variante="peligro"
              onClick={() => {
                setQuitando(rol);
              }}
            />
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <Tarjeta
      titulo={t('configuracion.roles.titulo')}
      acciones={
        <Boton
          icono={<ShieldPlus size={16} />}
          onClick={() => {
            abrir('nuevo');
          }}
        >
          {t('configuracion.roles.nuevo')}
        </Boton>
      }
    >
      <p className="configuracion__ayuda">{t('configuracion.roles.descripcion')}</p>
      <Tabla
        descripcion={t('configuracion.roles.tabla')}
        columnas={columnas}
        filas={roles}
        clave={(rol) => rol.clave}
      />

      <Modal
        abierto={editando !== undefined}
        alCerrar={() => {
          setEditando(undefined);
        }}
        titulo={
          editando === 'nuevo'
            ? t('configuracion.roles.nuevoTitulo')
            : t('configuracion.roles.editarTitulo')
        }
        {...(editando === 'nuevo'
          ? { descripcion: t('configuracion.roles.nuevoDescripcion') }
          : { descripcion: t('configuracion.roles.editarDescripcion') })}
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
              {t('configuracion.roles.guardar')}
            </Boton>
          </>
        }
      >
        <div className="configuracion__campos">
          <CampoTexto
            etiqueta={t('configuracion.roles.nombre')}
            value={nombre}
            error={erroresDeCampo.nombre}
            onChange={(evento) => {
              setNombre(evento.target.value);
            }}
          />
          <CampoAreaTexto
            etiqueta={t('configuracion.roles.descripcionCampo')}
            value={descripcion}
            error={erroresDeCampo.descripcion}
            onChange={(evento) => {
              setDescripcion(evento.target.value);
            }}
          />
          {editando === 'nuevo' ? (
            <CampoSeleccion
              etiqueta={t('configuracion.roles.baseCampo')}
              ayuda={t('configuracion.roles.baseAyuda')}
              opciones={ROLES_BASE_PARA_NUEVOS.map((clave) => ({
                valor: clave,
                etiqueta: nombreDeBase(clave),
              }))}
              value={base}
              error={erroresDeCampo.claveRolBase}
              onChange={(evento) => {
                setBase(evento.target.value);
              }}
            />
          ) : null}
        </div>
      </Modal>

      <DialogoConfirmacion
        abierto={quitando !== undefined}
        alCerrar={() => {
          setQuitando(undefined);
        }}
        titulo={t('configuracion.roles.quitarTitulo', { nombre: quitando?.nombre ?? '' })}
        descripcion={
          quitando && quitando.usuarios > 0
            ? t('configuracion.roles.quitarEnUso', { personas: quitando.usuarios })
            : t('configuracion.roles.quitarDescripcion')
        }
        informativo={(quitando?.usuarios ?? 0) > 0}
        peligro
        textoConfirmar={t('configuracion.roles.quitar')}
        textoCancelar={t('comun.cancelar')}
        alConfirmar={() => {
          const objetivo = quitando;
          setQuitando(undefined);
          if (objetivo)
            void guardarConAviso({ metodo: 'DELETE', ruta: `/roles/${objetivo.clave}` });
        }}
      />
    </Tarjeta>
  );
}
