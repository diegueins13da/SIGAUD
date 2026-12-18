import type { RespuestaIndicador, RespuestaPlan } from '@sigaud/shared';
import {
  Boton,
  CampoTexto,
  type ColumnaTabla,
  Esqueleto,
  EstadoVacio,
  Modal,
  Pildora,
  Tabla,
  Tarjeta,
} from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan, useIndicadores } from './api';

/** Pestaña «Indicadores» (RF-21): los automáticos se calculan con el plan y los manuales los registra la Jefatura. */
export function PestanaIndicadores({ plan }: { plan: RespuestaPlan }) {
  const consulta = useIndicadores(plan.anio);
  const puedeRegistrar = useSesionActiva().permisos.includes('plan.editar_matriz');
  const [registrando, setRegistrando] = useState<RespuestaIndicador | undefined>(undefined);

  if (consulta.isPending) return <Esqueleto forma="tarjetas" etiqueta={t('paar.cargando')} />;
  if (consulta.isError)
    return <EstadoVacio icono={<AlertCircle size={28} />} titulo={t('paar.errorCarga')} />;

  const columnas: ColumnaTabla<RespuestaIndicador>[] = [
    {
      clave: 'nombre',
      titulo: t('paar.indicadores.indicador'),
      celda: (fila) => (
        <>
          <strong>{fila.nombre}</strong>
          <span className="sg-cronograma__detalle">{fila.criterio}</span>
        </>
      ),
    },
    {
      clave: 'meta',
      titulo: t('paar.indicadores.meta'),
      alineacion: 'derecha',
      celda: (fila) => `${fila.operador} ${String(fila.meta)}`,
    },
    {
      clave: 'valor',
      titulo: t('paar.indicadores.valor'),
      alineacion: 'derecha',
      celda: (fila) => (fila.valor === null ? '—' : <strong>{fila.valor}</strong>),
    },
    {
      clave: 'estado',
      titulo: t('paar.indicadores.estado'),
      celda: (fila) =>
        fila.cumple === null ? (
          <>
            <Pildora tono="neutro">{t('paar.indicadores.sinDato')}</Pildora>
            {fila.sinDato ? (
              <span className="sg-cronograma__detalle">
                {t(`paar.indicadores.motivos.${fila.sinDato}`)}
              </span>
            ) : null}
          </>
        ) : (
          <Pildora tono={fila.cumple ? 'completado' : 'vencido'}>
            {fila.cumple ? t('paar.indicadores.cumple') : t('paar.indicadores.noCumple')}
          </Pildora>
        ),
    },
    {
      clave: 'detalle',
      titulo: t('paar.indicadores.detalle'),
      celda: (fila) => fila.detalle ?? (fila.tipo === 'manual' ? t('paar.indicadores.manual') : ''),
    },
    ...(puedeRegistrar
      ? [
          {
            clave: 'acciones',
            fijada: true,
            titulo: t('paar.matriz.acciones'),
            alineacion: 'derecha' as const,
            celda: (fila: RespuestaIndicador) =>
              fila.tipo === 'manual' ? (
                <Boton
                  variante="secundario"
                  onClick={() => {
                    setRegistrando(fila);
                  }}
                >
                  {t('paar.indicadores.registrar')}
                </Boton>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <Tarjeta titulo={t('paar.indicadores.titulo')}>
      <p className="configuracion__ayuda">{t('paar.indicadores.descripcion')}</p>
      <Tabla
        descripcion={t('paar.indicadores.tabla')}
        columnas={columnas}
        filas={consulta.data}
        clave={(fila) => fila.clave}
        vacio={<EstadoVacio titulo={t('paar.indicadores.vacio')} />}
      />
      {registrando ? (
        <DialogoRegistro
          anio={plan.anio}
          indicador={registrando}
          alCerrar={() => {
            setRegistrando(undefined);
          }}
        />
      ) : null}
    </Tarjeta>
  );
}

function DialogoRegistro({
  anio,
  indicador,
  alCerrar,
}: {
  anio: number;
  indicador: RespuestaIndicador;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const [valor, setValor] = useState(indicador.valor === null ? '' : String(indicador.valor));
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function guardar(): Promise<void> {
    setError(undefined);
    const numero = Number(valor);
    if (valor.trim() === '' || !Number.isInteger(numero) || numero < 0) {
      setError(t('paar.indicadores.valorInvalido'));
      return;
    }
    try {
      await ejecutar({
        metodo: 'PUT',
        ruta: `/${String(anio)}/indicadores/${indicador.clave}`,
        cuerpo: { valor: numero },
      });
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.indicadores.registrarTitulo', { nombre: indicador.nombre })}
      descripcion={t('paar.indicadores.registrarDescripcion', {
        meta: `${indicador.operador} ${String(indicador.meta)}`,
      })}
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
      <CampoTexto
        etiqueta={t('paar.indicadores.valor')}
        inputMode="numeric"
        value={valor}
        error={erroresDeCampo.valor}
        onChange={(e) => {
          setValor(e.target.value);
        }}
      />
    </Modal>
  );
}
