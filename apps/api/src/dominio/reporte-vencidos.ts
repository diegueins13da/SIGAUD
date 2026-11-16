import {
  ESTADOS_HALLAZGO_CERRADO,
  diasEntre,
  type RiesgoHallazgo,
  type TramoAntiguedad,
} from '@sigaud/shared';
import {
  analizarInforme,
  type FilaDeHallazgo,
  type HallazgoDelReporte,
} from './reporte-informe.js';
import { tramoDeAntiguedad } from './tablero.js';

/**
 * Reporte de vencidos y escalamiento (R4): sobre qué está atrasado, a quién le toca actuar según los niveles de la
 * regla de alertas y qué conviene hacer. Como el reporte por informe, es una función pura: cada frase la produce una
 * regla explícita sobre las cifras y cita los códigos que la sustentan; si la regla no se cumple, la frase no aparece.
 */

/** A partir de cuántos días de atraso el caso se informa al órgano aprobador. Valor por defecto a confirmar (Q-13). */
export const DIAS_PARA_INFORMAR_AL_ORGANO = 90;
/** Reprogramaciones desde las que el caso se considera de tercer nivel. */
const REPROGRAMACIONES_DE_TERCER_NIVEL = 3;
/** Un área concentra los vencidos con este porcentaje o más, y con al menos `MINIMO_PARA_CONCENTRACION` casos. */
const PORCENTAJE_DE_CONCENTRACION = 40;
const MINIMO_PARA_CONCENTRACION = 3;

export interface HallazgoDeVencidos extends HallazgoDelReporte {
  /** Código del informe del que sale el hallazgo. */
  readonly informe: string;
}

export interface VerificacionVencida {
  readonly hallazgo: string;
  readonly informe: string;
  readonly area: string;
  /** `AAAA-MM-DD`. */
  readonly venceEl: string;
}

export interface ParametrosDeVencidos {
  readonly hoy: string;
  /** Días de la alerta «por vencer» (también el umbral de una decisión estancada). */
  readonly diasPorVencer: number;
  /** Regla `escalamiento_vencido`: a cuántos días de atraso se escala y a quién (nombres de rol). */
  readonly escalamiento: { readonly dias: number; readonly destinatarios: readonly string[] };
  /** Nombre del órgano aprobador de la cooperativa. */
  readonly organo: string;
}

export type NivelDeEscalamiento = 'area' | 'escalar' | 'organo';

export interface FilaVencida {
  readonly id: string;
  readonly codigo: string;
  readonly informe: string;
  readonly titulo: string;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  readonly diasVencido: number;
  readonly tramo: TramoAntiguedad;
  readonly reprogramaciones: number;
  readonly fechaCompromiso: string;
  readonly nivel: NivelDeEscalamiento;
  /** Quién debe actuar según el nivel. */
  readonly responsable: string;
  /** La siguiente acción, fija por nivel. */
  readonly accion: string;
}

export interface FilaEnEspera {
  readonly id: string;
  readonly codigo: string;
  readonly informe: string;
  readonly area: string;
  readonly estado: FilaDeHallazgo['estado'];
  readonly dias: number;
}

export interface AnalisisDeVencidos {
  readonly indicadores: {
    readonly abiertos: number;
    readonly vencidos: number;
    readonly enEscalamiento: number;
    readonly alOrgano: number;
    readonly riesgoAlto: number;
    readonly reprogramadosTercerNivel: number;
    readonly verificacionesVencidas: number;
    readonly decisionesEstancadas: number;
  };
  readonly umbrales: { readonly escalamientoDias: number; readonly organoDias: number };
  readonly tramos: { tramo: TramoAntiguedad; cantidad: number }[];
  readonly porArea: {
    nombre: string;
    vencidos: number;
    abiertos: number;
    masAntiguoDias: number;
  }[];
  readonly vencidos: FilaVencida[];
  readonly verificaciones: (VerificacionVencida & { diasVencida: number })[];
  readonly enEspera: FilaEnEspera[];
  readonly resumen: string[];
  readonly conclusiones: string[];
  readonly recomendaciones: string[];
}

const TRAMOS: readonly TramoAntiguedad[] = ['1_30', '31_60', '61_90', 'mas_90'];

const plural = (cantidad: number, singular: string, plural: string): string =>
  `${String(cantidad)} ${cantidad === 1 ? singular : plural}`;

const listar = (codigos: readonly string[], maximo = 6): string => {
  const mostrados = codigos.slice(0, maximo);
  const resto = codigos.length - mostrados.length;
  return resto > 0 ? `${mostrados.join(', ')} y ${String(resto)} más` : mostrados.join(', ');
};

