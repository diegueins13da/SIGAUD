/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import { DESTINOS_HORAS, type RespuestaCapacidad, type RespuestaPlan } from '@sigaud/shared';
import { type ColumnaTabla, Esqueleto, EstadoVacio, Pildora, Tabla, Tarjeta } from '@sigaud/ui';
import { AlertCircle } from 'lucide-react';
import { useSesionActiva } from '../autenticacion/sesion';
import { CampoGuardable } from '../configuracion/CampoGuardable';
import { t } from '../i18n/textos';
import { useCambioPlan, useCapacidad } from './api';

type Supuestos = RespuestaCapacidad['supuestos'];
type Integrante = RespuestaCapacidad['integrantes'][number];

/** Redondea para mostrar: las horas por persona pueden tener decimales cuando no dividen exacto. */
const horas = (valor: number): string =>
  new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 }).format(valor);
const porcentaje = (fraccion: number): string =>
  new Intl.NumberFormat('es-EC', { style: 'percent', maximumFractionDigits: 1 }).format(fraccion);

/** Pestaña «Recursos» (RF-16): capacidad, uso de las horas y carga por persona frente a la capacidad. */
export function PestanaRecursos({ plan }: { plan: RespuestaPlan }) {
  const consulta = useCapacidad(plan.anio);
  const permisos = useSesionActiva().permisos;
  const editable = plan.estado === 'borrador' && permisos.includes('plan.editar_matriz');

  if (consulta.isPending) return <Esqueleto forma="tabla" etiqueta={t('paar.cargando')} />;
  if (consulta.isError)
    return <EstadoVacio icono={<AlertCircle size={28} />} titulo={t('paar.errorCarga')} />;
  const datos = consulta.data;

  return (
    <div className="configuracion__rejilla">
      <FormularioSupuestos plan={plan} supuestos={datos.supuestos} editable={editable} />
      <CalculoCapacidad datos={datos} />
      <UsoDeHoras datos={datos} />
      <CargaPorPersona plan={plan} datos={datos} editable={editable} />
    </div>
  );
}

const CAMPOS_SUPUESTOS: { clave: keyof Supuestos; etiqueta: string }[] = [
  { clave: 'personas', etiqueta: 'personas' },
  { clave: 'diasLaborables', etiqueta: 'diasLaborables' },
  { clave: 'horasPorDia', etiqueta: 'horasPorDia' },
  { clave: 'horasCapacitacion', etiqueta: 'horasCapacitacion' },
  { clave: 'porcentajeAdministracion', etiqueta: 'porcentajeAdministracion' },
  { clave: 'porcentajeReserva', etiqueta: 'porcentajeReserva' },
];

function FormularioSupuestos({
  plan,
  supuestos,
  editable,
}: {
  plan: RespuestaPlan;
  supuestos: Supuestos;
  editable: boolean;
}) {
  const { ejecutar } = useCambioPlan();
  return (
    <Tarjeta titulo={t('paar.recursos.supuestos')}>
      {editable ? (
        <p className="configuracion__ayuda">{t('paar.recursos.supuestosAyuda')}</p>
      ) : null}
      <div className="configuracion__campos">
        {CAMPOS_SUPUESTOS.map(({ clave, etiqueta }) => (
          <CampoGuardable
            key={`${clave}:${String(supuestos[clave])}:${String(plan.version)}`}
            etiqueta={t(`paar.recursos.${etiqueta}`)}
            type="number"
            min={0}
            disabled={!editable}
            valor={String(supuestos[clave])}
            alGuardar={async (texto) => {
              await ejecutar({
                metodo: 'PATCH',
                ruta: `/${String(plan.anio)}`,
                cuerpo: {
                  version: plan.version,
                  capacidad: { ...supuestos, [clave]: Number(texto) },
                },
              });
            }}
          />
        ))}
      </div>
    </Tarjeta>
  );
}

function CalculoCapacidad({ datos }: { datos: RespuestaCapacidad }) {
  const filas: [string, number, boolean][] = [
    [t('paar.recursos.bruta'), datos.calculada.bruta, false],
    [t('paar.recursos.capacitacion'), -datos.calculada.capacitacion, false],
    [t('paar.recursos.administracion'), -datos.calculada.administracion, false],
    [t('paar.recursos.reserva'), -datos.calculada.reserva, false],
    [t('paar.recursos.disponibles'), datos.calculada.disponibles, true],
  ];
  return (
    <Tarjeta titulo={t('paar.recursos.calculo')}>
      <dl className="paar__datos">
        {filas.map(([etiqueta, valor, total]) => (
          <div key={etiqueta}>
            <dt>{etiqueta}</dt>
            <dd>{total ? <strong>{horas(valor)}</strong> : horas(valor)}</dd>
          </div>
        ))}
      </dl>
      <p className="configuracion__ayuda">{t('paar.recursos.redondeo')}</p>
    </Tarjeta>
  );
}

