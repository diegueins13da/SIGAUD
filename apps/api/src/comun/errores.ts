import type { CodigoError, CodigoErrorNegocio } from '@sigaud/shared';

/**
 * Errores de la aplicación (07 §3.6). Los casos de uso lanzan estas clases y el filtro global de
 * excepciones las traduce al formato de `05_ESPECIFICACION_API.md` §2. El mensaje es solo para los
 * registros y la depuración: la persona ve el texto que la interfaz asocia al código.
 */
export class ErrorAplicacion extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
    readonly detalles?: Record<string, unknown>,
    readonly campos?: Record<string, string>,
  ) {
    super(mensaje);
    this.name = new.target.name;
  }
}

/** Una regla de negocio no se cumple (responde 422). */
export class ErrorDeNegocio extends ErrorAplicacion {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor -- restringe el tipo del código
  constructor(codigo: CodigoErrorNegocio, mensaje: string, detalles?: Record<string, unknown>) {
    super(codigo, mensaje, detalles);
  }
}

/** Los datos de entrada no cumplen el esquema (responde 400). */
export class ErrorDeValidacion extends ErrorAplicacion {
  constructor(campos: Record<string, string>, mensaje = 'Los datos enviados no son válidos') {
    super('ERROR_VALIDACION', mensaje, undefined, campos);
  }
}

/** No hay una sesión válida (responde 401). */
export class ErrorNoAutenticado extends ErrorAplicacion {
  constructor(mensaje = 'Se requiere iniciar sesión') {
    super('NO_AUTENTICADO', mensaje);
  }
}

/** La persona no tiene permiso o la acción viola la segregación de funciones (responde 403). */
export class ErrorProhibido extends ErrorAplicacion {
  constructor(
    codigo: 'PROHIBIDO' | 'VIOLACION_SEGREGACION' | 'CSRF_INVALIDO' = 'PROHIBIDO',
    mensaje = 'No tiene permiso para realizar esta acción',
    detalles?: Record<string, unknown>,
  ) {
    super(codigo, mensaje, detalles);
  }
}

/** El recurso no existe o no está en el alcance de la persona (responde 404, sin revelar cuál). */
export class ErrorNoEncontrado extends ErrorAplicacion {
  constructor(mensaje = 'El recurso no existe') {
    super('NO_ENCONTRADO', mensaje);
  }
}

/** Conflicto de estado, de versión o de datos duplicados (responde 409). */
export class ErrorDeConflicto extends ErrorAplicacion {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor -- restringe el tipo del código
  constructor(
    codigo: 'TRANSICION_INVALIDA' | 'CONFLICTO_VERSION' | 'DUPLICADO',
    mensaje: string,
    detalles?: Record<string, unknown>,
  ) {
    super(codigo, mensaje, detalles);
  }
}

/** Otra persona modificó el registro mientras se editaba: la versión recibida ya no es la vigente (409). */
export function conflictoDeVersion(versionActual: number): ErrorDeConflicto {
  return new ErrorDeConflicto(
    'CONFLICTO_VERSION',
    'Otra persona modificó este registro; recargue para ver los cambios',
    { versionActual },
  );
}
