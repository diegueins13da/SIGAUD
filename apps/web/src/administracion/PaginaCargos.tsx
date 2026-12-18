import type { RespuestaCargo } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoAreaTexto,
  CampoSeleccion,
  CampoTexto,
  EstadoVacio,
  Esqueleto,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CalendarPlus,
  MailCheck,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useProveedores } from '../autenticacion/proveedores';
import { useSesionActiva } from '../autenticacion/sesion';
import { camposDeFallo, textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import {
  useActualizarCargo,
  useAgregarSuplencia,
  useCambiarTitular,
  useCargosAdministracion,
  useCrearCargo,
  useEliminarCargo,
  usePrevisualizarTraspaso,
  useTerminarSuplencia,
} from './api-cargos';
import { useSincronizarDirectorio } from './api-administracion';
import { SelectorPersona, claveDeArea, useNombreDeCuenta } from './SelectorPersona';

type Cargo = RespuestaCargo;
/** Valor del selector de área cuando no es una de las sugeridas y se escribe el nombre. */
const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' });
const fecha = (texto: string): string => formatoFecha.format(new Date(`${texto}T00:00:00Z`));
const hoy = (): string => new Date().toISOString().slice(0, 10);

type Dialogo =
  | { tipo: 'formulario'; cargo?: Cargo }
  | { tipo: 'responsable'; cargo: Cargo }
  | { tipo: 'eliminar'; cargo: Cargo }
  | { tipo: 'noEliminable'; cargo: Cargo };

/**
 * Cargos, titulares y suplencias (RF-60 a RF-63, F-09 y F-10). Todo se hace en ventanas sobre la misma lista, para
 * no perder de vista el cargo con el que se está trabajando.
 */
export function PestanaAreas() {
  const consulta = useCargosAdministracion();
  const [dialogo, setDialogo] = useState<Dialogo | undefined>(undefined);
  const cerrar = (): void => {
    setDialogo(undefined);
  };
  // Las ventanas de titular y suplencias leen el cargo del listado vigente, que se recarga tras cada cambio.
  const vigente = (cargo: Cargo): Cargo => consulta.data?.find((c) => c.id === cargo.id) ?? cargo;

  // Sincronizar trae los departamentos del directorio como áreas (apagadas y sin titular): hay que recargar el listado.
  const proveedores = useProveedores();
  // Crear, editar, eliminar y activar áreas es del Administrador; el responsable también lo cambia la Jefatura (ADR-096).
  const administra = useSesionActiva().permisos.includes('sistema.administrar');
  const sincronizar = useSincronizarDirectorio();
  const avisos = useAvisos();
  const clienteConsultas = useQueryClient();
  function sincronizarAhora(): void {
    sincronizar
      .mutateAsync()
      .then(async (resultado) => {
        await clienteConsultas.invalidateQueries({ queryKey: ['administracion', 'cargos'] });
        avisos.mostrar(
          t('usuarios.avisos.sincronizado', {
            creadas: resultado.creadas,
            actualizadas: resultado.actualizadas,
            desactivadas: resultado.desactivadas,
          }),
        );
      })
      .catch((error: unknown) => {
        avisos.mostrar(textoDeFallo(error));
      });
  }

  // Activar o apagar un área para hallazgos no cambia los hallazgos que ya tiene (plan de áreas).
  const actualizar = useActualizarCargo();
  async function alternarHallazgos(cargo: Cargo): Promise<void> {
    await actualizar.mutateAsync({
      id: cargo.id,
      version: cargo.version,
      usaParaHallazgos: !cargo.usaParaHallazgos,
    });
  }

  // Filtros del listado (chips): origen (AD o local) y si el área ya tiene responsable. Se aplican sobre la lista completa.
  const [filtroOrigen, setFiltroOrigen] = useState('');
  const [sinResponsableActivo, setSinResponsableActivo] = useState(false);
  // Menú de acciones secundarias de una fila: se cierra al elegir una opción o al hacer clic fuera.
  const [menuAbierto, setMenuAbierto] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (menuAbierto === undefined) return undefined;
    const alHacerClic = (evento: MouseEvent): void => {
      const destino = evento.target;
      if (destino instanceof Element && destino.closest('.cargos__menu')) return;
      setMenuAbierto(undefined);
    };
    document.addEventListener('mousedown', alHacerClic);
    return () => {
      document.removeEventListener('mousedown', alHacerClic);
    };
  }, [menuAbierto]);
  const todas = consulta.data ?? [];
  const delAd = todas.filter((c) => c.origen === 'directorio').length;
  const sinResponsable = todas.filter((c) => c.titular === null).length;
  const filas = todas.filter(
    (c) =>
      (filtroOrigen === '' || c.origen === filtroOrigen) &&
      (!sinResponsableActivo || c.titular === null),
  );

  const columnas: ColumnaTabla<Cargo>[] = [
    {
      clave: 'area',
      titulo: t('cargos.tabla.area'),
      celda: (cargo) => (
        <div className="cargos__columna">
          <span className="cargos__nombre">
            <strong>{cargo.area}</strong>
            {cargo.origen === 'local' ? (
              <Pildora tono="neutro">{t('cargos.origen.local')}</Pildora>
            ) : null}
          </span>
          {cargo.denominacion ? (
            <span className="cargos__detalle">{cargo.denominacion}</span>
          ) : null}
        </div>
      ),
    },
    {
      clave: 'titular',
      titulo: t('cargos.tabla.titular'),
      celda: (cargo) =>
        cargo.titular ? (
          <div className="cargos__columna">
            <span className="cargos__nombre">
              <strong>{cargo.titular.nombre}</strong>
            </span>
            <span className="cargos__detalle">
              {t('cargos.desde', { fecha: fecha(cargo.titular.desde) })}
            </span>
          </div>
        ) : (
          <span className="cargos__pendiente">{t('cargos.sinTitular')}</span>
        ),
    },
    {
      clave: 'suplente',
      titulo: t('cargos.tabla.suplente'),
      celda: (cargo) => {
        const suplente = cargo.suplencias[0];
        if (!suplente) return t('cargos.sinSuplente');
        return (
          <span className="cargos__persona">
            <CalendarClock size={16} aria-hidden="true" />
            <span>
              {suplente.estado === 'vigente'
                ? t('cargos.suplenciaVigente', {
                    nombre: suplente.nombre,
                    fecha: fecha(suplente.hasta),
                  })
                : t('cargos.suplenciaProxima', {
                    nombre: suplente.nombre,
                    desde: fecha(suplente.desde),
                    hasta: fecha(suplente.hasta),
                  })}
            </span>
          </span>
        );
      },
    },
    {
      clave: 'hallazgos',
      titulo: t('cargos.tabla.hallazgos'),
      alineacion: 'derecha',
      celda: (cargo) => cargo.hallazgosAbiertos,
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: t('cargos.tabla.acciones'),
      alineacion: 'derecha',
      celda: (cargo) => (
        <span className="cargos__acciones">
          <Boton
            variante={cargo.titular ? 'primario' : 'secundario'}
            tamano="tabla"
            aria-label={`${t('cargos.acciones.responsable')} ${cargo.area}`}
            icono={<UserCheck size={16} />}
            onClick={() => {
              setDialogo({ tipo: 'responsable', cargo });
            }}
          >
            {t('cargos.acciones.responsable')}
          </Boton>
          {administra ? (
            <BotonIcono
              etiqueta={`${t('cargos.acciones.editar')} ${cargo.area}`}
              icono={<Pencil size={16} />}
              onClick={() => {
                setDialogo({ tipo: 'formulario', cargo });
              }}
            />
          ) : null}
          {administra ? (
            <span className="cargos__menu">
              <BotonIcono
                etiqueta={`${t('cargos.menu.mas')} ${cargo.area}`}
                icono={<MoreHorizontal />}
                aria-haspopup="menu"
                aria-expanded={menuAbierto === cargo.id}
                onClick={() => {
                  setMenuAbierto(menuAbierto === cargo.id ? undefined : cargo.id);
                }}
              />
              {menuAbierto === cargo.id ? (
                <div className="cargos__menuLista" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="cargos__menuItem"
                    onClick={() => {
                      setMenuAbierto(undefined);
                      void alternarHallazgos(cargo);
                    }}
                  >
                    {cargo.usaParaHallazgos
                      ? t('cargos.acciones.desactivarHallazgos')
                      : t('cargos.acciones.activarHallazgos')}
                  </button>
                </div>
              ) : null}
            </span>
          ) : null}
          {administra && cargo.origen === 'local' ? (
            <BotonIcono
              etiqueta={`${t('cargos.acciones.eliminar')} ${cargo.area}`}
              icono={<Trash2 />}
              variante="peligro"
              onClick={() => {
                // Un área con hallazgos nunca se elimina (trazabilidad): la ventana dice por qué. El responsable y las suplencias no lo impiden.
                const tieneHallazgos = cargo.hallazgosTotales > 0;
                setDialogo(
                  tieneHallazgos ? { tipo: 'noEliminable', cargo } : { tipo: 'eliminar', cargo },
                );
              }}
            />
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <Tarjeta>
        <div className="personas__barra">
          <p className="personas__explicacion">{t('cargos.subtitulo')}</p>
          <div className="personas__botones">
            {proveedores?.ldap ? (
              <Boton
                variante="secundario"
                icono={<RefreshCw size={16} />}
                cargando={sincronizar.isPending}
                onClick={sincronizarAhora}
              >
                {t('usuarios.acciones.sincronizar')}
              </Boton>
            ) : null}
            {administra ? (
              <Boton
                icono={<Plus size={16} />}
                onClick={() => {
                  setDialogo({ tipo: 'formulario' });
                }}
              >
                {t('cargos.nuevo')}
              </Boton>
            ) : null}
          </div>
        </div>
        {consulta.data ? (
          <div className="cargos__barra">
            <div className="cargos__chips" role="group" aria-label={t('cargos.filtros.grupo')}>
              <Chip
                activo={filtroOrigen === ''}
                onClick={() => {
                  setFiltroOrigen('');
                }}
              >
                {t('cargos.filtros.todas')} <span className="cargos__conteo">{todas.length}</span>
              </Chip>
              <Chip
                activo={filtroOrigen === 'directorio'}
                onClick={() => {
                  setFiltroOrigen('directorio');
                }}
              >
                {t('cargos.filtros.delAd')} <span className="cargos__conteo">{delAd}</span>
              </Chip>
              <Chip
                activo={filtroOrigen === 'local'}
                onClick={() => {
                  setFiltroOrigen('local');
                }}
              >
                {t('cargos.filtros.locales')}{' '}
                <span className="cargos__conteo">{todas.length - delAd}</span>
              </Chip>
            </div>
            <Chip
              activo={sinResponsableActivo}
              onClick={() => {
                setSinResponsableActivo(!sinResponsableActivo);
              }}
            >
              {t('cargos.filtros.sinResponsable')}{' '}
              <span className="cargos__conteo">{sinResponsable}</span>
            </Chip>
          </div>
        ) : null}
      </Tarjeta>
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('cargos.error')} />
      ) : null}
      {consulta.data ? (
        <Tarjeta>
          <div className="cargos__tabla">
            <Tabla
              descripcion={t('cargos.tabla.descripcion')}
              columnas={columnas}
              filas={filas}
              clave={(cargo) => cargo.id}
              vacio={
                <EstadoVacio
                  icono={<Building2 size={32} />}
                  titulo={todas.length === 0 ? t('cargos.vacio') : t('cargos.sinResultados')}
                />
              }
            />
          </div>
        </Tarjeta>
      ) : null}

      {dialogo?.tipo === 'formulario' ? (
        <DialogoCargo {...(dialogo.cargo ? { cargo: dialogo.cargo } : {})} alCerrar={cerrar} />
      ) : null}
      {dialogo?.tipo === 'responsable' ? (
        <DialogoResponsable cargo={vigente(dialogo.cargo)} alCerrar={cerrar} />
      ) : null}
      {dialogo?.tipo === 'eliminar' ? (
        <DialogoEliminar cargo={dialogo.cargo} alCerrar={cerrar} />
      ) : null}
      {dialogo?.tipo === 'noEliminable' ? (
        <DialogoNoEliminable cargo={dialogo.cargo} alCerrar={cerrar} />
      ) : null}
    </>
  );
}

