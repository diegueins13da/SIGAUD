/* eslint-disable security/detect-object-injection -- las claves son la ruta de una incidencia de Zod sobre el mismo valor */
import { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ErrorDeValidacion } from './errores.js';

/** Código estable por campo para cada tipo de incidencia de Zod (la interfaz lo traduce). */
function codigoDeIncidencia(incidencia: z.core.$ZodIssue, faltante: boolean): string {
  switch (incidencia.code) {
    case 'invalid_type':
      return faltante ? 'REQUERIDO' : 'TIPO_INVALIDO';
    case 'too_small':
      return 'VALOR_MUY_BAJO';
    case 'too_big':
      return 'VALOR_MUY_ALTO';
    case 'invalid_format':
      return 'FORMATO_INVALIDO';
    case 'invalid_value':
      return 'VALOR_NO_PERMITIDO';
    case 'unrecognized_keys':
      return 'CAMPO_DESCONOCIDO';
    case 'custom':
      // Las reglas de negocio del esquema usan un código como mensaje (ej. AUDITADO_SIN_AREA).
      return incidencia.message === 'AUDITADO_SIN_AREA' ? 'AUDITADO_SIN_AREA' : 'INVALIDO';
    default:
      return 'INVALIDO';
  }
}

/** Busca en el valor original el dato que señala la ruta de la incidencia. */
function valorEnRuta(valor: unknown, ruta: readonly PropertyKey[]): unknown {
  let actual: unknown = valor;
  for (const clave of ruta) {
    if (typeof actual !== 'object' || actual === null) return undefined;
    actual = (actual as Record<PropertyKey, unknown>)[clave];
  }
  return actual;
}

/** Hasta dónde se baja al buscar bytes nulos: más profundo que cualquier cuerpo legítimo de la API. */
const PROFUNDIDAD_MAXIMA = 12;

/**
 * `true` si algún texto del valor (o alguna clave) trae el carácter nulo. PostgreSQL no lo admite en un texto y la base
 * responde con un error que llegaba al cliente como un 500: se rechaza antes con un 400 (ASVS 5.1.3, CWE-158).
 */
export function contieneByteNulo(valor: unknown, profundidad = 0): boolean {
  if (typeof valor === 'string') return valor.includes(String.fromCharCode(0));
  if (profundidad >= PROFUNDIDAD_MAXIMA || typeof valor !== 'object' || valor === null)
    return false;
  if (Array.isArray(valor))
    return valor.some((elemento) => contieneByteNulo(elemento, profundidad + 1));
  return Object.entries(valor).some(
    ([clave, elemento]) =>
      contieneByteNulo(clave, profundidad + 1) || contieneByteNulo(elemento, profundidad + 1),
  );
}

/**
 * Valida y convierte la entrada con un esquema de `packages/shared` (07 §3). Si no cumple, lanza
 * `ErrorDeValidacion` con el código de cada campo inválido.
 */
export class TuberiaZod<T> implements PipeTransform<unknown, T> {
  /** `etiquetaSinNombre` nombra el valor cuando la incidencia no tiene ruta (el cuerpo, o un parámetro de ruta). */
  constructor(
    private readonly esquema: z.ZodType<T>,
    private readonly etiquetaSinNombre = '(cuerpo)',
  ) {}

  transform(valor: unknown): T {
    if (contieneByteNulo(valor)) throw new ErrorDeValidacion({ '(cuerpo)': 'TEXTO_INVALIDO' });
    const resultado = this.esquema.safeParse(valor);
    if (resultado.success) return resultado.data;

    const campos: Record<string, string> = {};
    for (const incidencia of resultado.error.issues) {
      const nombreCampo = incidencia.path.map(String).join('.') || this.etiquetaSinNombre;
      campos[nombreCampo] ??= codigoDeIncidencia(
        incidencia,
        valorEnRuta(valor, incidencia.path) === undefined,
      );
    }
    throw new ErrorDeValidacion(campos);
  }
}
