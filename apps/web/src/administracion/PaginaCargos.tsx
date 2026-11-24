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
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CalendarPlus,
  MailCheck,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import {
  useActualizarCargo,
  useAgregarSuplencia,
  useAreasSugeridas,
  useCambiarTitular,
  useCargosAdministracion,
  useCrearCargo,
  useEliminarCargo,
  usePrevisualizarTraspaso,
  useTerminarSuplencia,
} from './api-cargos';
import {
  PERSONA_VACIA,
  SelectorPersona,
  entradaDePersona,
  type PersonaElegida,
} from './SelectorPersona';

type Cargo = RespuestaCargo;
/** Valor del selector de área cuando no es una de las sugeridas y se escribe el nombre. */
const OTRA_AREA = '__otra';
const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' });
const fecha = (texto: string): string => formatoFecha.format(new Date(`${texto}T00:00:00Z`));
const hoy = (): string => new Date().toISOString().slice(0, 10);

type Dialogo =
  | { tipo: 'formulario'; cargo?: Cargo }
  | { tipo: 'titular'; cargo: Cargo }
  | { tipo: 'suplencias'; cargo: Cargo }
  | { tipo: 'eliminar'; cargo: Cargo };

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

  const columnas: ColumnaTabla<Cargo>[] = [
    {
      clave: 'area',
      titulo: t('cargos.tabla.area'),
      celda: (cargo) => (
        <span className="cargos__area">
          <Building2 size={18} aria-hidden="true" />
          <span>
            <strong>{cargo.area}</strong>
            {cargo.denominacion ? (
              <span className="sg-cronograma__detalle">{cargo.denominacion}</span>
            ) : null}
          </span>
        </span>
      ),
    },
    {
      clave: 'titular',
      titulo: t('cargos.tabla.titular'),
      celda: (cargo) =>
        cargo.titular ? (
          <span className="cargos__persona">
            <UserCheck size={16} aria-hidden="true" />
            <span>
              {cargo.titular.nombre}
              <span className="sg-cronograma__detalle">
                {t('cargos.desde', { fecha: fecha(cargo.titular.desde) })}
              </span>
              {cargo.titular.confirmado ? null : (
                <Pildora tono="por_vencer">{t('cargos.pendienteConfirmar')}</Pildora>
              )}
            </span>
          </span>
        ) : (
          <Pildora tono="vencido">{t('cargos.sinTitular')}</Pildora>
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
      titulo: t('cargos.tabla.acciones'),
      alineacion: 'derecha',
      celda: (cargo) => (
        <span className="configuracion__acciones">
          <BotonIcono
            etiqueta={`${t('cargos.acciones.editar')} ${cargo.area}`}
            icono={<Pencil />}
            onClick={() => {
              setDialogo({ tipo: 'formulario', cargo });
            }}
          />
          <BotonIcono
            etiqueta={`${t('cargos.acciones.cambiarTitular')} ${cargo.area}`}
            icono={<ArrowRightLeft />}
            onClick={() => {
              setDialogo({ tipo: 'titular', cargo });
            }}
          />
          <BotonIcono
            etiqueta={`${t('cargos.acciones.suplencias')} ${cargo.area}`}
            icono={<CalendarPlus />}
            onClick={() => {
              setDialogo({ tipo: 'suplencias', cargo });
            }}
          />
          <BotonIcono
            etiqueta={`${t('cargos.acciones.eliminar')} ${cargo.area}`}
            icono={<Trash2 />}
            variante="peligro"
            onClick={() => {
              setDialogo({ tipo: 'eliminar', cargo });
            }}
          />
        </span>
      ),
    },
  ];

  return (
    <>
      <Tarjeta>
        <div className="personas__barra">
          <p className="personas__explicacion">{t('cargos.subtitulo')}</p>
          <Boton
            icono={<Plus size={16} />}
            onClick={() => {
              setDialogo({ tipo: 'formulario' });
            }}
          >
            {t('cargos.nuevo')}
          </Boton>
        </div>
      </Tarjeta>
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('cargos.error')} />
      ) : null}
      {consulta.data ? (
        <Tarjeta>
          <Tabla
            descripcion={t('cargos.tabla.descripcion')}
            columnas={columnas}
            filas={consulta.data}
            clave={(cargo) => cargo.id}
            vacio={<EstadoVacio icono={<Building2 size={32} />} titulo={t('cargos.vacio')} />}
          />
        </Tarjeta>
      ) : null}

      {dialogo?.tipo === 'formulario' ? (
        <DialogoCargo {...(dialogo.cargo ? { cargo: dialogo.cargo } : {})} alCerrar={cerrar} />
      ) : null}
      {dialogo?.tipo === 'titular' ? (
        <DialogoTitular cargo={vigente(dialogo.cargo)} alCerrar={cerrar} />
      ) : null}
      {dialogo?.tipo === 'suplencias' ? (
        <DialogoSuplencias cargo={vigente(dialogo.cargo)} alCerrar={cerrar} />
      ) : null}
      {dialogo?.tipo === 'eliminar' ? (
        <DialogoEliminar cargo={dialogo.cargo} alCerrar={cerrar} />
      ) : null}
    </>
  );
}

