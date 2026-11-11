import type { EstadoInforme, RequisitoDeEmision } from '@sigaud/shared';

/**
 * Ciclo de vida de un informe de auditoría (02 §4.3, F-04, RF-31 a RF-36):
 *
 *   Informe de un Auditor:   borrador / devuelto ──enviar──▶ en_revision ──emitir──▶ emitido
 *                                              ◀──retirar────┤ ◀──devolver──┘
 *   Informe de la Jefatura:  borrador ──emitir──▶ emitido   (no hay un revisor superior; SoD-5)
 *   emitido ──revertir──▶ borrador   (solo si ningún responsable actuó; RF-36)
 *
 * Son funciones puras que devuelven el motivo del rechazo; el caso de uso decide cómo responder.
 */

export type RechazoInforme =
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoInforme }
  /** El informe de la Jefatura no pasa por revisión: se emite directamente. */
  | { codigo: 'SIN_REVISION' }
  /** Quien lo prepara no lo revisa ni lo emite (SoD-5). */
  | { codigo: 'VIOLACION_SEGREGACION' }
  | { codigo: 'INFORME_NO_LISTO'; faltantes: readonly RequisitoDeEmision[] }
  /** Algún responsable ya registró plan o avance: la emisión no se puede revertir. */
  | { codigo: 'INFORME_CON_ACTIVIDAD' };

export type ResultadoInforme =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoInforme };

const PERMITIDO: ResultadoInforme = { permitido: true };
const rechazar = (rechazo: RechazoInforme): ResultadoInforme => ({ permitido: false, rechazo });

const desdeEstados = (
  estadoActual: EstadoInforme,
  validos: readonly EstadoInforme[],
): ResultadoInforme =>
  validos.includes(estadoActual)
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual });

/** Un informe se edita, se elimina y se le cargan papeles mientras es borrador o está devuelto. */
export function puedeModificarse(estado: EstadoInforme): ResultadoInforme {
  return desdeEstados(estado, ['borrador', 'devuelto']);
}

export function puedeEnviarseARevision(
  estado: EstadoInforme,
  duenoEsJefatura: boolean,
): ResultadoInforme {
  if (duenoEsJefatura) return rechazar({ codigo: 'SIN_REVISION' });
  return desdeEstados(estado, ['borrador', 'devuelto']);
}

export function puedeRetirarse(estado: EstadoInforme): ResultadoInforme {
  return desdeEstados(estado, ['en_revision']);
}

/** Quien revisa no es quien preparó el informe. */
export function puedeDevolverse(estado: EstadoInforme, actorEsDueno: boolean): ResultadoInforme {
  const base = desdeEstados(estado, ['en_revision']);
  if (!base.permitido) return base;
  return actorEsDueno ? rechazar({ codigo: 'VIOLACION_SEGREGACION' }) : PERMITIDO;
}

export interface DatosPreparacion {
  readonly papelesTotal: number;
  readonly papelesRevisados: number;
  readonly reunionRegistrada: boolean;
}

/** Lo que falta para emitir (RF-34): todos los papeles con visto bueno y la reunión de cierre. */
export function faltantesParaEmitir(datos: DatosPreparacion): RequisitoDeEmision[] {
  const faltantes: RequisitoDeEmision[] = [];
  if (datos.papelesRevisados < datos.papelesTotal) faltantes.push('papeles');
  if (!datos.reunionRegistrada) faltantes.push('reunion_cierre');
  return faltantes;
}

export interface DatosEmision {
  readonly estado: EstadoInforme;
  readonly duenoEsJefatura: boolean;
  readonly actorEsDueno: boolean;
  readonly preparacion: DatosPreparacion;
}

export function puedeEmitirse(datos: DatosEmision): ResultadoInforme {
  // El informe de la Jefatura se emite desde borrador; el de un Auditor, solo después de la revisión.
  const base = desdeEstados(datos.estado, datos.duenoEsJefatura ? ['borrador'] : ['en_revision']);
  if (!base.permitido) return base;
  if (!datos.duenoEsJefatura && datos.actorEsDueno) {
    return rechazar({ codigo: 'VIOLACION_SEGREGACION' });
  }
  const faltantes = faltantesParaEmitir(datos.preparacion);
  return faltantes.length > 0 ? rechazar({ codigo: 'INFORME_NO_LISTO', faltantes }) : PERMITIDO;
}

export function puedeRevertirseEmision(
  estado: EstadoInforme,
  algunResponsableActuo: boolean,
): ResultadoInforme {
  const base = desdeEstados(estado, ['emitido']);
  if (!base.permitido) return base;
  return algunResponsableActuo ? rechazar({ codigo: 'INFORME_CON_ACTIVIDAD' }) : PERMITIDO;
}

/** Un papel con visto bueno no se quita (RF-32). */
export function puedeQuitarsePapel(revisado: boolean): boolean {
  return !revisado;
}

/** Un papel lo revisa quien no lo subió, salvo que el informe sea de la Jefatura (SoD-5). */
export function puedeRevisarsePapel(
  subidoPor: string,
  revisor: string,
  duenoInformeEsJefatura: boolean,
): boolean {
  return subidoPor !== revisor || duenoInformeEsJefatura;
}

/**
 * Código de un informe a partir del patrón de su origen: `{aaaa}` es el año y `{n}` el consecutivo
 * (el primer número libre del año, sin ceros a la izquierda).
 */
export function aplicarPatronCodigo(patron: string, anio: number, consecutivo: number): string {
  return patron.replaceAll('{aaaa}', String(anio)).replaceAll('{n}', String(consecutivo));
}

/**
 * El número que sigue en el año: el mayor ya usado más uno. `codigos` son los códigos existentes del
 * origen; los que no encajan con el patrón se ignoran.
 */
export function siguienteConsecutivo(
  patron: string,
  anio: number,
  codigos: readonly string[],
): number {
  const escapar = (texto: string) => texto.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  // eslint-disable-next-line security/detect-non-literal-regexp -- el patrón es de la configuración y sus caracteres especiales se escapan
  const expresion = new RegExp(
    `^${escapar(patron).replaceAll(escapar('{aaaa}'), String(anio)).replaceAll(escapar('{n}'), '(\\d+)')}$`,
  );
  let mayor = 0;
  for (const codigo of codigos) {
    const coincidencia = expresion.exec(codigo);
    const numero = coincidencia?.[1] === undefined ? 0 : Number.parseInt(coincidencia[1], 10);
    if (numero > mayor) mayor = numero;
  }
  return mayor + 1;
}
