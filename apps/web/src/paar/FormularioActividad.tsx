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
import { textoDeFallo } from '../api/mensajes';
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
}: {
  anio: number;
  /** `undefined` = actividad nueva. */
  actividad: RespuestaActividad | undefined;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const unidades = useUnidades(anio);
  const capacidad = useCapacidad(anio);
  const [valores, setValores] = useState<Valores>(() => valoresIniciales(actividad));
  const [error, setError] = useState<string | undefined>(undefined);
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

  async function guardar(): Promise<void> {
    setError(undefined);
    const horas = integrantes
      .map((integrante) => ({
        integranteId: integrante.id,
        horas: textoAEnteroPositivo(valores.horas[integrante.id] ?? ''),
      }))
      .filter((registro) => registro.horas > 0);
    const comun = {
      nombre: valores.nombre,
      objetivo: valores.objetivo,
      tipo: valores.tipo,
      codigoUnidad: valores.codigoUnidad === '' ? null : valores.codigoUnidad,
      meses: valores.meses,
      textoPeriodo: valores.textoPeriodo === '' ? null : valores.textoPeriodo,
      solicitadaPor: esSolicitud && valores.solicitadaPor !== '' ? valores.solicitadaPor : null,
      fechaSolicitud: esSolicitud && valores.fechaSolicitud !== '' ? valores.fechaSolicitud : null,
      horas,
    };
    try {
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
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={
        actividad
          ? t('paar.actividades.editarTitulo', { codigo: actividad.codigo })
          : t('paar.actividades.nuevoTitulo')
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
            {t('paar.actividades.guardar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('paar.actividades.campoNombre')}
          value={valores.nombre}
          onChange={(e) => {
            cambiar('nombre', e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('paar.actividades.campoObjetivo')}
          value={valores.objetivo}
          onChange={(e) => {
            cambiar('objetivo', e.target.value);
          }}
        />
        <div className="asistente__fila">
          <CampoSeleccion
            etiqueta={t('paar.actividades.campoTipo')}
            value={valores.tipo}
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
