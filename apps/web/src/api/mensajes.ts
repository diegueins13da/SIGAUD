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