function UsoDeHoras({ datos }: { datos: RespuestaCapacidad }) {
  const filas = DESTINOS_HORAS.flatMap((destino) => {
    const uso = datos.uso.find((candidato) => candidato.destino === destino);
    // Los destinos sin horas (por ejemplo, las solicitudes de la dirección) no ocupan espacio hasta que existan.
    return uso &&
      (uso.horas > 0 ||
        destino === 'basada_en_riesgo' ||
        destino === 'normativa' ||
        destino === 'seguimiento' ||
        destino === 'informes')
      ? [uso]
      : [];
  });
  const columnas: ColumnaTabla<(typeof filas)[number]>[] = [
    {
      clave: 'destino',
      titulo: t('paar.recursos.destino'),
      celda: (fila) => t(`paar.recursos.destinos.${fila.destino}`),
    },
    {
      clave: 'horas',
      titulo: t('paar.recursos.horas'),
      alineacion: 'derecha',
      celda: (fila) => horas(fila.horas),
    },
    {
      clave: 'porcentaje',
      titulo: t('paar.recursos.porcentaje'),
      alineacion: 'derecha',
      celda: (fila) => porcentaje(fila.fraccionDisponible),
    },
  ];
  return (
    <Tarjeta titulo={t('paar.recursos.uso')}>
      <Tabla
        descripcion={t('paar.recursos.usoTabla')}
        columnas={columnas}
        filas={filas}
        clave={(fila) => fila.destino}
      />
      <dl className="paar__datos">
        <div>
          <dt>{t('paar.recursos.total')}</dt>
          <dd>
            <strong>{horas(datos.totalAsignado)}</strong>
          </dd>
        </div>
        <div>
          <dt>{t('paar.recursos.diferenciaDisponibles')}</dt>
          <dd>{horas(datos.diferenciaConDisponibles)}</dd>
        </div>
      </dl>
    </Tarjeta>
  );
}

function CargaPorPersona({
  plan,
  datos,
  editable,
}: {
  plan: RespuestaPlan;
  datos: RespuestaCapacidad;
  editable: boolean;
}) {
  const { ejecutar } = useCambioPlan();

  /** Guarda las horas de todas las personas con el cambio de una sola (el servicio actualiza lo que difiere). */
  async function guardar(
    integrante: Integrante,
    campo: 'horasSeguimiento' | 'horasInformes',
    texto: string,
  ): Promise<void> {
    const filas = datos.integrantes.map((persona) => ({
      integranteId: persona.id,
      horasSeguimiento: persona.horasSeguimiento,
      horasInformes: persona.horasInformes,
      ...(persona.id === integrante.id ? { [campo]: Number(texto) } : {}),
    }));
    await ejecutar({
      metodo: 'PUT',
      ruta: `/${String(plan.anio)}/horas-adicionales`,
      cuerpo: filas,
    });
  }

  const editor = (integrante: Integrante, campo: 'horasSeguimiento' | 'horasInformes') =>
    editable ? (
      <CampoGuardable
        key={`${integrante.id}:${campo}:${String(integrante[campo])}`}
        etiqueta={t(
          campo === 'horasSeguimiento'
            ? 'paar.recursos.horasSeguimiento'
            : 'paar.recursos.horasInformes',
          { codigo: integrante.codigo },
        )}
        type="number"
        min={0}
        etiquetaOculta
        valor={String(integrante[campo])}
        alGuardar={(texto) => guardar(integrante, campo, texto)}
      />
    ) : (
      horas(integrante[campo])
    );

  const columnas: ColumnaTabla<Integrante>[] = [
    {
      clave: 'persona',
      titulo: t('paar.recursos.persona'),
      celda: (fila) => <strong>{`${fila.nombre} (${fila.codigo})`}</strong>,
    },
    {
      clave: 'riesgo',
      titulo: t('paar.recursos.destinos.basada_en_riesgo'),
      alineacion: 'derecha',
      celda: (fila) => horas(fila.porDestino.basada_en_riesgo),
    },
    {
      clave: 'normativa',
      titulo: t('paar.recursos.destinos.normativa'),
      alineacion: 'derecha',
      celda: (fila) =>
        horas(
          fila.porDestino.normativa +
            fila.porDestino.continua +
            fila.porDestino.solicitud_direccion,
        ),
    },
    {
      clave: 'seguimiento',
      titulo: t('paar.recursos.destinos.seguimiento'),
      alineacion: 'derecha',
      celda: (fila) => editor(fila, 'horasSeguimiento'),
    },
    {
      clave: 'informes',
      titulo: t('paar.recursos.destinos.informes'),
      alineacion: 'derecha',
      celda: (fila) => editor(fila, 'horasInformes'),
    },
    {
      clave: 'total',
      titulo: t('paar.recursos.total'),
      alineacion: 'derecha',
      celda: (fila) => <strong>{horas(fila.total)}</strong>,
    },
    {
      clave: 'capacidad',
      titulo: t('paar.recursos.capacidad'),
      alineacion: 'derecha',
      celda: (fila) => horas(fila.capacidad),
    },
    {
      clave: 'diferencia',
      titulo: t('paar.recursos.diferencia'),
      alineacion: 'derecha',
      celda: (fila) => (
        <Pildora tono={fila.diferencia > 0 ? 'por_vencer' : 'completado'}>
          {`${fila.diferencia > 0 ? '+' : ''}${horas(fila.diferencia)} · ${fila.diferencia > 0 ? t('paar.recursos.sobrecarga') : t('paar.recursos.dentro')}`}
        </Pildora>
      ),
    },
  ];

  return (
    <Tarjeta titulo={t('paar.recursos.carga')}>
      <p className="configuracion__ayuda">{t('paar.recursos.cargaDescripcion')}</p>
      <Tabla
        descripcion={t('paar.recursos.cargaTabla')}
        columnas={columnas}
        filas={datos.integrantes}
        clave={(fila) => fila.id}
      />
    </Tarjeta>
  );
}
