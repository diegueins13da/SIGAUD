import { ErrorApi } from './cliente';
import { etiquetaDeCampo, mensajeDeError, t } from '../i18n/textos';

/** Texto de una lista de códigos de problema (`errores.problemas.<CÓDIGO>`), separado por espacios. */
function textoDeProblemas(problemas: unknown): string {
  if (!Array.isArray(problemas)) return '';
  return problemas
    .filter((problema): problema is string => typeof problema === 'string')
    .map((problema) => t(`errores.problemas.${problema}`))
    .join(' ');
}

/** Fragmento de un problema de validación de Zod: lo que basta para decir qué campo falla y por qué. */
export interface ProblemaDeValidacion {
  readonly code: string;
  readonly path: readonly PropertyKey[];
  readonly received?: string;
  readonly validation?: string;
}

/** Código de `errores.problemas` que corresponde a un problema de Zod (el mismo que usa la API). */
function codigoDeProblema(problema: ProblemaDeValidacion): string {
  if (problema.code === 'invalid_union_discriminator' || problema.received === 'undefined') {
    return 'REQUERIDO';
  }
  if (problema.code === 'too_small') return 'REQUERIDO';
  // Un selector sin elegir llega como texto vacío: se dice que falta, no que no es válido (H-A2).
  if (problema.received === '') return 'REQUERIDO';
  if (problema.code === 'too_big') return 'VALOR_MUY_ALTO';
  if (problema.code === 'invalid_string' && problema.validation === 'url')
    return 'FORMATO_INVALIDO';
  return 'INVALIDO';
}

/**
 * Mensaje para un formulario que no pasó la validación del navegador: dice el campo y el motivo, como
 * hace la API, en vez de un «Revise los datos ingresados.» genérico (UX, evaluación del 7 dic 2026).
 */
export function textoDeValidacion(problemas: readonly ProblemaDeValidacion[]): string {
  const base = t('errores.ERROR_VALIDACION');
  const detalle = problemas
    .filter((problema) => problema.path.length > 0 && problema.code !== 'unrecognized_keys')
    .slice(0, 3)
    .map((problema) =>
      t(`errores.problemas.${codigoDeProblema(problema)}`, {
        campo: etiquetaDeCampo(String(problema.path[0])),
      }),
    )
    .join(' ');
  return [base, detalle].filter(Boolean).join(' ');
}

/**
 * Mensaje en español para un fallo de la API. Añade el detalle que ayuda a corregir: los motivos de
 * una contraseña débil, los problemas de los niveles de riesgo o los campos que no pasaron la validación.
 */
export function textoDeFallo(error: unknown): string {
  if (!(error instanceof ErrorApi)) return mensajeDeError('ERROR_INTERNO');
  const base = mensajeDeError(error.codigo);
  const motivos = error.detalles?.motivos;
  if (error.codigo === 'CONTRASENA_DEBIL' && Array.isArray(motivos)) {
    const textos = motivos
      .filter((motivo): motivo is string => typeof motivo === 'string')
      .map((motivo) => t(`errores.motivosContrasena.${motivo}`));
    return [base, ...textos].join(' ');
  }
  if (error.codigo === 'DUPLICADO' && typeof error.detalles?.campo === 'string') {
    return t('errores.duplicado', { campo: etiquetaDeCampo(error.detalles.campo) });
  }
  if (
    error.codigo === 'DOMINIO_URL_NO_PERMITIDO' &&
    Array.isArray(error.detalles?.dominiosPermitidos)
  ) {
    const dominios = error.detalles.dominiosPermitidos.filter(
      (d): d is string => typeof d === 'string',
    );
    return dominios.length > 0 ? `${base} Dominios permitidos: ${dominios.join(', ')}.` : base;
  }
  if (error.codigo === 'NIVELES_RIESGO_INVALIDOS') {
    return [base, textoDeProblemas(error.detalles?.problemas)].filter(Boolean).join(' ');
  }
  if (error.codigo === 'INFORME_NO_LISTO' && Array.isArray(error.detalles?.faltantes)) {
    const faltantes = error.detalles.faltantes
      .filter((requisito): requisito is string => typeof requisito === 'string')
      .map((requisito) => t(`errores.requisitos.${requisito}`));
    return faltantes.length > 0 ? `${base} Falta: ${faltantes.join(', ')}.` : base;
  }
  if (error.codigo === 'ERROR_VALIDACION' && error.campos) {
    const detalle = Object.entries(error.campos)
      .map(([campo, problema]) =>
        t(`errores.problemas.${problema}`, { campo: etiquetaDeCampo(campo) }),
      )
      .join(' ');
    return [base, detalle].filter(Boolean).join(' ');
  }
  return base;
}

/**
 * Mensaje de cada campo que la API rechazó (D-4): el formulario lo muestra junto al campo en vez de un bloque al pie.
 * Un error que no es de un campo concreto no aparece aquí y sigue en el aviso general.
 */
export function camposDeFallo(error: unknown): Record<string, string> {
  if (!(error instanceof ErrorApi)) return {};
  if (error.codigo === 'ERROR_VALIDACION' && error.campos) {
    return Object.fromEntries(
      Object.entries(error.campos).map(([campo, problema]) => [
        campo,
        t(`errores.problemas.${problema}`, { campo: etiquetaDeCampo(campo) }),
      ]),
    );
  }
  if (error.codigo === 'DUPLICADO' && typeof error.detalles?.campo === 'string') {
    return {
      [error.detalles.campo]: t('errores.duplicado', {
        campo: etiquetaDeCampo(error.detalles.campo),
      }),
    };
  }
  return {};
}

/** Mensaje por campo para los problemas de validación del navegador, con la misma redacción que la API (D-4). */
export function erroresPorCampo(
  problemas: readonly ProblemaDeValidacion[],
): Record<string, string> {
  const porCampo = new Map<string, string>();
  for (const problema of problemas) {
    if (problema.path.length === 0) continue;
    const campo = String(problema.path[0]);
    if (porCampo.has(campo)) continue;
    porCampo.set(
      campo,
      t(`errores.problemas.${codigoDeProblema(problema)}`, { campo: etiquetaDeCampo(campo) }),
    );
  }
  return Object.fromEntries(porCampo);
}
