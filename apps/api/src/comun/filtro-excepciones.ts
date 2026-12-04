import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { estadoHttpDe, type CodigoErrorTecnico, type RespuestaError } from '@sigaud/shared';
import { ErrorAplicacion } from './errores.js';

/** Código de error que corresponde a un estado HTTP generado por NestJS o por Fastify. */
function codigoParaEstadoHttp(estado: number): CodigoErrorTecnico {
  if (estado === 400) return 'ERROR_VALIDACION';
  if (estado === 401) return 'NO_AUTENTICADO';
  if (estado === 403) return 'PROHIBIDO';
  if (estado === 404) return 'NO_ENCONTRADO';
  if (estado === 409) return 'DUPLICADO';
  if (estado === 429) return 'LIMITE_EXCEDIDO';
  return 'ERROR_INTERNO';
}

/** Los errores de Fastify (por ejemplo, un cuerpo JSON mal formado) traen `statusCode`. */
function estadoDeErrorFastify(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) return undefined;
  const estado = error.statusCode;
  return typeof estado === 'number' && estado >= 400 && estado < 500 ? estado : undefined;
}

/**
 * Filtro global (05 §2): todo error sale como `{ error: { codigo, mensaje, detalles?, campos? } }`.
 * Los errores inesperados se registran completos pero responden 500 sin detalles internos.
 */
@Catch()
export class FiltroExcepciones implements ExceptionFilter {
  private readonly registro = new Logger(FiltroExcepciones.name);

  catch(excepcion: unknown, anfitrion: ArgumentsHost): void {
    const respuesta = anfitrion.switchToHttp().getResponse<FastifyReply>();
    const { estado, cuerpo } = this.traducir(excepcion);
    // RFC 6585: el 429 dice cuánto esperar (los clientes bien hechos lo respetan).
    const espera = (cuerpo.error.detalles as { reintentarEnSegundos?: unknown } | undefined)
      ?.reintentarEnSegundos;
    if (estado === 429 && typeof espera === 'number') {
      void respuesta.header('Retry-After', String(espera));
    }
    void respuesta.status(estado).send(cuerpo);
  }

  private traducir(excepcion: unknown): { estado: number; cuerpo: RespuestaError } {
    if (excepcion instanceof ErrorAplicacion) {
      return {
        estado: estadoHttpDe(excepcion.codigo),
        cuerpo: {
          error: {
            codigo: excepcion.codigo,
            mensaje: excepcion.message,
            ...(excepcion.detalles ? { detalles: excepcion.detalles } : {}),
            ...(excepcion.campos ? { campos: excepcion.campos } : {}),
          },
        },
      };
    }

    const estadoHttp =
      excepcion instanceof HttpException ? excepcion.getStatus() : estadoDeErrorFastify(excepcion);
    if (estadoHttp !== undefined && estadoHttp < 500) {
      return {
        estado: estadoHttp,
        cuerpo: {
          error: {
            codigo: codigoParaEstadoHttp(estadoHttp),
            mensaje: excepcion instanceof Error ? excepcion.message : 'Petición no válida',
          },
        },
      };
    }

    this.registro.error(
      excepcion instanceof Error ? (excepcion.stack ?? excepcion.message) : String(excepcion),
    );
    return {
      estado: 500,
      cuerpo: { error: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' } },
    };
  }
}