const unir = (nombres: readonly string[]): string =>
  nombres.length <= 1
    ? (nombres[0] ?? '')
    : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1] ?? ''}`;

export function analizarVencidos(
  hallazgos: readonly HallazgoDeVencidos[],
  verificaciones: readonly VerificacionVencida[],
  parametros: ParametrosDeVencidos,
): AnalisisDeVencidos {
  const { hoy, diasPorVencer, escalamiento, organo } = parametros;
  const informeDe = new Map(hallazgos.map((fila) => [fila.id, fila.informe]));
  const base = analizarInforme(hallazgos, { hoy, diasPorVencer, meta: null });

  const nivelDe = (dias: number): NivelDeEscalamiento =>
    dias >= DIAS_PARA_INFORMAR_AL_ORGANO
      ? 'organo'
      : dias >= escalamiento.dias
        ? 'escalar'
        : 'area';

  const vencidos: FilaVencida[] = base.hallazgos
    .filter((fila) => fila.alerta === 'vencido' && fila.diasVencido !== null)
    .map((fila): FilaVencida => {
      const dias = fila.diasVencido ?? 0;
      const nivel = nivelDe(dias);
      return {
        id: fila.id,
        codigo: fila.codigo,
        informe: informeDe.get(fila.id) ?? '',
        titulo: fila.titulo,
        riesgo: fila.riesgo,
        area: fila.area,
        diasVencido: dias,
        tramo: tramoDeAntiguedad(dias),
        reprogramaciones: fila.reprogramaciones,
        fechaCompromiso: fila.fechaCompromiso ?? '',
        nivel,
        responsable:
          nivel === 'area'
            ? fila.area
            : nivel === 'escalar'
              ? unir(escalamiento.destinatarios)
              : organo,
        accion:
          nivel === 'area'
            ? 'Regularizar el compromiso o pedir una reprogramación.'
            : nivel === 'escalar'
              ? `Escalar el caso a ${unir(escalamiento.destinatarios)}.`
              : `Informar el caso al ${organo}.`,
      };
    })
    .sort((a, b) => b.diasVencido - a.diasVencido || a.codigo.localeCompare(b.codigo));

  const abiertas = base.hallazgos.filter(
    (fila) => !(ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(fila.estado),
  );
  const enEscalamiento = vencidos.filter((fila) => fila.nivel !== 'area');
  const alOrgano = vencidos.filter((fila) => fila.nivel === 'organo');
  const altos = vencidos.filter((fila) => fila.riesgo === 'alto');
  const tercerNivel = vencidos.filter(
    (fila) => fila.reprogramaciones >= REPROGRAMACIONES_DE_TERCER_NIVEL,
  );

  const verificacionesVencidas = verificaciones
    .map((fila) => ({ ...fila, diasVencida: diasEntre(fila.venceEl, hoy) }))
    .filter((fila) => fila.diasVencida > 0)
    .sort((a, b) => b.diasVencida - a.diasVencida || a.hallazgo.localeCompare(b.hallazgo));

  const enEspera: FilaEnEspera[] = base.hallazgos
    .filter((fila) => fila.diasEnDecision !== null && fila.diasEnDecision >= diasPorVencer)
    .map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      informe: informeDe.get(fila.id) ?? '',
      area: fila.area,
      estado: fila.estado,
      dias: fila.diasEnDecision ?? 0,
    }))
    .sort((a, b) => b.dias - a.dias || a.codigo.localeCompare(b.codigo));

  const tramos = TRAMOS.map((tramo) => ({
    tramo,
    cantidad: vencidos.filter((fila) => fila.tramo === tramo).length,
  }));
  const porArea = [...new Set(base.hallazgos.map((fila) => fila.area))]
    .map((nombre) => {
      const delArea = vencidos.filter((fila) => fila.area === nombre);
      return {
        nombre,
        vencidos: delArea.length,
        abiertos: abiertas.filter((fila) => fila.area === nombre).length,
        masAntiguoDias: delArea.reduce((mayor, fila) => Math.max(mayor, fila.diasVencido), 0),
      };
    })
    .filter((fila) => fila.vencidos > 0)
    .sort((a, b) => b.vencidos - a.vencidos || a.nombre.localeCompare(b.nombre));

  // ───── Resumen y conclusiones: una regla por frase ─────
  const resumen: string[] = [];
  const conclusiones: string[] = [];
  const recomendaciones: string[] = [];

  if (vencidos.length === 0) {
    resumen.push('No hay hallazgos vencidos.');
  } else {
    const primero = vencidos[0];
    resumen.push(
      `${plural(vencidos.length, 'hallazgo está vencido', 'hallazgos están vencidos')} de ${plural(abiertas.length, 'abierto', 'abiertos')}; el más atrasado (${primero?.codigo ?? ''}) lleva ${String(primero?.diasVencido ?? 0)} días.`,
    );
  }
  if (verificacionesVencidas.length > 0) {
    resumen.push(
      `${plural(verificacionesVencidas.length, 'verificación posterior está vencida', 'verificaciones posteriores están vencidas')}; la más atrasada lleva ${String(verificacionesVencidas[0]?.diasVencida ?? 0)} días.`,
    );
  }

  if (altos.length > 0) {
    conclusiones.push(
      `${plural(altos.length, 'hallazgo de riesgo alto está vencido', 'hallazgos de riesgo alto están vencidos')} (${listar(altos.map((fila) => fila.codigo))}).`,
    );
    recomendaciones.push(
      'Tratar primero los vencidos de riesgo alto: pedir al área una fecha firme o escalar el caso.',
    );
  }
  if (alOrgano.length > 0) {
    conclusiones.push(
      `${plural(alOrgano.length, 'hallazgo lleva', 'hallazgos llevan')} ${String(DIAS_PARA_INFORMAR_AL_ORGANO)} días o más vencidos (${listar(alOrgano.map((fila) => fila.codigo))}): corresponde informar al ${organo}.`,
    );
    recomendaciones.push(
      `Incluir ${alOrgano.length === 1 ? 'el caso' : 'los casos'} ${listar(alOrgano.map((fila) => fila.codigo))} en lo que se informa al ${organo}.`,
    );
  }
  const soloEscalar = vencidos.filter((fila) => fila.nivel === 'escalar');
  if (soloEscalar.length > 0) {
    conclusiones.push(
      `${plural(soloEscalar.length, 'hallazgo supera', 'hallazgos superan')} los ${String(escalamiento.dias)} días de atraso de la regla de escalamiento (${listar(soloEscalar.map((fila) => fila.codigo))}).`,
    );
    recomendaciones.push(
      `Escalar ${soloEscalar.length === 1 ? 'el caso' : 'los casos'} ${listar(soloEscalar.map((fila) => fila.codigo))} a ${unir(escalamiento.destinatarios)}.`,
    );
  }
  const mayor = porArea[0];
  if (
    mayor &&
    mayor.vencidos >= MINIMO_PARA_CONCENTRACION &&
    (mayor.vencidos / vencidos.length) * 100 >= PORCENTAJE_DE_CONCENTRACION
  ) {
    conclusiones.push(
      `${mayor.nombre} concentra ${String(mayor.vencidos)} de los ${String(vencidos.length)} hallazgos vencidos.`,
    );
    recomendaciones.push(
      `Reunirse con ${mayor.nombre} para acordar un plan de regularización de sus ${String(mayor.vencidos)} hallazgos vencidos.`,
    );
  }
  if (tercerNivel.length > 0) {
    conclusiones.push(
      `${plural(tercerNivel.length, 'hallazgo vencido ya fue reprogramado', 'hallazgos vencidos ya fueron reprogramados')} ${String(REPROGRAMACIONES_DE_TERCER_NIVEL)} veces o más (${listar(tercerNivel.map((fila) => fila.codigo))}).`,
    );
    recomendaciones.push(
      'Revisar con el área si el compromiso es viable antes de aceptar otra reprogramación.',
    );
  }
  if (verificacionesVencidas.length > 0) {
    conclusiones.push(
      `${plural(verificacionesVencidas.length, 'verificación posterior sigue sin resultado', 'verificaciones posteriores siguen sin resultado')} después de su fecha (${listar(verificacionesVencidas.map((fila) => fila.hallazgo))}).`,
    );
    recomendaciones.push('Programar la visita de verificación de los casos con la fecha vencida.');
  }
  if (enEspera.length > 0) {
    conclusiones.push(
      `${plural(enEspera.length, 'hallazgo lleva', 'hallazgos llevan')} ${String(diasPorVencer)} días o más esperando una decisión interna (${listar(enEspera.map((fila) => fila.codigo))}); mientras nadie decide, no corre ningún plazo.`,
    );
    recomendaciones.push(
      `Resolver las decisiones pendientes de ${listar(enEspera.map((fila) => fila.codigo))}: la espera más larga es de ${String(enEspera[0]?.dias ?? 0)} días.`,
    );
  }
  if (conclusiones.length === 0) {
    conclusiones.push(
      'No se detectaron desviaciones: ninguna de las reglas del análisis se activó.',
    );
  }

  return {
    indicadores: {
      abiertos: abiertas.length,
      vencidos: vencidos.length,
      enEscalamiento: enEscalamiento.length,
      alOrgano: alOrgano.length,
      riesgoAlto: altos.length,
      reprogramadosTercerNivel: tercerNivel.length,
      verificacionesVencidas: verificacionesVencidas.length,
      decisionesEstancadas: enEspera.length,
    },
    umbrales: { escalamientoDias: escalamiento.dias, organoDias: DIAS_PARA_INFORMAR_AL_ORGANO },
    tramos,
    porArea,
    vencidos,
    verificaciones: verificacionesVencidas,
    enEspera,
    resumen,
    conclusiones,
    recomendaciones,
  };
}
