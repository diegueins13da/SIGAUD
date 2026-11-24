import type { RespuestaUsuario } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoAreaTexto,
  CampoSeleccion,
  CampoTexto,
  CasillaVerificacion,
  EstadoVacio,
  Esqueleto,
  Modal,
  PanelLateral,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
  type OpcionSeleccion,
  type TonoPildora,
} from '@sigaud/ui';
import {
  AlertCircle,
  KeyRound,
  LogOut,
  Mail,
  Pencil,
  Power,
  PowerOff,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { useProveedores } from '../autenticacion/proveedores';
import { t } from '../i18n/textos';
import {
  useActualizarUsuario,
  useCerrarSesiones,
  useCrearUsuario,
  useDeshabilitarUsuario,
  useEliminarUsuario,
  useEnviarEnlaceContrasena,
  useHabilitarUsuario,
  useRestablecerDobleFactor,
  useResponsabilidades,
  useRolesAdministracion,
  useUsuarios,
  type ReemplazoDeArea,
} from './api-administracion';
import { useAreasSugeridas, useCargosAdministracion } from './api-cargos';

type Usuario = RespuestaUsuario;
const formatoMomento = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const iniciales = (nombre: string): string =>
  nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join('');

function estadoDe(usuario: Usuario): { tono: TonoPildora; texto: string } {
  if (!usuario.activo) return { tono: 'neutro', texto: t('usuarios.estado.desactivado') };
  if (usuario.bloqueado) return { tono: 'vencido', texto: t('usuarios.estado.bloqueado') };
  if (usuario.sinContrasena) return { tono: 'por_vencer', texto: t('usuarios.estado.invitado') };
  return { tono: 'completado', texto: t('usuarios.estado.activo') };
}

type Dialogo =
  | { tipo: 'alta' }
  | { tipo: 'editar'; usuario: Usuario }
  | { tipo: 'deshabilitar'; usuario: Usuario }
  | { tipo: 'eliminar'; usuario: Usuario }
  | { tipo: 'confirmar'; usuario: Usuario; accion: 'doble_factor' | 'sesiones' | 'enlace' };

/**
 * Usuarios (RF-100, SoD-1): una cuenta por persona y un solo rol. Se elige a la persona en la lista y el panel de la
 * derecha ofrece cada acción con su explicación; las que cambian el acceso de otra persona piden confirmar identidad.
 */
export function PestanaPersonas() {
  const consulta = useUsuarios();
  const [buscar, setBuscar] = useState('');
  const [seleccionado, setSeleccionado] = useState<string | undefined>(undefined);
  const [dialogo, setDialogo] = useState<Dialogo | undefined>(undefined);
  const { dialogo: ventanaIdentidad, ejecutar } = useAccionSensible();

  const filas = (consulta.data ?? []).filter((usuario) => {
    const texto =
      `${usuario.nombreCompleto} ${usuario.nombreUsuario} ${usuario.rol.nombre}`.toLowerCase();
    return texto.includes(buscar.trim().toLowerCase());
  });
  const actual = consulta.data?.find((usuario) => usuario.id === seleccionado);

  const columnas: ColumnaTabla<Usuario>[] = [
    {
      clave: 'persona',
      titulo: t('usuarios.tabla.persona'),
      celda: (usuario) => (
        <button
          type="button"
          className="usuarios__persona"
          onClick={() => {
            setSeleccionado(usuario.id);
          }}
        >
          <span className="usuarios__avatar" aria-hidden="true">
            {iniciales(usuario.nombreCompleto)}
          </span>
          <span>
            <strong>{usuario.nombreCompleto}</strong>
            <span className="sg-cronograma__detalle">{usuario.nombreUsuario}</span>
          </span>
        </button>
      ),
    },
    {
      clave: 'rol',
      titulo: t('usuarios.tabla.rol'),
      celda: (usuario) => usuario.rol.nombre,
    },
    {
      clave: 'area',
      titulo: t('usuarios.tabla.area'),
      celda: (usuario) =>
        usuario.areas.length > 0 ? usuario.areas.join(', ') : t('usuarios.campos.sinArea'),
    },
    {
      clave: 'estado',
      titulo: t('usuarios.tabla.estado'),
      celda: (usuario) => {
        const estado = estadoDe(usuario);
        return <Pildora tono={estado.tono}>{estado.texto}</Pildora>;
      },
    },
    {
      clave: 'doble',
      titulo: t('usuarios.tabla.dobleFactor'),
      celda: (usuario) =>
        usuario.dobleFactorInscrito ? (
          <span className="usuarios__doble usuarios__doble--si">
            <ShieldCheck size={16} aria-hidden="true" /> {t('usuarios.doble.activo')}
          </span>
        ) : usuario.requiereDobleFactor ? (
          <span className="usuarios__doble">
            <ShieldAlert size={16} aria-hidden="true" /> {t('usuarios.doble.pendiente')}
          </span>
        ) : (
          <span className="usuarios__doble">
            <ShieldOff size={16} aria-hidden="true" /> {t('usuarios.doble.no')}
          </span>
        ),
    },
    {
      clave: 'ingreso',
      titulo: t('usuarios.tabla.ultimoIngreso'),
      celda: (usuario) =>
        usuario.ultimoIngresoEn
          ? formatoMomento.format(new Date(usuario.ultimoIngresoEn))
          : t('usuarios.nuncaIngreso'),
    },
    {
      // Editar se hace siempre en una ventana (igual que en Cargos); el panel de la derecha es solo para ver el detalle.
      clave: 'acciones',
      titulo: t('usuarios.tabla.acciones'),
      alineacion: 'derecha',
      celda: (usuario) => (
        <BotonIcono
          etiqueta={`${t('usuarios.acciones.editar')}: ${usuario.nombreCompleto}`}
          icono={<Pencil />}
          onClick={() => {
            setDialogo({ tipo: 'editar', usuario });
          }}
        />
      ),
    },
  ];

  return (
    <>
      <Tarjeta>
        <div className="personas__barra">
          <div className="personas__buscar">
            <CampoTexto
              etiqueta={t('usuarios.buscar')}
              type="search"
              value={buscar}
              onChange={(evento) => {
                setBuscar(evento.target.value);
              }}
            />
          </div>
          <Boton
            icono={<UserPlus size={16} />}
            onClick={() => {
              setDialogo({ tipo: 'alta' });
            }}
          >
            {t('usuarios.nuevo')}
          </Boton>
        </div>
      </Tarjeta>
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('usuarios.error')} />
      ) : null}
      {consulta.data ? (
        <Tabla
          descripcion={t('usuarios.titulo')}
          columnas={columnas}
          filas={filas}
          clave={(usuario) => usuario.id}
          vacio={
            <EstadoVacio
              icono={buscar ? <Search size={32} /> : <Users size={32} />}
              titulo={buscar ? t('usuarios.vacioBusqueda') : t('usuarios.vacio')}
            />
          }
        />
      ) : null}

      <PanelDePersona
        usuario={actual}
        alCerrar={() => {
          setSeleccionado(undefined);
        }}
        alElegir={setDialogo}
      />

      {dialogo?.tipo === 'alta' ? (
        <DialogoAlta
          alCerrar={() => {
            setDialogo(undefined);
          }}
        />
      ) : null}
      {dialogo?.tipo === 'editar' ? (
        <DialogoEdicion
          usuario={dialogo.usuario}
          alCerrar={() => {
            setDialogo(undefined);
          }}
        />
      ) : null}
      {dialogo?.tipo === 'deshabilitar' || dialogo?.tipo === 'eliminar' ? (
        <DialogoConMotivo
          tipo={dialogo.tipo}
          usuario={dialogo.usuario}
          ejecutar={ejecutar}
          alCerrar={() => {
            setDialogo(undefined);
          }}
        />
      ) : null}
      {dialogo?.tipo === 'confirmar' ? (
        <DialogoAccionDirecta
          accion={dialogo.accion}
          usuario={dialogo.usuario}
          ejecutar={ejecutar}
          alCerrar={() => {
            setDialogo(undefined);
          }}
        />
      ) : null}
      {ventanaIdentidad}
    </>
  );
}

