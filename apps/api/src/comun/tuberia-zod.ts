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

/**
 * Valida y convierte la entrada con un esquema de `packages/shared` (07 §3). Si no cumple, lanza
 * `ErrorDeValidacion` con el código de cada campo inválido.
 */
export class TuberiaZod<T> implements PipeTransform<unknown, T> {
  constructor(private readonly esquema: z.ZodType<T>) {}

  transform(valor: unknown): T {
    const resultado = this.esquema.safeParse(valor);
    if (resultado.success) return resultado.data;

    const campos: Record<string, string> = {};
    for (const incidencia of resultado.error.issues) {
      const nombreCampo = incidencia.path.map(String).join('.') || '(cuerpo)';
      campos[nombreCampo] ??= codigoDeIncidencia(
        incidencia,
        valorEnRuta(valor, incidencia.path) === undefined,
      );
    }
    throw new ErrorDeValidacion(campos);
  }
}
