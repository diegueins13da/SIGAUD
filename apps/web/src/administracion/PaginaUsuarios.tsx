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
  Building2,
  KeyRound,
  LogOut,
  Mail,
  Pencil,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { camposDeFallo, textoDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { useProveedores } from '../autenticacion/proveedores';
import { useSesionActiva } from '../autenticacion/sesion';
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
  useSincronizarDirectorio,
  useUsuarios,
} from './api-administracion';
import { useAreasSugeridas, useCargosAdministracion } from './api-cargos';
import { DialogoResponsable } from './PaginaCargos';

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
  | { tipo: 'confirmar'; usuario: Usuario; accion: 'doble_factor' | 'sesiones' | 'enlace' }
  | { tipo: 'responsable'; usuario: Usuario };

/**
 * Usuarios (RF-100, SoD-1): una cuenta por persona y un solo rol. Se elige a la persona en la lista y el panel de la
 * derecha ofrece cada acción con su explicación; las que cambian el acceso de otra persona piden confirmar identidad.
 */
export function PestanaPersonas({ alAbrirAreas }: { alAbrirAreas: () => void }) {
  // La Jefatura solo asigna responsables y suplentes; las cuentas son del Administrador (ADR-096).
  const administra = useSesionActiva().permisos.includes('sistema.administrar');
  const consulta = useUsuarios();
  const [buscar, setBuscar] = useState('');
  const [filtroRol, setFiltroRol] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [seleccionado, setSeleccionado] = useState<string | undefined>(undefined);
  const [dialogo, setDialogo] = useState<Dialogo | undefined>(undefined);
  const { dialogo: ventanaIdentidad, ejecutar } = useAccionSensible();
  const proveedores = useProveedores();
  const roles = useRolesAdministracion();
  const sincronizar = useSincronizarDirectorio();
  const habilitar = useHabilitarUsuario();
  const avisos = useAvisos();

  async function reactivarFila(usuario: Usuario): Promise<void> {
    try {
      await habilitar.mutateAsync(usuario.id);
      avisos.mostrar(t('usuarios.avisos.habilitado'));
    } catch (error) {
      avisos.mostrar(textoDeFallo(error));
    }
  }

  const filas = (consulta.data ?? []).filter((usuario) => {
    const texto =
      `${usuario.nombreCompleto} ${usuario.nombreUsuario} ${usuario.rol.nombre}`.toLowerCase();
    if (!texto.includes(buscar.trim().toLowerCase())) return false;
    if (filtroRol !== '' && usuario.rol.clave !== filtroRol) return false;
    if (filtroEstado === 'activo' && !usuario.activo) return false;
    if (filtroEstado === 'inactivo' && usuario.activo) return false;
    return true;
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
            if (administra) setSeleccionado(usuario.id);
          }}
        >
          <span className="usuarios__avatar" aria-hidden="true">
            {iniciales(usuario.nombreCompleto)}
          </span>
          <span>
            <strong>
              {usuario.nombreCompleto}
              {usuario.origenAutenticacion === 'ldap' ? (
                <>
                  {' '}
                  <Pildora tono="azul">AD</Pildora>
                </>
              ) : null}
            </strong>
            <span className="sg-cronograma__detalle">
              {usuario.correo ?? usuario.nombreUsuario}
            </span>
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
      celda: (usuario) => {
        // En una cuenta del directorio, el departamento y el cargo vienen del AD; si no, las áreas de SIGAUD.
        const directorio =
          usuario.origenAutenticacion === 'ldap' ? usuario.atributosDirectorio : null;
        if (directorio) {
          return (
            <span>
              <span>{directorio.departamento ?? t('usuarios.campos.sinArea')}</span>
              <br />
              <span className="sg-cronograma__detalle">{directorio.cargo ?? ''}</span>
            </span>
          );
        }
        // Una cuenta local muestra su área de pertenencia y, debajo, el cargo guardado (ADR-098) y el área que responde.
        const pertenencia = usuario.areaPertenencia?.area ?? t('usuarios.campos.sinArea');
        const detalle = [
          usuario.atributosDirectorio?.cargo,
          usuario.areas.length > 0
            ? t('usuarios.tabla.respondePor', { areas: usuario.areas.join(', ') })
            : undefined,
        ]
          .filter((parte): parte is string => parte !== undefined && parte !== '')
          .join(' · ');
        return (
          <span>
            <span>{pertenencia}</span>
            <br />
            <span className="sg-cronograma__detalle">{detalle}</span>
          </span>
        );
      },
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
      // Las acciones de cada persona van en la fila; el panel de la derecha sigue mostrando el detalle completo.
      clave: 'acciones',
      fijada: true,
      titulo: t('usuarios.tabla.acciones'),
      alineacion: 'derecha',
      celda: (usuario) => (
        <div className="personas__acciones">
          <BotonIcono
            etiqueta={t('personas.acciones.asignarArea')}
            variante={usuario.areas.length > 0 ? 'primario' : 'defecto'}
            icono={<UserCheck size={16} />}
            onClick={() => {
              setDialogo({ tipo: 'responsable', usuario });
            }}
          />
          {administra ? (
            <>
              <BotonIcono
                etiqueta={
                  usuario.editable
                    ? `${t('usuarios.acciones.editar')}: ${usuario.nombreCompleto}`
                    : t('usuarios.acciones.editarDirectorio')
                }
                icono={<Pencil size={16} />}
                disabled={!usuario.editable}
                onClick={() => {
                  setDialogo({ tipo: 'editar', usuario });
                }}
              />
              {usuario.activo ? (
                <BotonIcono
                  etiqueta={t('usuarios.acciones.deshabilitar')}
                  variante="advertencia"
                  icono={<PowerOff size={16} />}
                  disabled={usuario.areas.length > 0}
                  onClick={() => {
                    setDialogo({ tipo: 'deshabilitar', usuario });
                  }}
                />
              ) : (
                <BotonIcono
                  etiqueta={t('usuarios.acciones.habilitar')}
                  variante="exito"
                  icono={<Power size={16} />}
                  onClick={() => {
                    void reactivarFila(usuario);
                  }}
                />
              )}
              <BotonIcono
                etiqueta={t('usuarios.acciones.restablecerDoble')}
                variante="primario"
                icono={<ShieldCheck size={16} />}
                disabled={!usuario.dobleFactorInscrito}
                onClick={() => {
                  setDialogo({ tipo: 'confirmar', usuario, accion: 'doble_factor' });
                }}
              />
              <BotonIcono
                etiqueta={
                  usuario.editable
                    ? t('usuarios.acciones.eliminar')
                    : t('usuarios.acciones.editarDirectorio')
                }
                icono={<Trash2 size={16} />}
                variante="peligro"
                disabled={!usuario.editable}
                onClick={() => {
                  setDialogo({ tipo: 'eliminar', usuario });
                }}
              />
            </>
          ) : null}
        </div>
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
          <div className="personas__filtro">
            <CampoSeleccion
              etiqueta={t('usuarios.filtros.rol')}
              opciones={[
                { valor: '', etiqueta: t('usuarios.filtros.todosRoles') },
                ...(roles.data ?? []).map((r) => ({ valor: r.clave, etiqueta: r.nombre })),
              ]}
              value={filtroRol}
              onChange={(e) => {
                setFiltroRol(e.target.value);
              }}
            />
          </div>
          <div className="personas__filtro">
            <CampoSeleccion
              etiqueta={t('usuarios.filtros.estado')}
              opciones={[
                { valor: '', etiqueta: t('usuarios.filtros.todosEstados') },
                { valor: 'activo', etiqueta: t('usuarios.estado.activo') },
                { valor: 'inactivo', etiqueta: t('usuarios.estado.desactivado') },
              ]}
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
              }}
            />
          </div>
          <div className="personas__pie">
            <span className="sg-cronograma__detalle">
              {t('usuarios.contador', { cantidad: consulta.data?.length ?? 0 })}
            </span>
            <div className="personas__botones">
              {administra && proveedores?.ldap ? (
                <Boton
                  variante="secundario"
                  icono={<RefreshCw size={16} />}
                  cargando={sincronizar.isPending}
                  onClick={() => {
                    sincronizar
                      .mutateAsync()
                      .then((resultado) => {
                        avisos.mostrar(
                          t('usuarios.avisos.sincronizado', {
                            creadas: resultado.creadas,
                            actualizadas: resultado.actualizadas,
                            desactivadas: resultado.desactivadas,
                          }),
                        );
                        if (resultado.conflictos.length > 0) {
                          avisos.mostrar(
                            t('usuarios.avisos.conflictos', {
                              cantidad: resultado.conflictos.length,
                            }),
                          );
                        }
                      })
                      .catch((error: unknown) => {
                        avisos.mostrar(textoDeFallo(error));
                      });
                  }}
                >
                  {t('usuarios.acciones.sincronizar')}
                </Boton>
              ) : null}
              <Boton variante="secundario" icono={<Building2 size={16} />} onClick={alAbrirAreas}>
                {t('personas.botonAreas')}
              </Boton>
              {administra ? (
                <Boton
                  icono={<UserPlus size={16} />}
                  onClick={() => {
                    setDialogo({ tipo: 'alta' });
                  }}
                >
                  {t('usuarios.nuevo')}
                </Boton>
              ) : null}
            </div>
          </div>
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
      {dialogo?.tipo === 'responsable' ? (
        <DialogoResponsable
          persona={{ id: dialogo.usuario.id, nombre: dialogo.usuario.nombreCompleto }}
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
            <dt>{t('usuarios.campos.areaPertenencia')}</dt>
            <dd>{usuario.areaPertenencia?.area ?? t('usuarios.campos.sinArea')}</dd>
            <dt>{t('usuarios.tabla.respondePorTitulo')}</dt>
            <dd>
              {usuario.areas.length > 0 ? usuario.areas.join(', ') : t('usuarios.campos.sinArea')}
            </dd>
            <dt>{t('usuarios.campos.correo')}</dt>
            <dd>{usuario.correo ?? '—'}</dd>
            <dt>{t('usuarios.campos.origen')}</dt>
            <dd>
              {t(`usuarios.origen.${usuario.origenAutenticacion === 'ldap' ? 'ldap' : 'local'}`)}
            </dd>
            {usuario.atributosDirectorio
              ? Object.entries(usuario.atributosDirectorio).map(([nombre, valor]) => (
                  <Fragment key={nombre}>
                    <dt>{t(`usuarios.atributos.${nombre}`)}</dt>
                    <dd>{valor ?? '—'}</dd>
                  </Fragment>
                ))
              : null}
            {usuario.sincronizadoEn ? (
              <>
                <dt>{t('usuarios.atributos.sincronizadoEn')}</dt>
                <dd>{formatoMomento.format(new Date(usuario.sincronizadoEn))}</dd>
              </>
            ) : null}
            <dt>{t('usuarios.tabla.ultimoIngreso')}</dt>
            <dd>
              {usuario.ultimoIngresoEn
                ? formatoMomento.format(new Date(usuario.ultimoIngresoEn))
                : t('usuarios.nuncaIngreso')}
            </dd>
          </dl>
          <ul className="usuarios__acciones">
            {usuario.editable
              ? accion(
                  Pencil,
                  t('usuarios.acciones.editar'),
                  t('usuarios.acciones.editarAyuda'),
                  () => {
                    alElegir({ tipo: 'editar', usuario });
                  },
                )
              : null}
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
            {usuario.editable
              ? accion(
                  Trash2,
                  t('usuarios.acciones.eliminar'),
                  t('usuarios.acciones.eliminarAyuda'),
                  () => {
                    alElegir({ tipo: 'eliminar', usuario });
                  },
                  true,
                )
              : null}
          </ul>
        </>
      ) : null}
    </PanelLateral>
  );
}