// ───── Panel de la persona ─────

function PanelDePersona({
  usuario,
  alCerrar,
  alElegir,
}: {
  usuario: Usuario | undefined;
  alCerrar: () => void;
  alElegir: (dialogo: Dialogo) => void;
}) {
  const avisos = useAvisos();
  const habilitar = useHabilitarUsuario();

  async function reactivar(): Promise<void> {
    if (!usuario) return;
    try {
      await habilitar.mutateAsync(usuario.id);
      avisos.mostrar(t('usuarios.avisos.habilitado'));
    } catch (fallo) {
      avisos.mostrar(textoDeFallo(fallo), 'error');
    }
  }

  const accion = (
    icono: LucideIcon,
    titulo: string,
    descripcion: string,
    alPulsar: () => void,
    peligro = false,
  ): ReactNode => {
    const Icono = icono;
    return (
      <li key={titulo}>
        <Boton
          variante={peligro ? 'peligro' : 'secundario'}
          icono={<Icono size={16} />}
          onClick={alPulsar}
        >
          {titulo}
        </Boton>
        <p>{descripcion}</p>
      </li>
    );
  };

  return (
    <PanelLateral
      abierto={usuario !== undefined}
      alCerrar={alCerrar}
      titulo={usuario?.nombreCompleto ?? ''}
      codigo={usuario?.nombreUsuario ?? ''}
      {...(usuario
        ? { estado: <Pildora tono={estadoDe(usuario).tono}>{estadoDe(usuario).texto}</Pildora> }
        : {})}
    >
      {usuario ? (
        <>
          <dl className="usuarios__datos">
            <dt>{t('usuarios.tabla.rol')}</dt>
            <dd>{usuario.rol.nombre}</dd>
            <dt>{t('usuarios.tabla.area')}</dt>
            <dd>
              {usuario.areas.length > 0 ? usuario.areas.join(', ') : t('usuarios.campos.sinArea')}
            </dd>
            <dt>{t('usuarios.campos.correo')}</dt>
            <dd>{usuario.correo ?? '—'}</dd>
            <dt>{t('usuarios.campos.origen')}</dt>
            <dd>
              {t(
                `usuarios.origen.${
                  usuario.origenAutenticacion === 'ldap' || usuario.origenAutenticacion === 'entra'
                    ? usuario.origenAutenticacion
                    : 'local'
                }`,
              )}
            </dd>
            <dt>{t('usuarios.tabla.ultimoIngreso')}</dt>
            <dd>
              {usuario.ultimoIngresoEn
                ? formatoMomento.format(new Date(usuario.ultimoIngresoEn))
                : t('usuarios.nuncaIngreso')}
            </dd>
          </dl>
          <ul className="usuarios__acciones">
            {accion(
              Pencil,
              t('usuarios.acciones.editar'),
              t('usuarios.acciones.editarAyuda'),
              () => {
                alElegir({ tipo: 'editar', usuario });
              },
            )}
            {usuario.origenAutenticacion === 'local'
              ? accion(
                  usuario.sinContrasena ? Mail : KeyRound,
                  usuario.sinContrasena
                    ? t('usuarios.acciones.reenviarInvitacion')
                    : t('usuarios.acciones.enlaceContrasena'),
                  t('usuarios.acciones.enlaceAyuda'),
                  () => {
                    alElegir({ tipo: 'confirmar', usuario, accion: 'enlace' });
                  },
                )
              : null}
            {accion(
              LogOut,
              t('usuarios.acciones.cerrarSesiones'),
              t('usuarios.acciones.cerrarSesionesAyuda'),
              () => {
                alElegir({ tipo: 'confirmar', usuario, accion: 'sesiones' });
              },
            )}
            {usuario.dobleFactorInscrito
              ? accion(
                  ShieldOff,
                  t('usuarios.acciones.restablecerDoble'),
                  t('usuarios.acciones.restablecerDobleAyuda'),
                  () => {
                    alElegir({ tipo: 'confirmar', usuario, accion: 'doble_factor' });
                  },
                )
              : null}
            {usuario.activo
              ? accion(
                  PowerOff,
                  t('usuarios.acciones.deshabilitar'),
                  t('usuarios.acciones.deshabilitarAyuda'),
                  () => {
                    alElegir({ tipo: 'deshabilitar', usuario });
                  },
                  true,
                )
              : accion(
                  Power,
                  t('usuarios.acciones.habilitar'),
                  t('usuarios.acciones.habilitarAyuda'),
                  () => {
                    void reactivar();
                  },
                )}
            {accion(
              Trash2,
              t('usuarios.acciones.eliminar'),
              t('usuarios.acciones.eliminarAyuda'),
              () => {
                alElegir({ tipo: 'eliminar', usuario });
              },
              true,
            )}
          </ul>
        </>
      ) : null}
    </PanelLateral>
  );
}

