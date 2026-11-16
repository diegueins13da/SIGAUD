import {
  ESTADOS_HALLAZGO_CERRADO,
  RIESGOS_HALLAZGO,
  diasEntre,
  type EstadoHallazgo,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import { cumplimientoDeFechas } from './indicadores.js';

/**
 * Vista de hallazgos del dashboard (H2 a H7): cuánto tardan las áreas en responder y en cerrar, quién cumple sus
 * compromisos, quién reprograma, qué reincide y dónde se concentra lo abierto. Función pura: cada cifra sale de
 * fechas que ya se guardan, con su cantidad de casos a la vista, y cada frase de una regla explícita con el dato que
 * la sustenta. Con pocos casos la cifra se muestra pero se marca como insuficiente: una mediana de dos hallazgos no
 * es una tendencia.
 */

/** Casos mínimos para que una cifra por área o por riesgo se considere una muestra. */
export const MINIMO_DE_CASOS = 3;

export interface HallazgoDeLaVista {
  readonly id: string;
  readonly estado: EstadoHallazgo;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  /** `AAAA-MM-DD` de la emisión del informe. */
  readonly emitidoEl: string;
  /** Día de la primera respuesta del área (plan, discrepancia o riesgo propuesto); `null` si aún no responde. */
  readonly respondidoEl: string | null;
  readonly fechaCompromiso: string | null;
  readonly fechaCompromisoOriginal: string | null;
  readonly cerradoEl: string | null;
  readonly reprogramaciones: number;
  readonly esReincidencia: boolean;
}

export interface ParametrosDeLaVista {
  readonly hoy: string;
  /** Días para responder tras la emisión (regla `sin_plan_despues_de`). */
  readonly diasParaResponder: number;
  /** Plazo máximo para cerrar según el riesgo, de la configuración. */
  readonly plazoDeCierre: Readonly<Record<RiesgoHallazgo, number>>;
  /** Meta del indicador «cumplimiento de fechas»; `null` si no está activo. */
  readonly metaCumplimiento: number | null;
}

export interface VistaDeHallazgos {
  readonly respuesta: {
    nombre: string;
    casos: number;
    medianaDias: number;
    suficiente: boolean;
    fueraDeMeta: boolean;
  }[];
  readonly cierre: {
    riesgo: RiesgoHallazgo;
    casos: number;
    medianaDias: number | null;
    plazoMaximo: number;
    fueraDelPlazo: number;
    suficiente: boolean;
  }[];
  readonly cumplimiento: {
    clave: string;
    nombre: string;
    riesgo: RiesgoHallazgo | null;
    exigibles: number;
    cumplen: number;
    porcentaje: number | null;
    suficiente: boolean;
  }[];
  readonly reprogramaciones: {
    nombre: string;
    emitidos: number;
    reprogramados: number;
    veces: number;
    mayorCorrimientoDias: number;
  }[];
  readonly reincidencia: { reincidentes: number; total: number };
  readonly concentracion: {
    nombre: string;
    alto: number;
    medio: number;
    bajo: number;
    total: number;
  }[];
  readonly conclusiones: string[];
}

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

/** Mediana entera de una lista no vacía. */
export function mediana(valores: readonly number[]): number {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  const valor =
    orden.length % 2 === 1
      ? (orden.at(medio) ?? 0)
      : ((orden[medio - 1] ?? 0) + (orden.at(medio) ?? 0)) / 2;
  return Math.round(valor);
}

const plural = (n: number, singular: string, plural: string): string =>
  `${String(n)} ${n === 1 ? singular : plural}`;

const aNombres = (nombres: readonly string[]): string => nombres.join(', ');

export function armarVistaDeHallazgos(
  hallazgos: readonly HallazgoDeLaVista[],
  parametros: ParametrosDeLaVista,
): VistaDeHallazgos {
  const { hoy } = parametros;
  const areas = [...new Set(hallazgos.map((fila) => fila.area))].sort((a, b) => a.localeCompare(b));

  // ───── H2 · Tiempo de respuesta por área ─────
  const respuesta = areas
    .map((nombre) => {
      const dias = hallazgos
        .filter((fila) => fila.area === nombre && fila.respondidoEl !== null)
        .map((fila) => Math.max(0, diasEntre(fila.emitidoEl, fila.respondidoEl ?? fila.emitidoEl)));
      const medianaDias = dias.length === 0 ? 0 : mediana(dias);
      return {
        nombre,
        casos: dias.length,
        medianaDias,
        suficiente: dias.length >= MINIMO_DE_CASOS,
        fueraDeMeta: dias.length > 0 && medianaDias > parametros.diasParaResponder,
      };
    })
    .filter((fila) => fila.casos > 0)
    .sort((a, b) => b.medianaDias - a.medianaDias || a.nombre.localeCompare(b.nombre));

  // ───── H3 · Tiempo de cierre por riesgo ─────
  const cierre = RIESGOS_HALLAZGO.map((riesgo) => {
    const { alto, medio, bajo } = parametros.plazoDeCierre;
    const plazoMaximo = riesgo === 'alto' ? alto : riesgo === 'medio' ? medio : bajo;
    const dias = hallazgos
      .filter((fila) => fila.riesgo === riesgo && fila.estado === 'completado' && fila.cerradoEl)
      .map((fila) => Math.max(0, diasEntre(fila.emitidoEl, fila.cerradoEl ?? fila.emitidoEl)));
    return {
      riesgo,
      casos: dias.length,
      medianaDias: dias.length === 0 ? null : mediana(dias),
      plazoMaximo,
      fueraDelPlazo: dias.filter((valor) => valor > plazoMaximo).length,
      suficiente: dias.length >= MINIMO_DE_CASOS,
    };
  });

  // ───── H4 · Compromisos cumplidos por área y por riesgo ─────
  const paraCumplimiento = (filas: readonly HallazgoDeLaVista[]) =>
    cumplimientoDeFechas(
      filas.map((fila) => ({
        estado: fila.estado,
        riesgo: fila.riesgo,
        cargoId: '',
        fechaCompromiso: fila.fechaCompromiso,
        cerradoEl: fila.cerradoEl,
        creadoEl: '',
        enEstadoDesde: null,
      })),
      hoy,
    );
  const grupos: {
    clave: string;
    nombre: string;
    riesgo: RiesgoHallazgo | null;
    filas: HallazgoDeLaVista[];
  }[] = [
    ...areas.map((nombre) => ({
      clave: `area:${nombre}`,
      nombre,
      riesgo: null,
      filas: hallazgos.filter((fila) => fila.area === nombre),
    })),
    ...RIESGOS_HALLAZGO.map((riesgo) => ({
      clave: `riesgo:${riesgo}`,
      nombre: riesgo,
      riesgo,
      filas: hallazgos.filter((fila) => fila.riesgo === riesgo),
    })),
  ];
  const cumplimiento = grupos
    .map((grupo) => {
      const medido = paraCumplimiento(grupo.filas);
      return {
        clave: grupo.clave,
        nombre: grupo.nombre,
        riesgo: grupo.riesgo,
        exigibles: medido.exigibles,
        cumplen: medido.cumplen,
        porcentaje: medido.porcentaje,
        suficiente: medido.exigibles >= MINIMO_DE_CASOS,
      };
    })
    .filter((fila) => fila.exigibles > 0);

  // ───── H5 · Reprogramaciones por área ─────
  const reprogramaciones = areas
    .map((nombre) => {
      const delArea = hallazgos.filter((fila) => fila.area === nombre);
      const movidos = delArea.filter((fila) => fila.reprogramaciones >= 1);
      return {
        nombre,
        emitidos: delArea.length,
        reprogramados: movidos.length,
        veces: movidos.reduce((suma, fila) => suma + fila.reprogramaciones, 0),
        mayorCorrimientoDias: movidos.reduce(
          (mayor, fila) =>
            fila.fechaCompromiso && fila.fechaCompromisoOriginal
              ? Math.max(mayor, diasEntre(fila.fechaCompromisoOriginal, fila.fechaCompromiso))
              : mayor,
          0,
        ),
      };
    })
    .filter((fila) => fila.reprogramados > 0)
    .sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre));

  // ───── H6 · Reincidencia ─────
  const reincidencia = {
    reincidentes: hallazgos.filter((fila) => fila.esReincidencia).length,
    total: hallazgos.length,
  };

  // ───── H7 · Dónde se concentra lo abierto ─────
  const abiertos = hallazgos.filter((fila) => !esCerrado(fila.estado));
  const concentracion = areas
    .map((nombre) => {
      const delArea = abiertos.filter((fila) => fila.area === nombre);
      const contar = (riesgo: RiesgoHallazgo): number =>
        delArea.filter((fila) => fila.riesgo === riesgo).length;
      return {
        nombre,
        alto: contar('alto'),
        medio: contar('medio'),
        bajo: contar('bajo'),
        total: delArea.length,
      };
    })
    .filter((fila) => fila.total > 0)
    .sort((a, b) => b.alto - a.alto || b.total - a.total || a.nombre.localeCompare(b.nombre));

  // ───── Conclusiones: una regla por frase, solo con muestra suficiente ─────
  const conclusiones: string[] = [];
  const lentas = respuesta.filter((fila) => fila.fueraDeMeta && fila.suficiente);
  if (lentas.length > 0) {
    conclusiones.push(
      `${plural(lentas.length, 'área tarda', 'áreas tardan')} más de ${String(parametros.diasParaResponder)} días, en mediana, en responder tras la emisión (${aNombres(lentas.map((fila) => fila.nombre))}).`,
    );
  }
  const tardios = cierre.filter(
    (fila) => fila.suficiente && (fila.medianaDias ?? 0) > fila.plazoMaximo,
  );
  if (tardios.length > 0) {
    conclusiones.push(
      `El cierre de los hallazgos de riesgo ${aNombres(tardios.map((fila) => fila.riesgo))} supera, en mediana, el plazo máximo configurado.`,
    );
  }
  const meta = parametros.metaCumplimiento;
  if (meta !== null) {
    const bajos = cumplimiento.filter(
      (fila) => fila.riesgo === null && fila.suficiente && (fila.porcentaje ?? 100) < meta,
    );
    if (bajos.length > 0) {
      conclusiones.push(
        `${plural(bajos.length, 'área cumple', 'áreas cumplen')} sus fechas compromiso por debajo de la meta de ${String(meta)} % (${aNombres(bajos.map((fila) => fila.nombre))}).`,
      );
    }
  }
  const muchas = reprogramaciones.filter((fila) => fila.veces >= 2);
  if (muchas.length > 0) {
    conclusiones.push(
      `${plural(muchas.length, 'área acumula', 'áreas acumulan')} 2 reprogramaciones o más (${aNombres(muchas.map((fila) => fila.nombre))}).`,
    );
  }
  if (reincidencia.reincidentes > 0) {
    conclusiones.push(
      `${plural(reincidencia.reincidentes, 'hallazgo es', 'hallazgos son')} reincidencia de uno anterior.`,
    );
  }
  if (conclusiones.length === 0 && hallazgos.length > 0) {
    conclusiones.push(
      'No se detectaron desviaciones: ninguna de las reglas del análisis se activó.',
    );
  }

  return {
    respuesta,
    cierre,
    cumplimiento,
    reprogramaciones,
    reincidencia,
    concentracion,
    conclusiones,
  };
}