// ───── Alta ─────

/** Los roles que se eligen. El Auditado no se elige: lo da el área que la persona responde (ADR-099). */
function useOpcionesDeRol() {
  const roles = useRolesAdministracion();
  return (roles.data ?? [])
    .filter((rol) => (rol.claveBase ?? rol.clave) !== 'auditado')
    .map((rol) => ({ valor: rol.clave, etiqueta: rol.nombre }));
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

/** Las áreas a las que pertenece una persona: las que existen en la cooperativa (ADR-099). */
function useOpcionesDeAreaDePertenencia(textoElegir: string): OpcionSeleccion[] {
  const cargos = useCargosAdministracion();
  return [
    { valor: '', etiqueta: textoElegir },
    ...(cargos.data ?? []).map((cargo) => ({ valor: cargo.id, etiqueta: cargo.area })),
  ];
}

/** Lo que se envía a la API según el área elegida. */
function destinoDeArea(valor: string): { cargoId?: string; areaSugeridaId?: string } {
  if (valor.startsWith('c:')) return { cargoId: valor.slice(2) };
  if (valor.startsWith('s:')) return { areaSugeridaId: valor.slice(2) };
  return {};
}

/** Campos que una cuenta local debe tener: los mismos datos que trae el directorio (ADR-098). */
const CAMPOS_DE_CUENTA_LOCAL = ['cargo', 'telefono', 'oficina'] as const;

/** Claves de los campos vacíos, para no guardar hasta completarlos. */
function camposVacios(valores: Record<string, string>): string[] {
  return Object.entries(valores)
    .filter(([, valor]) => valor.trim() === '')
    .map(([clave]) => clave);
}

/** Nombre visible de un campo en los mensajes de validación. */
function etiquetaDeCampo(clave: string): string {
  const etiquetas: Record<string, string> = {
    nombreCompleto: t('usuarios.campos.nombreCompleto'),
    nombreUsuario: t('usuarios.campos.nombreUsuario'),
    correo: t('usuarios.campos.correo'),
    rol: t('usuarios.campos.rol'),
    areaPertenencia: t('usuarios.campos.areaPertenencia'),
    cargo: t('usuarios.campos.cargo'),
    telefono: t('usuarios.campos.telefono'),
    oficina: t('usuarios.campos.oficina'),
  };
  return etiquetas[clave] ?? clave;
}

export function DialogoAlta({ alCerrar }: { alCerrar: () => void }) {
  const avisos = useAvisos();
  const crear = useCrearUsuario();
  const opciones = useOpcionesDeRol();
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [correo, setCorreo] = useState('');
  // Toda persona nueva es Usuario: el Auditado lo da el área que responde (ADR-099).
  const [rol, setRol] = useState('usuario');
  const [areaPertenencia, setAreaPertenencia] = useState('');
  const [doble, setDoble] = useState(false);
  const [area, setArea] = useState('');
  const [cargo, setCargo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [oficina, setOficina] = useState('');
  const opcionesDeArea = useOpcionesDeArea(t('usuarios.campos.areaNinguna'));
  const opcionesDePertenencia = useOpcionesDeAreaDePertenencia(t('usuarios.campos.areaElegir'));
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function enviar(): Promise<void> {
    setError(undefined);
    setErroresDeCampo({});
    // Todo es obligatorio en una cuenta local: sin completar, no se guarda y se dice qué falta.
    const vacios = camposVacios({
      nombreCompleto,
      nombreUsuario,
      correo,
      rol,
      areaPertenencia,
      cargo,
      telefono,
      oficina,
    });
    if (vacios.length > 0) {
      setErroresDeCampo(
        Object.fromEntries(vacios.map((clave) => [clave, t('usuarios.campos.obligatorio')])),
      );
      setError(t('usuarios.alta.faltan', { campos: vacios.map(etiquetaDeCampo).join(', ') }));
      return;
    }
    try {
      await crear.mutateAsync({
        nombreUsuario: nombreUsuario.trim(),
        nombreCompleto: nombreCompleto.trim(),
        correo: correo.trim(),
        rol,
        cargo: cargo.trim(),
        telefono: telefono.trim(),
        oficina: oficina.trim(),
        ...(doble ? { requiereDobleFactor: true } : {}),
        areaPertenenciaId: areaPertenencia,
        ...destinoDeArea(area),
      });
      avisos.mostrar(t('usuarios.avisos.creado', { correo }));
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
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
      <p className="configuracion__ayuda">{t('usuarios.alta.obligatorios')}</p>
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('usuarios.campos.nombreCompleto')}
          value={nombreCompleto}
          error={erroresDeCampo.nombreCompleto}
          onChange={(e) => {
            setNombreCompleto(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.nombreUsuario')}
          ayuda={t('usuarios.campos.nombreUsuarioAyuda')}
          value={nombreUsuario}
          error={erroresDeCampo.nombreUsuario}
          onChange={(e) => {
            setNombreUsuario(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.correo')}
          type="email"
          value={correo}
          error={erroresDeCampo.correo}
          onChange={(e) => {
            setCorreo(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('usuarios.campos.rol')}
          ayuda={t('usuarios.campos.rolAyuda')}
          opciones={[{ valor: '', etiqueta: t('usuarios.campos.elegirRol') }, ...opciones]}
          value={rol}
          error={erroresDeCampo.rol}
          onChange={(e) => {
            setRol(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('usuarios.campos.areaPertenencia')}
          ayuda={t('usuarios.campos.areaPertenenciaAyuda')}
          opciones={opcionesDePertenencia}
          value={areaPertenencia}
          error={erroresDeCampo.areaPertenencia}
          onChange={(e) => {
            setAreaPertenencia(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('usuarios.campos.areaResponsable')}
          ayuda={t('usuarios.campos.areaResponsableAyuda')}
          opciones={opcionesDeArea}
          value={area}
          error={erroresDeCampo.cargoId ?? erroresDeCampo.areaSugeridaId}
          onChange={(e) => {
            setArea(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.cargo')}
          ayuda={t('usuarios.campos.cargoAyuda')}
          value={cargo}
          error={erroresDeCampo.cargo}
          onChange={(e) => {
            setCargo(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.telefono')}
          value={telefono}
          error={erroresDeCampo.telefono}
          onChange={(e) => {
            setTelefono(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('usuarios.campos.oficina')}
          value={oficina}
          error={erroresDeCampo.oficina}
          onChange={(e) => {
            setOficina(e.target.value);
          }}
        />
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

/** Los datos de cuenta local que cambiaron frente a los guardados. */
function cambiosDeDatos(
  actuales: Partial<Record<(typeof CAMPOS_DE_CUENTA_LOCAL)[number], string | null>>,
  nuevos: Record<(typeof CAMPOS_DE_CUENTA_LOCAL)[number], string>,
): Partial<Record<(typeof CAMPOS_DE_CUENTA_LOCAL)[number], string>> {
  const cambios: Partial<Record<(typeof CAMPOS_DE_CUENTA_LOCAL)[number], string>> = {};
  for (const campo of CAMPOS_DE_CUENTA_LOCAL) {
    if (nuevos[campo] !== (actuales[campo] ?? '')) cambios[campo] = nuevos[campo];
  }
  return cambios;
}

function DialogoEdicion({ usuario, alCerrar }: { usuario: Usuario; alCerrar: () => void }) {
  const avisos = useAvisos();
  const actualizar = useActualizarUsuario();
  const opciones = useOpcionesDeRol();
  const [nombreCompleto, setNombreCompleto] = useState(usuario.nombreCompleto);
  const [correo, setCorreo] = useState(usuario.correo ?? '');
  const [rol, setRol] = useState(usuario.rol.clave);
  const [doble, setDoble] = useState(usuario.requiereDobleFactor);
  const [auditorAdicional, setAuditorAdicional] = useState(usuario.auditorAdicional);
  const [areaPertenencia, setAreaPertenencia] = useState(usuario.areaPertenencia?.id ?? '');
  const datosActuales = usuario.atributosDirectorio ?? {};
  const [cargo, setCargo] = useState(datosActuales.cargo ?? '');
  const [telefono, setTelefono] = useState(datosActuales.telefono ?? '');
  const [oficina, setOficina] = useState(datosActuales.oficina ?? '');
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | undefined>(undefined);
  // El rol Auditado lo da el área que la persona responde: mientras responda por una, no se cambia aquí (ADR-099).
  const roles = useRolesAdministracion();
  const opcionesDePertenencia = useOpcionesDeAreaDePertenencia(t('usuarios.campos.areaElegir'));
  const rolElegido = roles.data?.find((r) => r.clave === rol);
  const rolDerivado = usuario.rol.clave === 'auditado';
  const opcionesDeRol = rolDerivado
    ? [...opciones, { valor: 'auditado', etiqueta: usuario.rol.nombre }]
    : opciones;
  // Solo la Jefatura de Auditoría puede ser también auditora (ADR-085).
  const esJefatura =
    (rolElegido ? (rolElegido.claveBase ?? rolElegido.clave) : usuario.rol.claveBase) ===
    'jefatura_auditoria';

  async function enviar(): Promise<void> {
    setError(undefined);
    setErroresDeCampo({});
    if (areaPertenencia === '') {
      setErroresDeCampo({ areaPertenencia: t('usuarios.campos.obligatorio') });
      setError(t('usuarios.alta.faltan', { campos: etiquetaDeCampo('areaPertenencia') }));
      return;
    }
    const datos = { cargo: cargo.trim(), telefono: telefono.trim(), oficina: oficina.trim() };
    if (usuario.editable) {
      const vacios = camposVacios(datos);
      if (vacios.length > 0) {
        setErroresDeCampo(
          Object.fromEntries(vacios.map((clave) => [clave, t('usuarios.campos.obligatorio')])),
        );
        setError(t('usuarios.alta.faltan', { campos: vacios.map(etiquetaDeCampo).join(', ') }));
        return;
      }
    }
    try {
      await actualizar.mutateAsync({
        id: usuario.id,
        version: usuario.version,
        ...(nombreCompleto !== usuario.nombreCompleto ? { nombreCompleto } : {}),
        ...(usuario.editable ? cambiosDeDatos(datosActuales, datos) : {}),
        ...(correo !== (usuario.correo ?? '') ? { correo } : {}),
        ...(rol !== usuario.rol.clave ? { rol } : {}),
        ...(doble !== usuario.requiereDobleFactor ? { requiereDobleFactor: doble } : {}),
        ...(auditorAdicional !== usuario.auditorAdicional ? { auditorAdicional } : {}),
        ...(areaPertenencia !== (usuario.areaPertenencia?.id ?? '')
          ? { areaPertenenciaId: areaPertenencia }
          : {}),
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
          ayuda={t(rolDerivado ? 'usuarios.edicion.rolDeArea' : 'usuarios.campos.rolAyuda')}
          disabled={rolDerivado}
          opciones={opcionesDeRol}
          value={rol}
          onChange={(e) => {
            setRol(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('usuarios.campos.areaPertenencia')}
          ayuda={t('usuarios.campos.areaPertenenciaAyuda')}
          opciones={opcionesDePertenencia}
          value={areaPertenencia}
          error={erroresDeCampo.areaPertenencia}
          onChange={(e) => {
            setAreaPertenencia(e.target.value);
          }}
        />
        {usuario.areas.length > 0 ? (
          <p className="configuracion__ayuda">
            {t('usuarios.edicion.respondePor', { areas: usuario.areas.join(', ') })}
          </p>
        ) : null}
        {usuario.editable ? (
          <>
            <CampoTexto
              etiqueta={t('usuarios.campos.cargo')}
              value={cargo}
              error={erroresDeCampo.cargo}
              onChange={(e) => {
                setCargo(e.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('usuarios.campos.telefono')}
              value={telefono}
              error={erroresDeCampo.telefono}
              onChange={(e) => {
                setTelefono(e.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('usuarios.campos.oficina')}
              value={oficina}
              error={erroresDeCampo.oficina}
              onChange={(e) => {
                setOficina(e.target.value);
              }}
            />
          </>
        ) : null}
        {esJefatura ? (
          <CasillaVerificacion
            etiqueta={t('usuarios.campos.auditorAdicional')}
            ayuda={t('usuarios.campos.auditorAdicionalAyuda')}
            checked={auditorAdicional}
            onChange={(e) => {
              setAuditorAdicional(e.target.checked);
            }}
          />
        ) : null}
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

  // Una persona con áreas o suplencias a su cargo no se da de baja: antes se cambia cada responsable (ADR-097).
  const responsabilidades = useResponsabilidades(usuario.id);
  const areas = responsabilidades.data?.areas ?? [];
  const suplencias = responsabilidades.data?.suplencias ?? 0;
  const bloqueada = areas.length > 0 || suplencias > 0;

  async function enviar(): Promise<void> {
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    if (responsabilidades.isPending || bloqueada) return;
    setError(undefined);
    try {
      if (tipo === 'deshabilitar') {
        await deshabilitar.mutateAsync({ id: usuario.id, motivo: motivo.trim() });
      } else {
        const hecho = await ejecutar(() =>
          eliminar.mutateAsync({ id: usuario.id, motivo: motivo.trim() }).then(() => true),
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
            disabled={bloqueada || responsabilidades.isPending}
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
      {bloqueada ? (
        <section className="personas__baja" aria-label={t('usuarios.baja.bloqueadaTitulo')}>
          <p className="sg-campo__error" role="alert">
            {t('usuarios.baja.bloqueada')}
          </p>
          {areas.length > 0 ? (
            <>
              <h3 className="cargos__subtitulo">{t('usuarios.baja.areasTitulo')}</h3>
              <ul className="personas__lista-areas">
                {areas.map((area) => (
                  <li key={area.cargoId}>{area.area}</li>
                ))}
              </ul>
            </>
          ) : null}
          {suplencias > 0 ? (
            <p className="configuracion__ayuda">
              {t('usuarios.baja.suplencias', { n: suplencias })}
            </p>
          ) : null}
        </section>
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

// ───── Cerrar sesiones// ───── Cerrar sesiones, restablecer doble factor y enviar enlace ─────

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