// ───── Alta ─────

function useOpcionesDeRol() {
  const roles = useRolesAdministracion();
  return (roles.data ?? []).map((rol) => ({ valor: rol.clave, etiqueta: rol.nombre }));
}

/**
 * Las áreas del formulario de la persona, en dos grupos (ADR-072):
 * - «Áreas ya creadas»: todas las de la cooperativa. Las que ya tienen titular se ven atenuadas, con su nombre, para que
 *   se sepa que existen y por qué no se pueden elegir; para cambiar un titular se usa la pestaña Áreas.
 * - «Áreas nuevas del catálogo»: las habituales que todavía no son un cargo; se crean al guardar a la persona.
 * El valor lleva el origen: `c:` (cargo) o `s:` (sugerencia).
 */
function useOpcionesDeArea(textoNinguna: string): OpcionSeleccion[] {
  const cargos = useCargosAdministracion();
  const sugeridas = useAreasSugeridas();
  const existentes = t('usuarios.campos.areaGrupoExistentes');
  const nuevas = t('usuarios.campos.areaGrupoNuevas');
  return [
    { valor: '', etiqueta: textoNinguna },
    ...(cargos.data ?? []).map((cargo) => {
      const puesto =
        cargo.denominacion !== '' && cargo.denominacion !== cargo.area
          ? ` · ${cargo.denominacion}`
          : '';
      const ocupada = cargo.titular
        ? ` — ${t('usuarios.campos.areaOcupada', { nombre: cargo.titular.nombre })}`
        : '';
      return {
        valor: `c:${cargo.id}`,
        etiqueta: `${cargo.area}${puesto}${ocupada}`,
        grupo: existentes,
        deshabilitada: cargo.titular !== null,
      };
    }),
    ...(sugeridas.data ?? [])
      .filter((sugerida) => !sugerida.existe)
      .map((sugerida) => ({
        valor: `s:${sugerida.id}`,
        etiqueta: `${sugerida.nombre} · ${sugerida.denominacion}`,
        grupo: nuevas,
      })),
  ];
}

