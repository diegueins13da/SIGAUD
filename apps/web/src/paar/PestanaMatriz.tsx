import type { RespuestaPlan, RespuestaUnidad } from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoAreaTexto,
  CampoSeleccion,
  CampoTexto,
  CasillaVerificacion,
  type ColumnaTabla,
  DialogoConfirmacion,
  Esqueleto,
  EstadoVacio,
  MapaCalor,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
} from '@sigaud/ui';
import { AlertCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { CampoGuardable } from '../configuracion/CampoGuardable';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan, useMapaCalor, usePrioridad, useUnidades } from './api';

/** Pestaña «Matriz de riesgos» (RF-11, RF-24 a RF-26): unidades, mapa de calor y prioridad. */
export function PestanaMatriz({ plan }: { plan: RespuestaPlan }) {
  const permisos = useSesionActiva().permisos;
  const editable = plan.estado === 'borrador' && permisos.includes('plan.editar_matriz');
  const unidades = useUnidades(plan.anio);
  const mapa = useMapaCalor(plan.anio);
  const { ejecutarConAviso } = useCambioPlan();
  const [formulario, setFormulario] = useState<RespuestaUnidad | 'nueva' | undefined>(undefined);
  const [eliminando, setEliminando] = useState<RespuestaUnidad | undefined>(undefined);

  const columnas: ColumnaTabla<RespuestaUnidad>[] = [
    {
      clave: 'codigo',
      titulo: t('paar.matriz.codigo'),
      celda: (fila) => <strong>{fila.codigo}</strong>,
    },
    { clave: 'nombre', titulo: t('paar.matriz.nombre'), celda: (fila) => fila.nombre },
    { clave: 'dueno', titulo: t('paar.matriz.dueno'), celda: (fila) => fila.duenoProceso },
    {
      clave: 'impacto',
      titulo: t('paar.matriz.impacto'),
      alineacion: 'derecha',
      celda: (fila) => fila.impacto,
    },
    {
      clave: 'probabilidad',
      titulo: t('paar.matriz.probabilidad'),
      alineacion: 'derecha',
      celda: (fila) => fila.probabilidad,
    },
    {
      clave: 'puntaje',
      titulo: t('paar.matriz.puntaje'),
      alineacion: 'derecha',
      celda: (fila) => <strong>{fila.puntaje}</strong>,
    },
    {
      clave: 'nivel',
      titulo: t('paar.matriz.nivel'),
      celda: (fila) =>
        fila.nivel ? (
          <Pildora tono={fila.nivel.color}>{fila.nivel.nombre}</Pildora>
        ) : (
          t('paar.resumen.sinDato')
        ),
    },
    {
      clave: 'ultima',
      titulo: t('paar.matriz.ultimaAuditoria'),
      celda: (fila) => fila.ultimaAuditoria ?? t('paar.resumen.sinDato'),
    },
    ...(editable
      ? [
          {
            clave: 'acciones',
            fijada: true,
            titulo: t('paar.matriz.acciones'),
            alineacion: 'derecha' as const,
            celda: (fila: RespuestaUnidad) => (
              <span className="configuracion__acciones">
                <BotonIcono
                  etiqueta={`${t('paar.matriz.editar')} ${fila.codigo}`}
                  icono={<Pencil />}
                  onClick={() => {
                    setFormulario(fila);
                  }}
                />
                <BotonIcono
                  etiqueta={`${t('paar.matriz.eliminar')} ${fila.codigo}`}
                  icono={<Trash2 />}
                  variante="peligro"
                  onClick={() => {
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
      <PanelPrioridad plan={plan} editable={editable} />

      <Tarjeta
        titulo={t('paar.matriz.titulo')}
        acciones={
          editable ? (
            <Boton
              icono={<Plus size={16} />}
              onClick={() => {
                setFormulario('nueva');
              }}
            >
              {t('paar.matriz.agregar')}
            </Boton>
          ) : undefined
        }
      >
        <p className="configuracion__ayuda">{t('paar.matriz.descripcion')}</p>
        {unidades.isPending ? <Esqueleto forma="tabla" etiqueta={t('paar.cargando')} /> : null}
        {unidades.isError ? (
          <EstadoVacio icono={<AlertCircle size={28} />} titulo={t('paar.errorCarga')} />
        ) : null}
        {unidades.data ? (
          <Tabla
            descripcion={t('paar.matriz.tabla')}
            columnas={columnas}
            filas={unidades.data}
            clave={(fila) => fila.codigo}
            vacio={
              <EstadoVacio
                titulo={t('paar.matriz.vacio')}
                descripcion={t('paar.matriz.vacioDescripcion')}
              />
            }
          />
        ) : null}
      </Tarjeta>

      {mapa.data ? (
        <Tarjeta titulo={t('paar.matriz.mapa')}>
          <MapaCalor
            descripcion={t('paar.matriz.mapaDescripcion', { n: mapa.data.tamano })}
            tamano={mapa.data.tamano}
            etiquetaImpacto={t('paar.matriz.impacto')}
            etiquetaProbabilidad={t('paar.matriz.probabilidad')}
            nivelDePuntaje={(puntaje) => {
              const celda = mapa.data.celdas.find((candidata) => candidata.puntaje === puntaje);
              return celda?.nivel
                ? { nombre: celda.nivel.nombre, color: celda.nivel.color }
                : undefined;
            }}
            codigosEn={(impacto, probabilidad) =>
              mapa.data.celdas.find((c) => c.impacto === impacto && c.probabilidad === probabilidad)
                ?.unidades ?? []
            }
          />
        </Tarjeta>
      ) : null}

      {formulario !== undefined ? (
        <FormularioUnidad
          anio={plan.anio}
          unidad={formulario === 'nueva' ? undefined : formulario}
          tamano={mapa.data?.tamano ?? 5}
          alCerrar={() => {
            setFormulario(undefined);
          }}
        />
      ) : null}

      <DialogoConfirmacion
        abierto={eliminando !== undefined}
        alCerrar={() => {
          setEliminando(undefined);
        }}
        titulo={t('paar.matriz.eliminarTitulo', { codigo: eliminando?.codigo ?? '' })}
        descripcion={t('paar.matriz.eliminarDescripcion')}
        textoConfirmar={t('paar.matriz.eliminar')}
        textoCancelar={t('comun.cancelar')}
        peligro
        alConfirmar={() => {
          const objetivo = eliminando;
          setEliminando(undefined);
          if (objetivo)
            void ejecutarConAviso({
              metodo: 'DELETE',
              ruta: `/${String(plan.anio)}/unidades/${objetivo.codigo}`,
            });
        }}
      />
    </div>
  );
}

// ───────────── Prioridad por riesgo ─────────────

function PanelPrioridad({ plan, editable }: { plan: RespuestaPlan; editable: boolean }) {
  const prioridad = usePrioridad(plan.anio);
  const { ejecutar } = useCambioPlan();
  const datos = prioridad.data;
  if (!datos) return null;

  const niveles = datos.nivelesObligatorios.join(t('paar.prioridad.nivelesSeparador'));
  const nombreMes = (mes: number): string => t(`paar.meses.${String(mes - 1)}`);

  return (
    <Tarjeta titulo={t('paar.prioridad.titulo')}>
      <p className="configuracion__ayuda">{t('paar.prioridad.descripcion', { niveles })}</p>

      {datos.sinActividad.length === 0 ? (
        <p className="asistente__ok" role="status">
          {t('paar.prioridad.cubierto')}
        </p>
      ) : (
        <section aria-label={t('paar.prioridad.sinTrabajo')} className="paar__alerta">
          <h3>{t('paar.prioridad.sinTrabajo')}</h3>
          <ul>
            {datos.sinActividad.map((unidad) => (
              <li key={unidad.codigo}>
                <div className="paar__alerta-cabecera">
                  <strong>
                    {unidad.codigo} · {unidad.nombre}
                  </strong>
                  <Pildora tono={unidad.justificacionSinTrabajo === '' ? 'vencido' : 'completado'}>
                    {unidad.justificacionSinTrabajo === ''
                      ? t('paar.prioridad.falta')
                      : t('paar.prioridad.justificada')}
                  </Pildora>
                  <span>
                    {unidad.nivel ?? ''} · {unidad.puntaje}
                  </span>
                </div>
                {editable ? (
                  <CampoGuardable
                    key={`${unidad.codigo}:${unidad.justificacionSinTrabajo}`}
                    etiqueta={t('paar.prioridad.justificacion', { codigo: unidad.codigo })}
                    ayuda={t('paar.prioridad.justificacionAyuda')}
                    valor={unidad.justificacionSinTrabajo}
                    alGuardar={async (texto) => {
                      await ejecutar({
                        metodo: 'PATCH',
                        ruta: `/${String(plan.anio)}/unidades/${unidad.codigo}`,
                        cuerpo: { justificacionSinTrabajo: texto },
                      });
                    }}
                  />
                ) : unidad.justificacionSinTrabajo !== '' ? (
                  <p>{unidad.justificacionSinTrabajo}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {datos.advertenciasOrden.length > 0 ? (
        <section
          aria-label={t('paar.prioridad.ordenTitulo')}
          className="paar__alerta paar__alerta--orden"
        >
          <h3>{t('paar.prioridad.ordenTitulo')}</h3>
          <p className="configuracion__ayuda">{t('paar.prioridad.ordenDescripcion')}</p>
          <ul>
            {datos.advertenciasOrden.map((advertencia) => (
              <li key={advertencia.codigoUnidad}>
                {t('paar.prioridad.ordenFila', {
                  codigo: advertencia.codigoUnidad,
                  puntaje: advertencia.puntaje,
                  mes: nombreMes(advertencia.mesInicio),
                  anteriores: advertencia.anteriores
                    .map((previa) => `${previa.codigoUnidad} (${nombreMes(previa.mesInicio)})`)
                    .join(', '),
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Tabla
        descripcion={t('paar.prioridad.rankingTabla')}
        columnas={[
          {
            clave: 'codigo',
            titulo: t('paar.matriz.codigo'),
            celda: (fila) => <strong>{fila.codigo}</strong>,
          },
          { clave: 'nombre', titulo: t('paar.matriz.nombre'), celda: (fila) => fila.nombre },
          {
            clave: 'puntaje',
            titulo: t('paar.matriz.puntaje'),
            alineacion: 'derecha',
            celda: (fila) => fila.puntaje,
          },
          {
            clave: 'obligatoria',
            titulo: t('paar.prioridad.obligatoria'),
            celda: (fila) =>
              fila.obligatoria ? (
                <Pildora tono="asumido">{t('paar.prioridad.obligatoria')}</Pildora>
              ) : (
                ''
              ),
          },
          {
            clave: 'inicio',
            titulo: t('paar.prioridad.empieza'),
            celda: (fila) =>
              fila.mesInicio === null
                ? t('paar.prioridad.sinProgramar')
                : nombreMes(fila.mesInicio),
          },
        ]}
        filas={datos.ranking}
        clave={(fila) => fila.codigo}
      />
    </Tarjeta>
  );
}

// ───────────── Formulario de unidad ─────────────

interface Formulario {
  codigo: string;
  nombre: string;
  duenoProceso: string;
  normativa: string;
  impacto: string;
  probabilidad: string;
  ultimaAuditoria: string;
  esNormativa: boolean;
  justificacion: string;
}

function FormularioUnidad({
  anio,
  unidad,
  tamano,
  alCerrar,
}: {
  anio: number;
  unidad: RespuestaUnidad | undefined;
  tamano: number;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const [error, setError] = useState<string | undefined>(undefined);
  const [valores, setValores] = useState<Formulario>({
    codigo: unidad?.codigo ?? '',
    nombre: unidad?.nombre ?? '',
    duenoProceso: unidad?.duenoProceso ?? '',
    normativa: unidad?.normativa ?? '',
    impacto: String(unidad?.impacto ?? 1),
    probabilidad: String(unidad?.probabilidad ?? 1),
    ultimaAuditoria: unidad?.ultimaAuditoria ?? '',
    esNormativa: unidad?.esNormativa ?? false,
    justificacion: unidad?.justificacion ?? '',
  });
  const cambiar = (campo: keyof Formulario, valor: string | boolean): void => {
    setValores((anterior) => ({ ...anterior, [campo]: valor }));
  };
  const escala = Array.from({ length: tamano }, (_, indice) => ({
    valor: String(indice + 1),
    etiqueta: String(indice + 1),
  }));

  async function guardar(): Promise<void> {
    setError(undefined);
    const comun = {
      nombre: valores.nombre,
      duenoProceso: valores.duenoProceso,
      normativa: valores.normativa,
      impacto: Number(valores.impacto),
      probabilidad: Number(valores.probabilidad),
      ultimaAuditoria: valores.ultimaAuditoria === '' ? null : valores.ultimaAuditoria,
      esNormativa: valores.esNormativa,
      justificacion: valores.justificacion,
    };
    try {
      if (unidad) {
        await ejecutar({
          metodo: 'PATCH',
          ruta: `/${String(anio)}/unidades/${unidad.codigo}`,
          cuerpo: comun,
        });
      } else {
        await ejecutar({
          metodo: 'POST',
          ruta: `/${String(anio)}/unidades`,
          cuerpo: { codigo: valores.codigo, ...comun },
        });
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
      titulo={
        unidad
          ? t('paar.matriz.editarTitulo', { codigo: unidad.codigo })
          : t('paar.matriz.nuevoTitulo')
      }
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void guardar();
            }}
          >
            {t('paar.matriz.guardar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('paar.matriz.campoCodigo')}
          ayuda={t('paar.matriz.campoCodigoAyuda')}
          disabled={unidad !== undefined}
          maxLength={10}
          value={valores.codigo}
          onChange={(e) => {
            cambiar('codigo', e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('paar.matriz.campoNombre')}
          value={valores.nombre}
          onChange={(e) => {
            cambiar('nombre', e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('paar.matriz.campoDueno')}
          value={valores.duenoProceso}
          onChange={(e) => {
            cambiar('duenoProceso', e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('paar.matriz.campoNormativa')}
          value={valores.normativa}
          onChange={(e) => {
            cambiar('normativa', e.target.value);
          }}
        />
        <div className="asistente__fila">
          <CampoSeleccion
            etiqueta={t('paar.matriz.impacto')}
            value={valores.impacto}
            opciones={escala}
            onChange={(e) => {
              cambiar('impacto', e.target.value);
            }}
          />
          <CampoSeleccion
            etiqueta={t('paar.matriz.probabilidad')}
            value={valores.probabilidad}
            opciones={escala}
            onChange={(e) => {
              cambiar('probabilidad', e.target.value);
            }}
          />
        </div>
        <CampoTexto
          etiqueta={t('paar.matriz.campoUltima')}
          ayuda={t('paar.matriz.campoUltimaAyuda')}
          value={valores.ultimaAuditoria}
          onChange={(e) => {
            cambiar('ultimaAuditoria', e.target.value);
          }}
        />
        <CasillaVerificacion
          etiqueta={t('paar.matriz.campoEsNormativa')}
          checked={valores.esNormativa}
          onChange={(e) => {
            cambiar('esNormativa', e.target.checked);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('paar.matriz.campoJustificacion')}
          ayuda={t('paar.matriz.campoJustificacionAyuda')}
          value={valores.justificacion}
          onChange={(e) => {
            cambiar('justificacion', e.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
