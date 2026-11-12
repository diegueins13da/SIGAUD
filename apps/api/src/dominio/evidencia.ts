import type { EstadoEntregable, EstadoHallazgo } from '@sigaud/shared';

/**
 * Avance y evidencias de un hallazgo (RF-45, RF-46, F-06). El área registra su avance y sube varias
 * evidencias para un único entregable; las envía a revisión y puede retirar el envío mientras nadie lo
 * revise. La revisión del auditor y el cierre llegan con T-510.
 *
 *   entregable: en_preparacion ──enviar──▶ enviado ──retirar──▶ en_preparacion
 *   hallazgo:   en_curso       ──enviar──▶ evidencia_por_validar_auditor ──retirar──▶ en_curso
 *
 * Son funciones puras que devuelven el motivo del rechazo; el caso de uso decide cómo responder.
 */

export type RechazoEvidencia =
  | { codigo: 'TRANSICION_INVALIDA'; estadoHallazgo: EstadoHallazgo }
  /** El entregable ya está aprobado: sus evidencias no se tocan (CA-06.3). */
  | { codigo: 'EVIDENCIA_BLOQUEADA' }
  /** Enviar sin ninguna evidencia. */
  | { codigo: 'EVIDENCIA_REQUERIDA' };

export type ResultadoEvidencia =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoEvidencia };

const PERMITIDO: ResultadoEvidencia = { permitido: true };
const rechazar = (rechazo: RechazoEvidencia): ResultadoEvidencia => ({ permitido: false, rechazo });

/** Mientras el entregable se prepara (o le fue devuelto) el área puede cargar y quitar evidencias. */
const entregableEditable = (estado: EstadoEntregable): boolean =>
  estado === 'en_preparacion' || estado === 'devuelto';

interface DatosEvidencia {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly estadoEntregable: EstadoEntregable;
}

/** El avance se registra con el plan aprobado y el hallazgo en curso. */
export function puedeRegistrarseAvance(estadoHallazgo: EstadoHallazgo): ResultadoEvidencia {
  return estadoHallazgo === 'en_curso'
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoHallazgo });
}

export function puedeCargarseEvidencia(datos: DatosEvidencia): ResultadoEvidencia {
  if (datos.estadoEntregable === 'aprobado') return rechazar({ codigo: 'EVIDENCIA_BLOQUEADA' });
  return datos.estadoHallazgo === 'en_curso' && entregableEditable(datos.estadoEntregable)
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoHallazgo: datos.estadoHallazgo });
}

/** Quitar sigue la misma regla que cargar: con el entregable aprobado se bloquea (CA-06.3). */
export const puedeQuitarseEvidencia = puedeCargarseEvidencia;

export function puedeEnviarseEvidencias(
  datos: DatosEvidencia & { readonly cantidadEvidencias: number },
): ResultadoEvidencia {
  const base = puedeCargarseEvidencia(datos);
  if (!base.permitido) return base;
  return datos.cantidadEvidencias === 0 ? rechazar({ codigo: 'EVIDENCIA_REQUERIDA' }) : PERMITIDO;
}

/** Se retira el envío mientras el auditor no lo haya revisado. */
export function puedeRetirarseEnvio(datos: DatosEvidencia): ResultadoEvidencia {
  return datos.estadoHallazgo === 'evidencia_por_validar_auditor' &&
    datos.estadoEntregable === 'enviado'
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoHallazgo: datos.estadoHallazgo });
}

/** Nombre con el que se compara una evidencia para saber si es una nueva versión: sin mayúsculas ni espacios sobrantes. */
export function nombreBaseDeEvidencia(nombre: string): string {
  return nombre.trim().toLowerCase();
}

/** La versión que sigue para `nombreBase`, dado el listado de (nombreBase, versión) ya subidos (eliminadas incluidas). */
export function siguienteVersion(
  nombreBase: string,
  existentes: readonly { readonly nombreBase: string; readonly version: number }[],
): number {
  return (
    existentes
      .filter((evidencia) => evidencia.nombreBase === nombreBase)
      .reduce((mayor, evidencia) => Math.max(mayor, evidencia.version), 0) + 1
  );
}

/** Nombre en el disco: el original en la versión 1 y `nombre_v2.ext`, `nombre_v3.ext`… después. */
export function nombreEnDisco(nombreSeguro: string, version: number): string {
  if (version <= 1) return nombreSeguro;
  const punto = nombreSeguro.lastIndexOf('.');
  return punto <= 0
    ? `${nombreSeguro}_v${String(version)}`
    : `${nombreSeguro.slice(0, punto)}_v${String(version)}${nombreSeguro.slice(punto)}`;
}