/** Lo que se envía a la API según el área elegida. */
function destinoDeArea(valor: string): { cargoId?: string; areaSugeridaId?: string } {
  if (valor.startsWith('c:')) return { cargoId: valor.slice(2) };
  if (valor.startsWith('s:')) return { areaSugeridaId: valor.slice(2) };
  return {};
}

function DialogoAlta({ alCerrar }: { alCerrar: () => void }) {
  const avisos = useAvisos();
  const crear = useCrearUsuario();
  const opciones = useOpcionesDeRol();
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [correo, setCorreo] = useState('');
  const [rol, setRol] = useState('');
  const [doble, setDoble] = useState(false);
  const [origen, setOrigen] = useState<'local' | 'ldap' | 'entra'>('local');
  const [area, setArea] = useState('');
  const proveedores = useProveedores();
  const opcionesDeArea = useOpcionesDeArea(t('usuarios.campos.areaNinguna'));
  const [error, setError] = useState<string | undefined>(undefined);
  // Solo el rol de Auditado representa un área. Mientras no se elija rol, el área se puede cargar y, al elegirla, el rol
  // pasa a Auditado; si se elige otro rol, el área se descarta (ADR-072).
  const roles = useRolesAdministracion();
  const rolElegido = roles.data?.find((r) => r.clave === rol);
  const rolAuditado = roles.data?.find((r) => (r.claveBase ?? r.clave) === 'auditado');
  const esAuditado =
    rolElegido !== undefined && (rolElegido.claveBase ?? rolElegido.clave) === 'auditado';
  const otroRol = rol !== '' && !esAuditado;

  async function enviar(): Promise<void> {
    setError(undefined);
    try {
      await crear.mutateAsync({
        origen,
        nombreUsuario,
        nombreCompleto,
        correo,
        rol,
        ...(doble ? { requiereDobleFactor: true } : {}),
        ...(esAuditado ? destinoDeArea(area) : {}),
      });
      avisos.mostrar(t('usuarios.avisos.creado', { correo }));
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('usuarios.alta.titulo')}
      descripcion={t('usuarios.alta.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            icono={<UserPlus size={16} />}
            cargando={crear.isPending}
            onClick={() => {
              void enviar();
            }}
          >
            {t('usuarios.alta.crear')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('usuarios.campos.nombreCompleto')}
          value={nombreCompleto}
          onChange={(e) => {
            setNombreCompleto(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.nombreUsuario')}
          ayuda={t('usuarios.campos.nombreUsuarioAyuda')}
          value={nombreUsuario}
          onChange={(e) => {
            setNombreUsuario(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.correo')}
          type="email"
          value={correo}
          onChange={(e) => {
            setCorreo(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('usuarios.campos.rol')}
          ayuda={t('usuarios.campos.rolAyuda')}
          opciones={[{ valor: '', etiqueta: t('usuarios.campos.elegirRol') }, ...opciones]}
          value={rol}
          onChange={(e) => {
            setRol(e.target.value);
            const nuevo = roles.data?.find((r) => r.clave === e.target.value);
            if (nuevo && (nuevo.claveBase ?? nuevo.clave) !== 'auditado') setArea('');
          }}
        />
        {/* El área se ve siempre, para que se sepa que se pide aquí. */}
        <CampoSeleccion
          etiqueta={t('usuarios.campos.area')}
          ayuda={t(otroRol ? 'usuarios.campos.areaSoloAuditado' : 'usuarios.campos.areaAyuda')}
          disabled={otroRol}
          opciones={opcionesDeArea}
          value={otroRol ? '' : area}
          onChange={(e) => {
            setArea(e.target.value);
            if (e.target.value !== '' && rol === '' && rolAuditado) setRol(rolAuditado.clave);
          }}
        />
        {proveedores && (proveedores.ldap || proveedores.entra) ? (
          <CampoSeleccion
            etiqueta={t('usuarios.campos.origen')}
            ayuda={t('usuarios.campos.origenAyuda')}
            opciones={[
              ...(proveedores.local
                ? [{ valor: 'local', etiqueta: t('usuarios.campos.origenLocal') }]
                : []),
              ...(proveedores.ldap
                ? [{ valor: 'ldap', etiqueta: t('usuarios.campos.origenLdap') }]
                : []),
              ...(proveedores.entra
                ? [{ valor: 'entra', etiqueta: t('usuarios.campos.origenEntra') }]
                : []),
            ]}
            value={origen}
            onChange={(e) => {
              setOrigen(
                e.target.value === 'ldap' ? 'ldap' : e.target.value === 'entra' ? 'entra' : 'local',
              );
            }}
          />
        ) : null}
        <CasillaVerificacion
          etiqueta={t('usuarios.campos.exigirDoble')}
          ayuda={t('usuarios.campos.exigirDobleAyuda')}
          checked={doble}
          onChange={(e) => {
            setDoble(e.target.checked);
          }}
        />
      </div>
    </Modal>
  );
}

// ───── Edición ─────

function DialogoEdicion({ usuario, alCerrar }: { usuario: Usuario; alCerrar: () => void }) {
  const avisos = useAvisos();
  const actualizar = useActualizarUsuario();
  const opciones = useOpcionesDeRol();
  const [nombreCompleto, setNombreCompleto] = useState(usuario.nombreCompleto);
  const [correo, setCorreo] = useState(usuario.correo ?? '');
  const [rol, setRol] = useState(usuario.rol.clave);
  const [doble, setDoble] = useState(usuario.requiereDobleFactor);
  const [area, setArea] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  // Se puede sumar un área a una cuenta de Auditado; quitar o reemplazar un titular va por Áreas o la baja.
  const roles = useRolesAdministracion();
  const opcionesDeArea = useOpcionesDeArea(t('usuarios.edicion.areaNinguna'));
  const rolElegido = roles.data?.find((r) => r.clave === rol);
  const esAuditado =
    (rolElegido ? (rolElegido.claveBase ?? rolElegido.clave) : usuario.rol.claveBase) ===
    'auditado';

  async function enviar(): Promise<void> {
    setError(undefined);
    try {
      await actualizar.mutateAsync({
        id: usuario.id,
        version: usuario.version,
        ...(nombreCompleto !== usuario.nombreCompleto ? { nombreCompleto } : {}),
        ...(correo !== (usuario.correo ?? '') ? { correo } : {}),
        ...(rol !== usuario.rol.clave ? { rol } : {}),
        ...(doble !== usuario.requiereDobleFactor ? { requiereDobleFactor: doble } : {}),
        ...(esAuditado ? destinoDeArea(area) : {}),
      });
      avisos.mostrar(t('usuarios.avisos.actualizado'));
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('usuarios.edicion.titulo', { nombre: usuario.nombreCompleto })}
      {...(rol !== usuario.rol.clave ? { descripcion: t('usuarios.edicion.avisoRol') } : {})}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={actualizar.isPending}
            onClick={() => {
              void enviar();
            }}
          >
            {t('usuarios.edicion.guardar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('usuarios.campos.nombreCompleto')}
          value={nombreCompleto}
          onChange={(e) => {
            setNombreCompleto(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.correo')}
          type="email"
          value={correo}
          onChange={(e) => {
            setCorreo(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('usuarios.campos.rol')}
          ayuda={t('usuarios.campos.rolAyuda')}
          opciones={opciones}
          value={rol}
          onChange={(e) => {
            setRol(e.target.value);
            setArea('');
          }}
        />
        {esAuditado && usuario.areas.length > 0 ? (
          <p className="configuracion__ayuda">
            {t('usuarios.edicion.areaActual', { areas: usuario.areas.join(', ') })}
          </p>
        ) : null}
        <CampoSeleccion
          etiqueta={t('usuarios.edicion.areaSumar')}
          ayuda={t(
            esAuditado ? 'usuarios.edicion.areaSumarAyuda' : 'usuarios.campos.areaSoloAuditado',
          )}
          disabled={!esAuditado}
          opciones={opcionesDeArea}
          value={esAuditado ? area : ''}
          onChange={(e) => {
            setArea(e.target.value);
          }}
        />
        <CasillaVerificacion
          etiqueta={t('usuarios.campos.exigirDoble')}
          checked={doble}
          onChange={(e) => {
            setDoble(e.target.checked);
          }}
        />
      </div>
    </Modal>
  );
}

// ───── Desactivar y eliminar (piden motivo) ─────

function DialogoConMotivo({
  tipo,
  usuario,
  ejecutar,
  alCerrar,
}: {
  tipo: 'deshabilitar' | 'eliminar';
  usuario: Usuario;
  ejecutar: <T>(accion: () => Promise<T>) => Promise<T | undefined>;
  alCerrar: () => void;
}) {
  const avisos = useAvisos();
  const deshabilitar = useDeshabilitarUsuario();
  const eliminar = useEliminarUsuario();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const pendiente = deshabilitar.isPending || eliminar.isPending;

  // Si la persona es titular de áreas, hay que decir quién las reemplaza antes de darla de baja (ADR-070).
  const responsabilidades = useResponsabilidades(usuario.id);
  const todos = useUsuarios();
  const [reemplazos, setReemplazos] = useState<Record<string, string>>({});
  const areas = responsabilidades.data?.areas ?? [];
  const candidatos = (todos.data ?? []).filter(
    (otro) =>
      otro.id !== usuario.id &&
      otro.activo &&
      otro.correo !== null &&
      (otro.rol.claveBase ?? otro.rol.clave) === 'auditado',
  );

  async function enviar(): Promise<void> {
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    if (responsabilidades.isPending) return;
    if (areas.some((area) => area.obligatorio && !reemplazos[area.cargoId])) {
      setError(t('usuarios.baja.faltaReemplazo'));
      return;
    }
    setError(undefined);
    const elegidos: ReemplazoDeArea[] = areas.flatMap((area) => {
      const reemplazo = reemplazos[area.cargoId];
      return reemplazo ? [{ cargoId: area.cargoId, usuarioId: reemplazo }] : [];
    });
    try {
      if (tipo === 'deshabilitar') {
        await deshabilitar.mutateAsync({
          id: usuario.id,
          motivo: motivo.trim(),
          reemplazos: elegidos,
        });
      } else {
        const hecho = await ejecutar(() =>
          eliminar
            .mutateAsync({ id: usuario.id, motivo: motivo.trim(), reemplazos: elegidos })
            .then(() => true),
        );
        if (!hecho) return;
      }
      avisos.mostrar(
        tipo === 'deshabilitar'
          ? t('usuarios.avisos.deshabilitado')
          : t('usuarios.avisos.eliminado'),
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
      titulo={t(`usuarios.${tipo}.titulo`, { nombre: usuario.nombreCompleto })}
      descripcion={t(`usuarios.${tipo}.descripcion`)}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            variante="peligro-solido"
            icono={tipo === 'deshabilitar' ? <PowerOff size={16} /> : <Trash2 size={16} />}
            cargando={pendiente}
            onClick={() => {
              void enviar();
            }}
          >
            {t(`usuarios.${tipo}.confirmar`)}
          </Boton>
        </>
      }
    >
      {responsabilidades.isPending ? (
        <p className="configuracion__ayuda">{t('usuarios.baja.cargando')}</p>
      ) : null}
      {areas.length > 0 ? (
        <section className="personas__baja" aria-label={t('usuarios.baja.areasTitulo')}>
          <h3 className="cargos__subtitulo">{t('usuarios.baja.areasTitulo')}</h3>
          <p className="configuracion__ayuda">{t('usuarios.baja.areasIntro')}</p>
          {areas.some((area) => area.obligatorio) && candidatos.length === 0 ? (
            <p className="sg-campo__error" role="alert">
              {t('usuarios.baja.sinCandidatos')}
            </p>
          ) : null}
          <div className="configuracion__campos">
            {areas.map((area) => (
              <CampoSeleccion
                key={area.cargoId}
                etiqueta={t('usuarios.baja.reemplazoEn', {
                  area: area.area,
                  hallazgos:
                    area.hallazgosAbiertos === 0
                      ? t('usuarios.baja.sinHallazgos')
                      : area.hallazgosAbiertos === 1
                        ? t('usuarios.baja.unHallazgo')
                        : t('usuarios.baja.variosHallazgos', { n: area.hallazgosAbiertos }),
                })}
                ayuda={t(
                  area.obligatorio
                    ? 'usuarios.baja.reemplazoObligatorio'
                    : 'usuarios.baja.reemplazoOpcional',
                )}
                opciones={[
                  {
                    valor: '',
                    etiqueta: t(
                      area.obligatorio
                        ? 'usuarios.baja.elegirReemplazo'
                        : 'usuarios.baja.dejarSinTitular',
                    ),
                  },
                  ...candidatos.map((otro) => ({
                    valor: otro.id,
                    etiqueta: `${otro.nombreCompleto} (${otro.nombreUsuario})`,
                  })),
                ]}
                value={reemplazos[area.cargoId] ?? ''}
                onChange={(e) => {
                  setReemplazos({ ...reemplazos, [area.cargoId]: e.target.value });
                }}
              />
            ))}
          </div>
        </section>
      ) : null}
      {responsabilidades.data && responsabilidades.data.suplencias > 0 ? (
        <p className="configuracion__ayuda">
          {t('usuarios.baja.suplencias', { n: responsabilidades.data.suplencias })}
        </p>
      ) : null}
      <CampoAreaTexto
        etiqueta={t('usuarios.motivo')}
        value={motivo}
        onChange={(e) => {
          setMotivo(e.target.value);
        }}
      />
    </Modal>
  );
}

// ───── Cerrar sesiones, restablecer doble factor y enviar enlace ─────

function DialogoAccionDirecta({
  accion,
  usuario,
  ejecutar,
  alCerrar,
}: {
  accion: 'doble_factor' | 'sesiones' | 'enlace';
  usuario: Usuario;
  ejecutar: <T>(accion: () => Promise<T>) => Promise<T | undefined>;
  alCerrar: () => void;
}) {
  const avisos = useAvisos();
  const doble = useRestablecerDobleFactor();
  const sesiones = useCerrarSesiones();
  const enlace = useEnviarEnlaceContrasena();
  const [error, setError] = useState<string | undefined>(undefined);
  const pendiente = doble.isPending || sesiones.isPending || enlace.isPending;

  async function confirmar(): Promise<void> {
    setError(undefined);
    try {
      if (accion === 'doble_factor') {
        const hecho = await ejecutar(() => doble.mutateAsync(usuario.id).then(() => true));
        if (!hecho) return;
      } else if (accion === 'sesiones') {
        await sesiones.mutateAsync(usuario.id);
      } else {
        await enlace.mutateAsync(usuario.id);
      }
      avisos.mostrar(t(`usuarios.avisos.${accion}`));
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t(`usuarios.confirmar.${accion}.titulo`, { nombre: usuario.nombreCompleto })}
      descripcion={t(`usuarios.confirmar.${accion}.descripcion`)}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={pendiente}
            onClick={() => {
              void confirmar();
            }}
          >
            {t(`usuarios.confirmar.${accion}.confirmar`)}
          </Boton>
        </>
      }
    />
  );
}
