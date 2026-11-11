/* eslint-disable security/detect-object-injection -- las claves son los destinos fijos de `DESTINOS_HORAS`, nunca datos externos */
/**
 * Capacidad y carga de horas del PAAR (RF-16). Reproduce el cálculo de la hoja «Recursos» y
 * «Carga por persona» del Excel de la cooperativa de demostración: lo usan la API, para entregar los
 * números, y la interfaz, para mostrarlos mientras se editan los supuestos. Son funciones puras.
 */

export interface SupuestosCapacidad {
  readonly personas: number;
  readonly diasLaborables: number;
  readonly horasPorDia: number;
  /** Horas de capacitación **por persona** al año. */
  readonly horasCapacitacion: number;
  readonly porcentajeAdministracion: number;
  readonly porcentajeReserva: number;
}

export interface CapacidadCalculada {
  /** personas × días laborables × horas por día. */
  readonly bruta: number;
  /** personas × horas de capacitación. */
  readonly capacitacion: number;
  /** % de administración sobre la capacidad bruta, redondeado a la decena (como el Excel). */
  readonly administracion: number;
  /** % de reserva sobre la capacidad bruta, redondeado a la decena (como el Excel). */
  readonly reserva: number;
  readonly disponibles: number;
  /** Horas disponibles que le tocan a cada persona. */
  readonly porPersona: number;
}

/**
 * Redondea a la decena más cercana, con los empates hacia el número de mayor valor absoluto: lo mismo
 * que `REDONDEAR(x; -1)` del Excel. El Excel de ejemplo redondea así las horas de administración y de
 * reserva (748,8 → 750), lo que da 5 668 horas disponibles y no 5 670. Se iguala al Excel por decisión
 * del responsable del producto (ADR-029).
 */
export function redondearADecena(valor: number): number {
  const redondeado = Math.round(Math.abs(valor) / 10) * 10;
  return valor < 0 ? -redondeado : redondeado;
}

/** Los porcentajes se aplican sobre la capacidad bruta; se calcula en enteros para no acumular error de coma flotante. */
export function calcularCapacidad(supuestos: SupuestosCapacidad): CapacidadCalculada {
  const bruta = supuestos.personas * supuestos.diasLaborables * supuestos.horasPorDia;
  const capacitacion = supuestos.personas * supuestos.horasCapacitacion;
  const administracion = redondearADecena((bruta * supuestos.porcentajeAdministracion) / 100);
  const reserva = redondearADecena((bruta * supuestos.porcentajeReserva) / 100);
  const disponibles = bruta - capacitacion - administracion - reserva;
  return {
    bruta,
    capacitacion,
    administracion,
    reserva,
    disponibles,
    porPersona: supuestos.personas > 0 ? disponibles / supuestos.personas : 0,
  };
}

/** Los destinos en que se reparten las horas disponibles: los cuatro tipos de trabajo y las dos bolsas fijas. */
export const DESTINOS_HORAS = [
  'basada_en_riesgo',
  'normativa',
  'continua',
  'solicitud_direccion',
  'seguimiento',
  'informes',
] as const;
export type DestinoHoras = (typeof DESTINOS_HORAS)[number];

export interface HorasDeActividad {
  readonly integranteId: string;
  /** Tipo de la actividad (`basada_en_riesgo`, `normativa`, `continua` o `solicitud_direccion`). */
  readonly tipoActividad: string;
  readonly horas: number;
}

export interface HorasAdicionalesIntegrante {
  readonly integranteId: string;
  readonly seguimiento: number;
  readonly informes: number;
}

export interface IntegranteParaCarga {
  readonly id: string;
  readonly codigo: string;
  readonly nombre: string;
}

export type HorasPorDestino = Readonly<Record<DestinoHoras, number>>;

export interface CargaDeIntegrante extends IntegranteParaCarga {
  readonly porDestino: HorasPorDestino;
  readonly total: number;
  /** Horas disponibles por persona. */
  readonly capacidad: number;
  /** Total − capacidad: positivo = sobrecarga. */
  readonly diferencia: number;
}

export interface UsoDeDestino {
  readonly destino: DestinoHoras;
  readonly horas: number;
  /** Fracción (0 a 1) de las horas disponibles; 0 si no hay horas disponibles. */
  readonly fraccionDisponible: number;
}

export interface CargaDelPlan {
  readonly integrantes: CargaDeIntegrante[];
  readonly uso: UsoDeDestino[];
  readonly totalAsignado: number;
  /** Disponibles − asignado: debe tender a 0 (positivo = sobran horas). */
  readonly diferenciaConDisponibles: number;
}

function esDestinoDeActividad(tipo: string): tipo is DestinoHoras {
  return (
    (DESTINOS_HORAS as readonly string[]).includes(tipo) &&
    tipo !== 'seguimiento' &&
    tipo !== 'informes'
  );
}

function destinosEnCero(): Record<DestinoHoras, number> {
  return {
    basada_en_riesgo: 0,
    normativa: 0,
    continua: 0,
    solicitud_direccion: 0,
    seguimiento: 0,
    informes: 0,
  };
}

/**
 * Reparte las horas por persona y por destino y las compara con la capacidad (hoja «Carga por
 * persona»). Las horas de un integrante que no está en la lista se ignoran: la API incluye a todo
 * integrante activo y a quien tenga horas.
 */
export function calcularCarga(
  capacidad: CapacidadCalculada,
  integrantes: readonly IntegranteParaCarga[],
  horasActividades: readonly HorasDeActividad[],
  horasAdicionales: readonly HorasAdicionalesIntegrante[],
): CargaDelPlan {
  const filas = integrantes.map((integrante) => {
    const porDestino = destinosEnCero();
    for (const horas of horasActividades) {
      if (horas.integranteId === integrante.id && esDestinoDeActividad(horas.tipoActividad)) {
        porDestino[horas.tipoActividad] += horas.horas;
      }
    }
    for (const adicional of horasAdicionales) {
      if (adicional.integranteId === integrante.id) {
        porDestino.seguimiento += adicional.seguimiento;
        porDestino.informes += adicional.informes;
      }
    }
    const total = DESTINOS_HORAS.reduce((suma, destino) => suma + porDestino[destino], 0);
    return {
      ...integrante,
      porDestino,
      total,
      capacidad: capacidad.porPersona,
      diferencia: total - capacidad.porPersona,
    } satisfies CargaDeIntegrante;
  });

  const uso = DESTINOS_HORAS.map((destino): UsoDeDestino => {
    const horas = filas.reduce((suma, fila) => suma + fila.porDestino[destino], 0);
    return {
      destino,
      horas,
      fraccionDisponible: capacidad.disponibles > 0 ? horas / capacidad.disponibles : 0,
    };
  });
  const totalAsignado = uso.reduce((suma, destino) => suma + destino.horas, 0);
  return {
    integrantes: filas,
    uso,
    totalAsignado,
    diferenciaConDisponibles: capacidad.disponibles - totalAsignado,
  };
}
