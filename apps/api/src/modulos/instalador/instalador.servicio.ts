import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type {
  EntradaAplicarBaseDatos,
  EntradaConexionBaseDatos,
  EntradaCuentaInstalacion,
  EntradaFinalizarInstalacion,
  EntradaOpcionalInstalacion,
  EntradaOrganizacionInstalacion,
  Requisito,
} from '@sigaud/shared';
import { CifradoServicio } from '../../comun/cifrado.js';
import { ErrorAplicacion } from '../../comun/errores.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { ContrasenasServicio } from '../autenticacion/contrasenas.servicio.js';
import {
  ErrorBaseDatosEnUso,
  prepararBaseDatos,
  probarConexion,
  type ResultadoPruebaBaseDatos,
} from './base-datos-instalacion.js';
import {
  guardarCuenta,
  guardarOpcionalYFinalizar,
  guardarOrganizacion,
} from './datos-iniciales.js';
import { ControlReinicio } from './control-reinicio.js';
import { escribirConfiguracionFinal } from './escritura-configuracion.js';
import { EstadoInstalacion, type ClavePasoCompleto } from './estado-instalacion.js';
import { probarAlmacenamiento, probarSmtp, type ResultadoPrueba } from './opcional-instalacion.js';
import { comprobarRequisitos } from './requisitos.js';
import { TokenInstalacionServicio } from './token-instalacion.servicio.js';

/** Margen para que la respuesta de `finalizar` llegue a la persona antes de reiniciar el servicio. */
const ESPERA_REINICIO_MS = 1_500;
/** Diferencia de reloj entre SIGAUD y PostgreSQL a partir de la cual se advierte (08 §8). */
const DESFASE_RELOJ_ADVERTENCIA_SEGUNDOS = 60;

export interface EstadoPublicoInstalacion {
  readonly bloqueado: boolean;
  readonly pasosCompletos: readonly ClavePasoCompleto[];
}

export interface ResultadoPruebaOpcional {
  readonly smtp?: ResultadoPrueba;
  readonly nas?: ResultadoPrueba;
}

@Injectable()
export class InstaladorServicio {
  private readonly registro = new Logger(InstaladorServicio.name);

  constructor(
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
    private readonly estado: EstadoInstalacion,
    private readonly token: TokenInstalacionServicio,
    private readonly contrasenas: ContrasenasServicio,
    private readonly reinicio: ControlReinicio,
  ) {}

  consultarEstado(): EstadoPublicoInstalacion {
    return {
      bloqueado: this.token.estaBloqueado(),
      pasosCompletos: [...this.estado.pasosCompletos],
    };
  }

  consultarRequisitos(): Requisito[] {
    return comprobarRequisitos({
      directorioDatos: this.configuracion.directorioDatos,
      anfitrion: this.configuracion.anfitrion,
      puerto: this.configuracion.puerto,
      zonaHoraria: this.configuracion.zonaHoraria,
    });
  }

  /** Paso 3: prueba la conexión sin modificar nada y avisa si la hora de la base difiere de la del servidor. */
  async probarBaseDatos(
    conexion: EntradaConexionBaseDatos,
  ): Promise<ResultadoPruebaBaseDatos & { readonly advertencias: string[] }> {
    const resultado = await probarConexion(conexion);
    const advertencias: string[] = [];
    if (resultado.versionSoportada === false) {
      advertencias.push('VERSION_POSTGRESQL_NO_SOPORTADA');
    }
    if (
      resultado.desfaseRelojSegundos !== undefined &&
      Math.abs(resultado.desfaseRelojSegundos) > DESFASE_RELOJ_ADVERTENCIA_SEGUNDOS
    ) {
      advertencias.push('RELOJ_DESFASADO');
    }
    return { ...resultado, advertencias };
  }

  /**
   * Paso 4: lanza la preparación de la base de datos en segundo plano y responde de inmediato. El
   * avance se consulta por `GET /instalacion/progreso` (SSE) o en el estado.
   */
  iniciarPreparacionBaseDatos(entrada: EntradaAplicarBaseDatos): void {
    if (this.estado.aplicando) {
      throw new ErrorAplicacion('INSTALACION_EN_CURSO', 'Ya se está preparando la base de datos');
    }
    this.estado.aplicando = true;
    this.estado.pasosCompletos.delete('base_datos');
    this.estado.publicarProgreso({ mensaje: 'Iniciando', porcentaje: 0, terminado: false });

    void prepararBaseDatos(entrada, (mensaje, porcentaje) => {
      this.estado.publicarProgreso({ mensaje, porcentaje, terminado: false });
    })
      .then((resultado) => {
        this.estado.baseDatos = {
          urlAplicacion: resultado.urlAplicacion,
          urlPropietario: resultado.urlPropietario,
        };
        this.estado.pasosCompletos.add('base_datos');
        this.estado.publicarProgreso({
          mensaje: `Base de datos lista (${String(resultado.migracionesAplicadas.length)} migraciones aplicadas)`,
          porcentaje: 100,
          terminado: true,
        });
      })
      .catch((error: unknown) => {
        this.registro.error(error instanceof Error ? error.message : String(error));
        this.estado.publicarProgreso({
          mensaje: 'La preparación de la base de datos falló',
          porcentaje: this.estado.ultimoProgreso?.porcentaje ?? 0,
          terminado: true,
          error: error instanceof Error ? error.message : String(error),
          codigoError: error instanceof ErrorBaseDatosEnUso ? 'BASE_DATOS_EN_USO' : 'ERROR_INTERNO',
        });
      })
      .finally(() => {
        this.estado.aplicando = false;
      });
  }

