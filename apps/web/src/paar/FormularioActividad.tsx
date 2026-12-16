import {
  TIPOS_ACTIVIDAD,
  analizarPeriodo,
  describirMeses,
  type RespuestaActividad,
  type TipoActividad,
} from '@sigaud/shared';
import {
  Boton,
  CampoAreaTexto,
  CampoSeleccion,
  CampoTexto,
  CasillaVerificacion,
  Modal,
} from '@sigaud/ui';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan, useCapacidad, useUnidades } from './api';

interface Valores {
  nombre: string;
  objetivo: string;
  tipo: TipoActividad;
  codigoUnidad: string;
  meses: number[];
  textoPeriodo: string;
  solicitadaPor: string;
  fechaSolicitud: string;
  /** Horas por integrante, como texto del campo (vacío = no participa). */
  horas: Record<string, string>;
}

const MESES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const nombreMes = (mes: number): string => t(`paar.mesesCortos.${String(mes - 1)}`);
const textoAEnteroPositivo = (texto: string): number => {
  const numero = Number(texto.trim());
  return Number.isInteger(numero) && numero > 0 ? numero : 0;
};

function valoresIniciales(actividad: RespuestaActividad | undefined): Valores {
  return {
    nombre: actividad?.nombre ?? '',
    objetivo: actividad?.objetivo ?? '',
    tipo: actividad?.tipo ?? 'basada_en_riesgo',
    codigoUnidad: actividad?.codigoUnidad ?? '',
    meses: actividad ? [...actividad.meses] : [],
    textoPeriodo: actividad?.textoPeriodo ?? '',
    solicitadaPor: actividad?.solicitadaPor ?? '',
    fechaSolicitud: actividad?.fechaSolicitud ?? '',
    horas: Object.fromEntries(
      (actividad?.horas ?? []).map((registro) => [registro.integranteId, String(registro.horas)]),
    ),
  };
}

/**
 * Formulario de una actividad (RF-12, RF-15): alta o edición en una ventana. Pide la unidad cuando el
 * trabajo se basa en riesgo y quién lo solicitó cuando viene de la dirección; los meses se marcan a mano
 * o se toman del texto del periodo («Mar–may»).
 */