// ───── Alta y edición ─────

function DialogoCargo({ cargo, alCerrar }: { cargo?: Cargo; alCerrar: () => void }) {
  const avisos = useAvisos();
  const crear = useCrearCargo();
  const actualizar = useActualizarCargo();
  const [area, setArea] = useState(cargo?.area ?? '');
  const [denominacion, setDenominacion] = useState(cargo?.denominacion ?? '');
  const [aliasCorreo, setAliasCorreo] = useState(cargo?.aliasCorreo ?? '');
  const [nombreJefe, setNombreJefe] = useState(cargo?.nombreJefe ?? '');
  const [correoJefe, setCorreoJefe] = useState(cargo?.correoJefe ?? '');
  const [titular, setTitular] = useState<PersonaElegida>(PERSONA_VACIA);
  const [titularDesde, setTitularDesde] = useState(hoy());
  const [error, setError] = useState<string | undefined>(undefined);
  const guardando = crear.isPending || actualizar.isPending;

  // Catálogo de áreas habituales: se ofrecen las que todavía no tienen cargo (ADR-069).
  const sugerencias = useAreasSugeridas();
  const disponibles = (sugerencias.data ?? []).filter((sugerida) => !sugerida.existe);
  const [eleccionArea, setEleccionArea] = useState('');
  const sugerida = disponibles.find((s) => s.id === eleccionArea);
  const escribeElArea = cargo !== undefined || eleccionArea === OTRA_AREA;

  function elegirArea(valor: string): void {
    setEleccionArea(valor);
    const elegida = disponibles.find((s) => s.id === valor);
    if (elegida) {
      setArea(elegida.nombre);
      setDenominacion(elegida.denominacion);
    } else {
      setArea('');
      setDenominacion('');
    }
  }

  async function enviar(): Promise<void> {
    setError(undefined);
    try {
      if (cargo) {
        await actualizar.mutateAsync({
          id: cargo.id,
          version: cargo.version,
          area,
          denominacion,
          aliasCorreo: aliasCorreo.trim() === '' ? null : aliasCorreo.trim(),
          nombreJefe: nombreJefe.trim() === '' ? null : nombreJefe.trim(),
          correoJefe: correoJefe.trim() === '' ? null : correoJefe.trim(),
        });
        avisos.mostrar(t('cargos.formulario.actualizado'));
      } else {
        await crear.mutateAsync({
          area,
          denominacion,
          ...(aliasCorreo.trim() !== '' && { aliasCorreo: aliasCorreo.trim() }),
          ...(nombreJefe.trim() !== '' && { nombreJefe: nombreJefe.trim() }),
          ...(correoJefe.trim() !== '' && { correoJefe: correoJefe.trim() }),
          ...(titular.usuarioId !== '' && {
            titular: { ...entradaDePersona(titular), desde: titularDesde },
          }),
        });
        avisos.mostrar(t('cargos.formulario.creado'));
      }
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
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
        {cargo ? null : (
          <CampoSeleccion
            etiqueta={t('cargos.formulario.areaCatalogo')}
            ayuda={sugerida?.descripcion ?? t('cargos.formulario.areaCatalogoAyuda')}
            opciones={[
              { valor: '', etiqueta: t('cargos.formulario.elegirArea') },
              ...disponibles.map((s) => ({
                valor: s.id,
                etiqueta: `${s.nombre} · ${s.denominacion}`,
              })),
              { valor: OTRA_AREA, etiqueta: t('cargos.formulario.otraArea') },
            ]}
            value={eleccionArea}
            onChange={(e) => {
              elegirArea(e.target.value);
            }}
          />
        )}
        {escribeElArea ? (
          <CampoTexto
            etiqueta={t('cargos.formulario.area')}
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
            }}
          />
        ) : null}
        <CampoTexto
          etiqueta={t('cargos.formulario.denominacion')}
          value={denominacion}
          onChange={(e) => {
            setDenominacion(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('cargos.formulario.aliasCorreo')}
          ayuda={t('cargos.formulario.aliasCorreoAyuda')}
          type="email"
          value={aliasCorreo}
          onChange={(e) => {
            setAliasCorreo(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('cargos.formulario.nombreJefe')}
          value={nombreJefe}
          onChange={(e) => {
            setNombreJefe(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('cargos.formulario.correoJefe')}
          type="email"
          value={correoJefe}
          onChange={(e) => {
            setCorreoJefe(e.target.value);
          }}
        />
        {cargo ? null : (
          <>
            <h3 className="cargos__subtitulo">{t('cargos.formulario.titularTitulo')}</h3>
            <SelectorPersona
              valor={titular}
              alCambiar={setTitular}
              etiquetas={{
                persona: t('cargos.formulario.titularPersona'),
                nombre: t('cargos.formulario.titularNombre'),
                correo: t('cargos.formulario.titularCorreo'),
              }}
            />
            <CampoTexto
              etiqueta={t('cargos.formulario.titularDesde')}
              type="date"
              value={titularDesde}
              onChange={(e) => {
                setTitularDesde(e.target.value);
              }}
            />
          </>
        )}
      </div>
    </Modal>
  );
}

// ───── Cambio de titular, en dos pasos: datos y revisión del aviso ─────

function DialogoTitular({ cargo, alCerrar }: { cargo: Cargo; alCerrar: () => void }) {
  const avisos = useAvisos();
  const previsualizar = usePrevisualizarTraspaso();
  const cambiar = useCambiarTitular();
  const [persona, setPersona] = useState<PersonaElegida>(PERSONA_VACIA);
  const [desde, setDesde] = useState(hoy());
  const [error, setError] = useState<string | undefined>(undefined);
  const revision = previsualizar.data;

  async function revisar(): Promise<void> {
    setError(undefined);
    try {
      await previsualizar.mutateAsync({ id: cargo.id, ...entradaDePersona(persona), desde });
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  async function confirmar(): Promise<void> {
    setError(undefined);
    try {
      await cambiar.mutateAsync({ id: cargo.id, ...entradaDePersona(persona), desde });
      avisos.mostrar(t('cargos.traspaso.hecho', { nombre: persona.nombre }));
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('cargos.traspaso.titulo', { cargo: cargo.area })}
      descripcion={t('cargos.traspaso.descripcion')}
      error={error}
      pie={
        revision ? (
          <>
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
          </>
        ) : (
          <>
            <Boton variante="secundario" onClick={alCerrar}>
              {t('comun.cancelar')}
            </Boton>
            <Boton
              cargando={previsualizar.isPending}
              onClick={() => {
                void revisar();
              }}
            >
              {t('cargos.traspaso.revisar')}
            </Boton>
          </>
        )
      }
    >
      {revision ? (
        <div className="cargos__revision">
          <h3 className="cargos__subtitulo">{t('cargos.traspaso.revisionTitulo')}</h3>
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
        </div>
      ) : (
        <div className="configuracion__campos">
          <SelectorPersona
            valor={persona}
            alCambiar={setPersona}
            etiquetas={{
              persona: t('cargos.traspaso.persona'),
              nombre: t('cargos.traspaso.nombre'),
              correo: t('cargos.traspaso.correo'),
            }}
          />
          <CampoTexto
            etiqueta={t('cargos.traspaso.desde')}
            type="date"
            value={desde}
            onChange={(e) => {
              setDesde(e.target.value);
            }}
          />
        </div>
      )}
    </Modal>
  );
}

// ───── Suplencias ─────

function DialogoSuplencias({ cargo, alCerrar }: { cargo: Cargo; alCerrar: () => void }) {
  const avisos = useAvisos();
  const agregar = useAgregarSuplencia();
  const terminar = useTerminarSuplencia();
  const [persona, setPersona] = useState<PersonaElegida>(PERSONA_VACIA);
  const [desde, setDesde] = useState(hoy());
  const [hasta, setHasta] = useState(hoy());
  const [error, setError] = useState<string | undefined>(undefined);

  async function enviar(): Promise<void> {
    setError(undefined);
    try {
      await agregar.mutateAsync({ id: cargo.id, ...entradaDePersona(persona), desde, hasta });
      avisos.mostrar(t('cargos.suplencias.agregada'));
      setPersona(PERSONA_VACIA);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  async function quitar(id: string): Promise<void> {
    setError(undefined);
    try {
      await terminar.mutateAsync(id);
      avisos.mostrar(t('cargos.suplencias.terminada'));
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('cargos.suplencias.titulo', { cargo: cargo.area })}
      descripcion={t('cargos.suplencias.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('cargos.suplencias.cerrar')}
          </Boton>
          <Boton
            icono={<CalendarPlus size={16} />}
            cargando={agregar.isPending}
            onClick={() => {
              void enviar();
            }}
          >
            {t('cargos.suplencias.agregar')}
          </Boton>
        </>
      }
    >
      {cargo.suplencias.length === 0 ? (
        <p className="configuracion__ayuda">{t('cargos.suplencias.vacio')}</p>
      ) : (
        <ul className="cargos__suplencias">
          {cargo.suplencias.map((s) => (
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
                  void quitar(s.id);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="configuracion__campos">
        <SelectorPersona
          valor={persona}
          alCambiar={setPersona}
          etiquetas={{
            persona: t('cargos.suplencias.persona'),
            nombre: t('cargos.suplencias.nombre'),
            correo: t('cargos.suplencias.correo'),
          }}
        />
        <CampoTexto
          etiqueta={t('cargos.suplencias.desde')}
          type="date"
          value={desde}
          onChange={(e) => {
            setDesde(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('cargos.suplencias.hasta')}
          type="date"
          value={hasta}
          onChange={(e) => {
            setHasta(e.target.value);
          }}
        />
      </div>
    </Modal>
  );
}

// ───── Baja ─────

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