  async guardarOrganizacion(
    entrada: EntradaOrganizacionInstalacion,
    ip: string | undefined,
  ): Promise<void> {
    this.exigirPaso('base_datos');
    await this.conCliente((cliente) => guardarOrganizacion(cliente, entrada, ip));
    this.estado.zonaHoraria = entrada.zonaHoraria;
    this.estado.pasosCompletos.add('organizacion');
  }

  async crearAdministrador(
    entrada: EntradaCuentaInstalacion,
    ip: string | undefined,
  ): Promise<void> {
    this.exigirPaso('organizacion');
    this.estado.administradorId = await this.conCliente((cliente) =>
      guardarCuenta(
        cliente,
        this.contrasenas,
        'administrador',
        entrada,
        this.estado.administradorId,
        ip,
      ),
    );
    this.estado.pasosCompletos.add('administrador');
  }

  async crearJefatura(entrada: EntradaCuentaInstalacion, ip: string | undefined): Promise<void> {
    this.exigirPaso('organizacion');
    this.estado.jefaturaId = await this.conCliente((cliente) =>
      guardarCuenta(
        cliente,
        this.contrasenas,
        'jefatura_auditoria',
        entrada,
        this.estado.jefaturaId,
        ip,
      ),
    );
    this.estado.pasosCompletos.add('jefatura');
  }

  /**
   * Paso 8 (opcional): prueba el correo y el NAS. Lo que funciona queda en memoria y se guarda al
   * finalizar; lo que falla no se guarda y se puede configurar después como Administrador.
   */
  async probarOpcional(entrada: EntradaOpcionalInstalacion): Promise<ResultadoPruebaOpcional> {
    const smtp = entrada.smtp ? await probarSmtp(entrada.smtp) : undefined;
    const nas = entrada.nas ? probarAlmacenamiento(entrada.nas.raiz) : undefined;
    this.estado.opcional = {
      ...(entrada.smtp && smtp?.ok ? { smtp: entrada.smtp } : {}),
      ...(entrada.nas && nas?.ok ? { nas: entrada.nas } : {}),
    };
    return { ...(smtp ? { smtp } : {}), ...(nas ? { nas } : {}) };
  }

  /** Paso 9: guarda lo pendiente, escribe la configuración y el bloqueo, y pide el reinicio. */
  async finalizar(entrada: EntradaFinalizarInstalacion, ip: string | undefined): Promise<void> {
    for (const paso of ['base_datos', 'organizacion', 'administrador', 'jefatura'] as const) {
      this.exigirPaso(paso);
    }
    const baseDatos = this.estado.baseDatos;
    if (!baseDatos)
      throw new ErrorAplicacion('INSTALACION_INCOMPLETA', 'Falta preparar la base de datos');

    const cifrado = new CifradoServicio(this.estado.claveMaestra);
    await this.conCliente((cliente) =>
      guardarOpcionalYFinalizar(cliente, this.estado.opcional, cifrado, entrada.urlPublica, ip),
    );
    escribirConfiguracionFinal(this.configuracion.directorioDatos, {
      urlBaseDatos: baseDatos.urlAplicacion,
      urlMigraciones: baseDatos.urlPropietario,
      claveMaestraBase64: this.estado.claveMaestra.toString('base64'),
      urlPublica: entrada.urlPublica,
      zonaHoraria: this.estado.zonaHoraria,
    });
    this.registro.log('Instalación finalizada; reiniciando en modo normal');
    setTimeout(() => {
      this.reinicio.solicitar();
    }, ESPERA_REINICIO_MS);
  }

  private exigirPaso(paso: ClavePasoCompleto): void {
    if (!this.estado.pasosCompletos.has(paso)) {
      throw new ErrorAplicacion('INSTALACION_INCOMPLETA', 'Complete antes el paso anterior', {
        paso,
      });
    }
  }

  /** Abre una conexión de Prisma con la cuenta de aplicación para un paso y la cierra al terminar. */
  private async conCliente<T>(accion: (cliente: PrismaClient) => Promise<T>): Promise<T> {
    const baseDatos = this.estado.baseDatos;
    if (!baseDatos)
      throw new ErrorAplicacion('INSTALACION_INCOMPLETA', 'Falta preparar la base de datos');
    const cliente = new PrismaClient({ datasources: { db: { url: baseDatos.urlAplicacion } } });
    try {
      return await accion(cliente);
    } finally {
      await cliente.$disconnect();
    }
  }
}