export function FormularioActividad({
  anio,
  actividad,
  alCerrar,
  modo = 'directo',
}: {
  anio: number;
  /** `undefined` = actividad nueva. */
  actividad: RespuestaActividad | undefined;
  alCerrar: () => void;
  /** `solicitud`: el plan está aprobado, el cambio se pide con un motivo (F-03). */
  modo?: 'directo' | 'solicitud';
}) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const permisos = useSesionActiva().permisos;
  const seAplicaAlInstante = permisos.includes('plan.resolver_cambio');
  const [motivo, setMotivo] = useState('');
  const unidades = useUnidades(anio);
  const capacidad = useCapacidad(anio);
  const [valores, setValores] = useState<Valores>(() => valoresIniciales(actividad));
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const [avisoPeriodo, setAvisoPeriodo] = useState<string | undefined>(undefined);

  const cambiar = <C extends keyof Valores>(campo: C, valor: Valores[C]): void => {
    setValores((anterior) => ({ ...anterior, [campo]: valor }));
  };
  const alternarMes = (mes: number, marcado: boolean): void => {
    setValores((anterior) => ({
      ...anterior,
      meses: marcado
        ? [...anterior.meses, mes].sort((a, b) => a - b)
        : anterior.meses.filter((candidato) => candidato !== mes),
    }));
  };
  const tomarMesesDelTexto = (): void => {
    const analizado = analizarPeriodo(valores.textoPeriodo);
    if (!analizado.reconocido) {
      setAvisoPeriodo(t('paar.actividades.mesesNoReconocidos'));
      return;
    }
    cambiar('meses', analizado.meses);
    setAvisoPeriodo(t('paar.actividades.mesesTomados', { meses: describirMeses(analizado.meses) }));
  };

  const integrantes = capacidad.data?.integrantes ?? [];
  const totalHoras = integrantes.reduce(
    (suma, integrante) => suma + textoAEnteroPositivo(valores.horas[integrante.id] ?? ''),
    0,
  );
  const esSolicitud = valores.tipo === 'solicitud_direccion';

  /** Los datos del formulario tal como los espera la API. */
  function cuerpoDe(de: Valores): Record<string, unknown> {
    const solicitud = de.tipo === 'solicitud_direccion';
    return {
      nombre: de.nombre,
      objetivo: de.objetivo,
      tipo: de.tipo,
      codigoUnidad: de.codigoUnidad === '' ? null : de.codigoUnidad,
      meses: de.meses,
      textoPeriodo: de.textoPeriodo === '' ? null : de.textoPeriodo,
      solicitadaPor: solicitud && de.solicitadaPor !== '' ? de.solicitadaPor : null,
      fechaSolicitud: solicitud && de.fechaSolicitud !== '' ? de.fechaSolicitud : null,
      horas: integrantes
        .map((integrante) => ({
          integranteId: integrante.id,
          horas: textoAEnteroPositivo(de.horas[integrante.id] ?? ''),
        }))
        .filter((registro) => registro.horas > 0),
    };
  }

  /** Solo lo que cambió respecto de la actividad original: es lo que se pide en una solicitud de `modificar`. */
  function soloLoQueCambio(comun: Record<string, unknown>, original: Valores) {
    const anterior = new Map(Object.entries(cuerpoDe(original)));
    return Object.fromEntries(
      Object.entries(comun).filter(
        ([campo, valor]) => JSON.stringify(valor) !== JSON.stringify(anterior.get(campo)),
      ),
    );
  }

  async function pedirCambio(comun: Record<string, unknown>): Promise<void> {
    if (motivo.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    const cuerpo = actividad
      ? {
          tipo: 'modificar',
          actividadId: actividad.id,
          motivo,
          datos: soloLoQueCambio(comun, valoresIniciales(actividad)),
        }
      : { tipo: 'agregar', motivo, datos: comun };
    await ejecutar<{ estado: string }>(
      { metodo: 'POST', ruta: `/${String(anio)}/solicitudes-cambio`, cuerpo },
      (resultado) =>
        resultado.estado === 'aplicada' ? t('paar.cambios.aplicada') : t('paar.cambios.enviada'),
    );
    alCerrar();
  }

  async function guardar(): Promise<void> {
    setError(undefined);
    setErroresDeCampo({});
    const comun = cuerpoDe(valores);
    try {
      if (modo === 'solicitud') {
        await pedirCambio(comun);
        return;
      }
      if (actividad) {
        await ejecutar({
          metodo: 'PATCH',
          ruta: `/${String(anio)}/actividades/${actividad.id}`,
          cuerpo: { ...comun, version: actividad.version },
        });
      } else {
        await ejecutar({ metodo: 'POST', ruta: `/${String(anio)}/actividades`, cuerpo: comun });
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
      titulo={
        modo === 'solicitud'
          ? actividad
            ? t('paar.cambios.solicitarCambioTitulo', { codigo: actividad.codigo })
            : t('paar.cambios.solicitarAltaTitulo')
          : actividad
            ? t('paar.actividades.editarTitulo', { codigo: actividad.codigo })
            : t('paar.actividades.nuevoTitulo')
      }
      {...(modo === 'solicitud'
        ? {
            descripcion: seAplicaAlInstante
              ? t('paar.cambios.descripcionJefatura')
              : t('paar.cambios.descripcionAuditor'),
          }
        : {})}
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
            {modo === 'solicitud'
              ? seAplicaAlInstante
                ? t('paar.cambios.aplicar')
                : t('paar.cambios.enviar')
              : t('paar.actividades.guardar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        {modo === 'solicitud' ? (
          <CampoAreaTexto
            etiqueta={t('paar.cambios.motivo')}
            ayuda={t('paar.cambios.motivoAyuda')}
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
            }}
          />
        ) : null}
        <CampoTexto
          etiqueta={t('paar.actividades.campoNombre')}
          value={valores.nombre}
          error={erroresDeCampo.nombre}
          onChange={(e) => {
            cambiar('nombre', e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('paar.actividades.campoObjetivo')}
          value={valores.objetivo}
          error={erroresDeCampo.objetivo}
          onChange={(e) => {
            cambiar('objetivo', e.target.value);
          }}
        />
        <div className="asistente__fila">
          <CampoSeleccion
            etiqueta={t('paar.actividades.campoTipo')}
            value={valores.tipo}
            error={erroresDeCampo.tipo}
            opciones={TIPOS_ACTIVIDAD.map((tipo) => ({
              valor: tipo,
              etiqueta: t(`paar.tipos.${tipo}`),
            }))}
            onChange={(e) => {
              const tipo = TIPOS_ACTIVIDAD.find((candidato) => candidato === e.target.value);
              if (tipo) cambiar('tipo', tipo);
            }}
          />
          <CampoSeleccion
            etiqueta={t('paar.actividades.campoUnidad')}
            ayuda={t('paar.actividades.campoUnidadAyuda')}
            value={valores.codigoUnidad}
            error={erroresDeCampo.codigoUnidad}
            opciones={[
              { valor: '', etiqueta: t('paar.actividades.sinUnidadOpcion') },
              ...(unidades.data ?? []).map((unidad) => ({
                valor: unidad.codigo,
                etiqueta: `${unidad.codigo} · ${unidad.nombre}`,
              })),
            ]}
            onChange={(e) => {
              cambiar('codigoUnidad', e.target.value);
            }}
          />
        </div>

        {esSolicitud ? (
          <div className="asistente__fila">
            <CampoTexto
              etiqueta={t('paar.actividades.campoSolicitadaPor')}
              ayuda={t('paar.actividades.campoSolicitadaPorAyuda')}
              value={valores.solicitadaPor}
              onChange={(e) => {
                cambiar('solicitadaPor', e.target.value);
              }}
            />
            <CampoTexto
              etiqueta={t('paar.actividades.campoFechaSolicitud')}
              type="date"
              value={valores.fechaSolicitud}
              onChange={(e) => {
                cambiar('fechaSolicitud', e.target.value);
              }}
            />
          </div>
        ) : null}

        <fieldset className="paar__meses">
          <legend>{t('paar.actividades.campoMeses')}</legend>
          <div className="paar__meses-rejilla">
            {MESES.map((mes) => (
              <CasillaVerificacion
                key={mes}
                etiqueta={nombreMes(mes)}
                checked={valores.meses.includes(mes)}
                onChange={(e) => {
                  alternarMes(mes, e.target.checked);
                }}
              />
            ))}
          </div>
        </fieldset>
        <div className="paar__periodo">
          <CampoTexto
            etiqueta={t('paar.actividades.campoPeriodo')}
            ayuda={avisoPeriodo ?? t('paar.actividades.campoPeriodoAyuda')}
            value={valores.textoPeriodo}
            error={erroresDeCampo.textoPeriodo}
            onChange={(e) => {
              cambiar('textoPeriodo', e.target.value);
              setAvisoPeriodo(undefined);
            }}
          />
          <Boton variante="secundario" onClick={tomarMesesDelTexto}>
            {t('paar.actividades.tomarMeses')}
          </Boton>
        </div>

        <fieldset className="paar__horas">
          <legend>{t('paar.actividades.campoHoras')}</legend>
          <p className="configuracion__ayuda">{t('paar.actividades.campoHorasAyuda')}</p>
          <div className="paar__horas-rejilla">
            {integrantes.map((integrante) => (
              <CampoTexto
                key={integrante.id}
                etiqueta={`${integrante.codigo} · ${integrante.nombre}`}
                inputMode="numeric"
                value={valores.horas[integrante.id] ?? ''}
                onChange={(e) => {
                  setValores((anterior) => ({
                    ...anterior,
                    horas: { ...anterior.horas, [integrante.id]: e.target.value },
                  }));
                }}
              />
            ))}
          </div>
          <p role="status">{t('paar.actividades.totalHoras', { horas: totalHoras })}</p>
        </fieldset>
      </div>
    </Modal>
  );
}
