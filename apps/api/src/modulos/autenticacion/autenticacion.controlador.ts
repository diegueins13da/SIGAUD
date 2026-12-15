import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  esquemaCodigoDobleFactor,
  esquemaIngreso,
  esquemaOlvidoContrasena,
  esquemaReautenticacion,
  esquemaRestablecerContrasena,
  type EntradaCodigoDobleFactor,
  type EntradaIngreso,
  type EntradaRestablecerContrasena,
} from '@sigaud/shared';
import type { z } from 'zod';
import type { SesionSolicitud } from '../../comun/actor.js';
import { ErrorNoAutenticado } from '../../comun/errores.js';
import { Publico, SinTokenCsrf, SoloAutenticado } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { AutenticacionServicio, type ContextoConexion } from './autenticacion.servicio.js';
import { RecuperacionContrasenaServicio } from './recuperacion-contrasena.servicio.js';
import { NOMBRE_COOKIE_SESION, type SesionCreada } from './sesiones.servicio.js';

type EntradaReautenticacion = z.infer<typeof esquemaReautenticacion>;

/** Rutas de `/api/v1/autenticacion` (05 §4.2). */
@Controller('autenticacion')
export class AutenticacionControlador {
  constructor(
    private readonly autenticacion: AutenticacionServicio,
    private readonly recuperacion: RecuperacionContrasenaServicio,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  @Publico()
  @Get('proveedores')
  async proveedores() {
    return { datos: await this.autenticacion.proveedores() };
  }

  @Publico()
  @SinTokenCsrf()
  @Post('ingreso')
  @HttpCode(200)
  async ingresar(
    @Body(new TuberiaZod(esquemaIngreso)) entrada: EntradaIngreso,
    @Req() solicitud: FastifyRequest,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const resultado = await this.autenticacion.ingresar(entrada, conexionDe(solicitud));
    this.establecerCookie(respuesta, resultado.sesion);
    return {
      datos: {
        requiereDobleFactor: resultado.requiereDobleFactor,
        requiereInscripcion: resultado.requiereInscripcion,
        // La sesión parcial aún no puede consultar /autenticacion/sesion, así que recibe el token aquí.
        tokenCsrf: resultado.sesion.tokenCsrf,
      },
    };
  }

  @Publico()
  @Post('doble-factor/verificar')
  @HttpCode(200)
  async verificarDobleFactor(
    @Body(new TuberiaZod(esquemaCodigoDobleFactor)) entrada: EntradaCodigoDobleFactor,
    @Req() solicitud: FastifyRequest,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const sesion = sesionRequerida(solicitud);
    const resultado = await this.autenticacion.verificarDobleFactor(
      sesion,
      entrada.codigo,
      conexionDe(solicitud),
    );
    this.establecerCookie(respuesta, resultado.sesion);
    return {
      datos: {
        verificado: true,
        tokenCsrf: resultado.sesion.tokenCsrf,
        ...(resultado.codigosRestantes !== undefined
          ? { codigosRecuperacionRestantes: resultado.codigosRestantes }
          : {}),
      },
    };
  }

  @Publico()
  @Post('doble-factor/inscribir')
  @HttpCode(200)
  async inscribirDobleFactor(@Req() solicitud: FastifyRequest) {
    return { datos: await this.autenticacion.inscribirDobleFactor(sesionRequerida(solicitud)) };
  }

  @Publico()
  @Post('doble-factor/confirmar')
  @HttpCode(200)
  async confirmarDobleFactor(
    @Body(new TuberiaZod(esquemaCodigoDobleFactor)) entrada: EntradaCodigoDobleFactor,
    @Req() solicitud: FastifyRequest,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const resultado = await this.autenticacion.confirmarDobleFactor(
      sesionRequerida(solicitud),
      entrada.codigo,
      conexionDe(solicitud),
    );
    this.establecerCookie(respuesta, resultado.sesion);
    return {
      datos: {
        codigosRecuperacion: resultado.codigosRecuperacion,
        tokenCsrf: resultado.sesion.tokenCsrf,
      },
    };
  }

  @Publico()
  @Post('salida')
  @HttpCode(204)
  async salir(
    @Req() solicitud: FastifyRequest,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ): Promise<void> {
    if (solicitud.sesion) await this.autenticacion.salir(solicitud.sesion, conexionDe(solicitud));
    void respuesta.clearCookie(NOMBRE_COOKIE_SESION, { path: '/' });
  }

  @SoloAutenticado()
  @Get('sesion')
  async sesion(@Req() solicitud: FastifyRequest) {
    return { datos: await this.autenticacion.obtenerSesion(sesionRequerida(solicitud)) };
  }

  @SoloAutenticado()
  @Post('reautenticar')
  @HttpCode(204)
  async reautenticar(
    @Body(new TuberiaZod(esquemaReautenticacion)) entrada: EntradaReautenticacion,
    @Req() solicitud: FastifyRequest,
  ): Promise<void> {
    await this.autenticacion.reautenticar(
      sesionRequerida(solicitud),
      entrada,
      conexionDe(solicitud),
    );
  }

  /** Responde 202 siempre, exista o no la cuenta (08 §1). */
  @Publico()
  @SinTokenCsrf()
  @Post('contrasena/olvido')
  @HttpCode(202)
  async olvidoContrasena(
    @Body(new TuberiaZod(esquemaOlvidoContrasena)) entrada: { identificador: string },
    @Req() solicitud: FastifyRequest,
  ) {
    await this.recuperacion.solicitar(entrada.identificador, solicitud.ip);
    return { datos: { solicitado: true } };
  }

  @Publico()
  @SinTokenCsrf()
  @Post('contrasena/restablecer')
  @HttpCode(200)
  async restablecerContrasena(
    @Body(new TuberiaZod(esquemaRestablecerContrasena)) entrada: EntradaRestablecerContrasena,
  ) {
    await this.recuperacion.restablecer(entrada);
    return { datos: { restablecida: true } };
  }

  /** Cookie de sesión: `HttpOnly`, `Secure`, `SameSite=Lax` y ruta `/` (05 §1, 08 §2). */
  private establecerCookie(respuesta: FastifyReply, sesion: SesionCreada): void {
    void respuesta.setCookie(NOMBRE_COOKIE_SESION, sesion.token, {
      httpOnly: true,
      secure: this.configuracion.cookiesSeguras,
      sameSite: 'lax',
      path: '/',
    });
  }
}

function conexionDe(solicitud: FastifyRequest): ContextoConexion {
  const agente = solicitud.headers['user-agent'];
  return {
    ip: solicitud.ip,
    ...(typeof agente === 'string' ? { agenteUsuario: agente } : {}),
  };
}

/** Las rutas del doble factor aceptan una sesión parcial o completa, pero no ninguna. */
function sesionRequerida(solicitud: FastifyRequest): SesionSolicitud {
  if (!solicitud.sesion) throw new ErrorNoAutenticado();
  return solicitud.sesion;
}
