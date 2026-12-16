import type { RespuestaDetalleInforme, RespuestaResumenHallazgo } from '@sigaud/shared';
import { Boton, EstadoVacio, Tabla, Tarjeta, type ColumnaTabla } from '@sigaud/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { FormularioHallazgo } from '../hallazgos/FormularioHallazgo';
import { useCambioHallazgo, useHallazgosDelInforme } from '../hallazgos/api';
import { AlertaDeHallazgo, RiesgoDeHallazgo, textoDeEstado } from '../hallazgos/Etiquetas';
import { DialogoTexto } from './Dialogos';
import { t } from '../i18n/textos';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });

type Dialogo =
  | { tipo: 'nuevo' }
  | { tipo: 'editar'; hallazgo: RespuestaResumenHallazgo }
  | { tipo: 'eliminar'; hallazgo: RespuestaResumenHallazgo }
  | undefined;

/** Los hallazgos del informe, con alta, edición y baja para su dueño (RF-40, RF-51). */
export function TarjetaHallazgos({ informe }: { informe: RespuestaDetalleInforme }) {
  const consulta = useHallazgosDelInforme(informe.id);
  const { ejecutar } = useCambioHallazgo();
  const [dialogo, setDialogo] = useState<Dialogo>(undefined);
  const filas = consulta.data?.datos ?? [];
  const puedeAgregar = informe.acciones.cargarHallazgos;

  const columnas: ColumnaTabla<RespuestaResumenHallazgo>[] = [
    {
      clave: 'codigo',
      titulo: t('hallazgos.lista.codigo'),
      celda: (fila) => <strong>{fila.codigo}</strong>,
    },
    { clave: 'titulo', titulo: t('hallazgos.lista.titulo'), celda: (fila) => fila.titulo },
    {
      clave: 'riesgo',
      titulo: t('hallazgos.lista.riesgo'),
      celda: (fila) => <RiesgoDeHallazgo riesgo={fila.riesgo} />,
    },
    { clave: 'area', titulo: t('hallazgos.lista.area'), celda: (fila) => fila.cargo.area },
    {
      clave: 'fecha',
      titulo: t('hallazgos.lista.fecha'),
      celda: (fila) =>
        fila.fechaCompromiso
          ? formatoFecha.format(new Date(`${fila.fechaCompromiso}T00:00:00`))
          : t('hallazgos.tarjeta.fechaPorDefinir'),
    },
    {
      clave: 'estado',
      titulo: t('hallazgos.lista.estado'),
      celda: (fila) => (
        <>
          {textoDeEstado(fila.estado)} <AlertaDeHallazgo alerta={fila.alerta} />
        </>
      ),
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) => (
        <div className="informes__acciones-fila">
          {fila.acciones.editar ? (
            <Boton
              variante="secundario"
              aria-label={`${t('hallazgos.tarjeta.editar')}: ${fila.codigo}`}
              onClick={() => {
                setDialogo({ tipo: 'editar', hallazgo: fila });
              }}
            >
              {t('hallazgos.tarjeta.editar')}
            </Boton>
          ) : null}
          {fila.acciones.eliminar ? (
            <Boton
              variante="secundario"
              aria-label={`${t('hallazgos.tarjeta.eliminar')}: ${fila.codigo}`}
              onClick={() => {
                setDialogo({ tipo: 'eliminar', hallazgo: fila });
              }}
            >
              {t('hallazgos.tarjeta.eliminar')}
            </Boton>
          ) : null}
        </div>
      ),
    },
  ];

  if (!consulta.data && !puedeAgregar) return null;
  const cerrar = () => {
    setDialogo(undefined);
  };

  return (
    <>
      <Tarjeta
        titulo={t('hallazgos.tarjeta.titulo')}
        acciones={
          puedeAgregar ? (
            <Boton
              variante="secundario"
              icono={<Plus size={16} />}
              onClick={() => {
                setDialogo({ tipo: 'nuevo' });
              }}
            >
              {t('hallazgos.tarjeta.agregar')}
            </Boton>
          ) : undefined
        }
      >
        <Tabla
          descripcion={t('hallazgos.tarjeta.tabla')}
          columnas={columnas}
          filas={filas}
          clave={(fila) => fila.id}
          vacio={<EstadoVacio titulo={t('hallazgos.tarjeta.vacio')} />}
        />
      </Tarjeta>
      {dialogo?.tipo === 'nuevo' ? (
        <FormularioHallazgo
          informeId={informe.id}
          informeEmitido={informe.estado === 'emitido'}
          alCerrar={cerrar}
        />
      ) : null}
      {dialogo?.tipo === 'editar' ? (
        <FormularioHallazgo
          informeId={informe.id}
          hallazgo={dialogo.hallazgo}
          informeEmitido={informe.estado === 'emitido'}
          alCerrar={cerrar}
        />
      ) : null}
      {dialogo?.tipo === 'eliminar' ? (
        <DialogoTexto
          titulo={t('hallazgos.eliminar.titulo')}
          descripcion={`${dialogo.hallazgo.codigo}. ${t('hallazgos.eliminar.descripcion')}`}
          etiqueta={t('hallazgos.eliminar.motivo')}
          textoAccion={t('hallazgos.eliminar.confirmar')}
          alCerrar={cerrar}
          alEnviar={async (motivo) => {
            await ejecutar(
              { metodo: 'DELETE', ruta: `/${dialogo.hallazgo.id}`, cuerpo: { motivo } },
              t('hallazgos.eliminar.hecho'),
            );
          }}
        />
      ) : null}
    </>
  );
}