/** Filtro tipo píldora del listado: se marca con `aria-pressed`, así el estado llega a los lectores de pantalla. */
function Chip({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="cargos__chip" aria-pressed={activo} onClick={onClick}>
      {children}
    </button>
  );
}

// ───── Alta y edición ─────

/**
 * Área (ADR-095): solo tiene nombre. Se crea y se renombra desde aquí; el responsable se asigna desde Personas.
 * Un área que viene del directorio no se renombra: el nombre lo trae el AD.
 */
function DialogoCargo({ cargo, alCerrar }: { cargo?: Cargo; alCerrar: () => void }) {
  const avisos = useAvisos();
  const crear = useCrearCargo();
  const actualizar = useActualizarCargo();
  const cargos = useCargosAdministracion();
  const [area, setArea] = useState(cargo?.area ?? '');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const guardando = crear.isPending || actualizar.isPending;
  const bloqueado = cargo?.origen === 'directorio';

  async function enviar(): Promise<void> {
    setError(undefined);
    setErroresDeCampo({});
    if (area.trim() === '') {
      setErroresDeCampo({ area: t('cargos.formulario.areaRequerida') });
      return;
    }
    // Mismo criterio que el servidor: sin tildes, mayúsculas ni espacios de más. Se avisa antes de guardar.
    const repetida = (cargos.data ?? []).some(
      (otra) => otra.id !== cargo?.id && claveDeArea(otra.area) === claveDeArea(area),
    );
    if (repetida) {
      setErroresDeCampo({ area: t('cargos.formulario.duplicada') });
      return;
    }
    try {
      if (cargo) {
        await actualizar.mutateAsync({ id: cargo.id, version: cargo.version, area });
        avisos.mostrar(t('cargos.formulario.actualizado'));
      } else {
        await crear.mutateAsync({ area, denominacion: '' });
        avisos.mostrar(t('cargos.formulario.creado'));
      }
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
      titulo={cargo ? t('cargos.formulario.tituloEditar') : t('cargos.formulario.tituloNuevo')}
      {...(cargo ? {} : { descripcion: t('cargos.formulario.descripcionNuevo') })}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={guardando}
            onClick={() => {
              void enviar();
            }}
          >
            {t('cargos.formulario.guardar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('cargos.formulario.area')}
          value={area}
          error={erroresDeCampo.area}
          readOnly={bloqueado}
          onChange={(e) => {
            setArea(e.target.value);
          }}
        />
      </div>
    </Modal>
  );
}

/**
 * Responsable del área (ADR-096): la única ventana para cambiar el responsable de un área y designar o quitar
 * suplentes. Se abre desde la fila del área o desde la fila de la persona; en ambos casos muestra lo mismo.
 */
export function DialogoResponsable({
  cargo,
  persona,
  alCerrar,
}: {
  /** Área ya elegida (desde su fila). Si falta, se elige en la ventana. */
  cargo?: Cargo;
  /** Persona ya elegida (desde su fila). Si falta, se elige en la ventana. */
  persona?: { id: string; nombre: string };
  alCerrar: () => void;
}) {
  const avisos = useAvisos();
  const consulta = useCargosAdministracion();
  const previsualizar = usePrevisualizarTraspaso();
  const cambiar = useCambiarTitular();
  const agregar = useAgregarSuplencia();
  const terminar = useTerminarSuplencia();
  const [areaElegida, setAreaElegida] = useState(cargo?.id ?? '');
  const area = (consulta.data ?? []).find((c) => c.id === areaElegida) ?? cargo;
  const [personaElegida, setPersona] = useState('');
  const idResponsable = persona?.id ?? personaElegida;
  const nombreDeCuenta = useNombreDeCuenta(persona ? '' : personaElegida);
  const nombreResponsable = persona?.nombre ?? nombreDeCuenta;
  const [desde, setDesde] = useState(hoy());
  const [suplente, setSuplente] = useState('');
  const [desdeSuplente, setDesdeSuplente] = useState(hoy());
  const [hastaSuplente, setHastaSuplente] = useState(hoy());
  const [error, setError] = useState<string | undefined>(undefined);
  const revision = previsualizar.data;

  async function revisar(): Promise<void> {
    if (!area) return;
    setError(undefined);
    try {
      await previsualizar.mutateAsync({ id: area.id, usuarioId: idResponsable, desde });
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  async function confirmar(): Promise<void> {
    if (!area) return;
    setError(undefined);
    try {
      await cambiar.mutateAsync({ id: area.id, usuarioId: idResponsable, desde });
      previsualizar.reset();
      setPersona('');
      avisos.mostrar(t('cargos.traspaso.hecho', { nombre: nombreResponsable }));
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  async function agregarSuplente(): Promise<void> {
    if (!area) return;
    setError(undefined);
    try {
      await agregar.mutateAsync({
        id: area.id,
        usuarioId: suplente,
        desde: desdeSuplente,
        hasta: hastaSuplente,
      });
      avisos.mostrar(t('cargos.suplencias.agregada'));
      setSuplente('');
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  async function quitarSuplente(id: string): Promise<void> {
    setError(undefined);
    try {
      await terminar.mutateAsync(id);
      avisos.mostrar(t('cargos.suplencias.terminada'));
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  const titulo = area
    ? t('cargos.responsable.titulo', { cargo: area.area })
    : t('cargos.responsable.tituloGeneral');

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={titulo}
      descripcion={t('cargos.responsable.descripcion')}
      error={error}
      pie={
        <Boton variante="secundario" onClick={alCerrar}>
          {t('cargos.responsable.cerrar')}
        </Boton>
      }
    >
      <section className="cargos__seccion" aria-labelledby="responsable-cambio">
        <h3 id="responsable-cambio" className="cargos__subtitulo">
          {t('cargos.responsable.cambiarTitulo')}
        </h3>
        {!cargo ? (
          <CampoSeleccion
            etiqueta={t('cargos.responsable.area')}
            opciones={[
              { valor: '', etiqueta: t('cargos.responsable.eligaArea') },
              ...(consulta.data ?? []).map((c) => ({
                valor: c.id,
                etiqueta: c.titular
                  ? `${c.area} · ${t('personas.asignar.conResponsable', { nombre: c.titular.nombre })}`
                  : c.area,
              })),
            ]}
            value={areaElegida}
            onChange={(e) => {
              setAreaElegida(e.target.value);
              previsualizar.reset();
            }}
          />
        ) : null}
        {area ? (
          <p className="configuracion__ayuda">
            {t('cargos.responsable.actual', {
              nombre: area.titular ? area.titular.nombre : t('cargos.sinTitular'),
            })}
          </p>
        ) : null}
        {revision ? (
          <div className="cargos__revision">
            <p>
              <strong>{revision.asunto}</strong>
            </p>
            <p>
              {t('cargos.traspaso.para')}: {revision.destinatarios.join(', ')}
            </p>
            {revision.conCopia.length > 0 ? (
              <p>
                {t('cargos.traspaso.conCopia')}: {revision.conCopia.join(', ')}
              </p>
            ) : null}
            {revision.hallazgos.length === 0 ? (
              <p>{t('cargos.traspaso.sinHallazgos')}</p>
            ) : (
              <>
                <p>{t('cargos.traspaso.conHallazgos')}</p>
                <ul className="cargos__hallazgos">
                  {revision.hallazgos.map((h) => (
                    <li key={h.codigo}>
                      <strong>{h.codigo}</strong> {h.titulo}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="personas__botones">
              <Boton
                variante="secundario"
                onClick={() => {
                  previsualizar.reset();
                }}
              >
                {t('cargos.traspaso.volver')}
              </Boton>
              <Boton
                icono={<MailCheck size={16} />}
                cargando={cambiar.isPending}
                onClick={() => {
                  void confirmar();
                }}
              >
                {t('cargos.traspaso.confirmar')}
              </Boton>
            </div>
          </div>
        ) : (
          <div className="configuracion__campos">
            {persona ? (
              <CampoTexto etiqueta={t('cargos.traspaso.persona')} value={persona.nombre} readOnly />
            ) : (
              <SelectorPersona
                valor={personaElegida}
                alCambiar={setPersona}
                {...(area ? { departamento: area.area } : {})}
                etiqueta={t('cargos.traspaso.persona')}
              />
            )}
            <CampoTexto
              etiqueta={t('cargos.traspaso.desde')}
              type="date"
              value={desde}
              onChange={(e) => {
                setDesde(e.target.value);
              }}
            />
            <div className="personas__botones">
              <Boton
                disabled={!area || idResponsable === ''}
                cargando={previsualizar.isPending}
                onClick={() => {
                  void revisar();
                }}
              >
                {t('cargos.traspaso.revisar')}
              </Boton>
            </div>
          </div>
        )}
      </section>

      {area ? (
        <section className="cargos__seccion" aria-labelledby="responsable-suplentes">
          <h3 id="responsable-suplentes" className="cargos__subtitulo">
            {t('cargos.responsable.suplenteTitulo')}
          </h3>
          {area.suplencias.length === 0 ? (
            <p className="configuracion__ayuda">{t('cargos.suplencias.vacio')}</p>
          ) : (
            <ul className="cargos__suplencias">
              {area.suplencias.map((s) => (
                <li key={s.id}>
                  <CalendarClock size={16} aria-hidden="true" />
                  <span>
                    <strong>{s.nombre}</strong>
                    <span className="sg-cronograma__detalle">
                      {fecha(s.desde)} – {fecha(s.hasta)}
                    </span>
                  </span>
                  <Pildora tono={s.estado === 'vigente' ? 'completado' : 'en_plazo'}>
                    {s.estado === 'vigente'
                      ? t('cargos.suplencias.vigente')
                      : t('cargos.suplencias.proxima')}
                  </Pildora>
                  <BotonIcono
                    etiqueta={`${t('cargos.suplencias.terminar')} ${s.nombre}`}
                    icono={<X />}
                    variante="peligro"
                    onClick={() => {
                      void quitarSuplente(s.id);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="configuracion__campos">
            <SelectorPersona
              valor={suplente}
              alCambiar={setSuplente}
              departamento={area.area}
              etiqueta={t('cargos.suplencias.persona')}
            />
            <CampoTexto
              etiqueta={t('cargos.suplencias.desde')}
              type="date"
              value={desdeSuplente}
              onChange={(e) => {
                setDesdeSuplente(e.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('cargos.suplencias.hasta')}
              type="date"
              value={hastaSuplente}
              onChange={(e) => {
                setHastaSuplente(e.target.value);
              }}
            />
          </div>
          <div className="personas__botones">
            <Boton
              icono={<CalendarPlus size={16} />}
              disabled={suplente === ''}
              cargando={agregar.isPending}
              onClick={() => {
                void agregarSuplente();
              }}
            >
              {t('cargos.suplencias.agregar')}
            </Boton>
          </div>
        </section>
      ) : null}
    </Modal>
  );
}

// ───── Baja ─────

/** Explica por qué un área no se puede eliminar, en lugar de abrir el formulario de baja. */
function DialogoNoEliminable({ cargo, alCerrar }: { cargo: Cargo; alCerrar: () => void }) {
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('cargos.noEliminable.titulo', { area: cargo.area })}
      descripcion={t('cargos.noEliminable.descripcion')}
      pie={
        <Boton variante="secundario" onClick={alCerrar}>
          {t('cargos.noEliminable.cerrar')}
        </Boton>
      }
    >
      <ul className="cargos__hallazgos">
        <li>{t('cargos.noEliminable.hallazgos', { total: cargo.hallazgosTotales })}</li>
      </ul>
    </Modal>
  );
}

function DialogoEliminar({ cargo, alCerrar }: { cargo: Cargo; alCerrar: () => void }) {
  const avisos = useAvisos();
  const eliminar = useEliminarCargo();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  async function enviar(): Promise<void> {
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    setError(undefined);
    try {
      await eliminar.mutateAsync({ id: cargo.id, motivo: motivo.trim() });
      avisos.mostrar(t('cargos.eliminar.hecho'));
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('cargos.eliminar.titulo', { area: cargo.area })}
      descripcion={t('cargos.eliminar.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            variante="peligro"
            icono={<Trash2 size={16} />}
            cargando={eliminar.isPending}
            onClick={() => {
              void enviar();
            }}
          >
            {t('cargos.eliminar.confirmar')}
          </Boton>
        </>
      }
    >
      <CampoAreaTexto
        etiqueta={t('cargos.eliminar.motivo')}
        value={motivo}
        onChange={(e) => {
          setMotivo(e.target.value);
        }}
      />
    </Modal>
  );
}
