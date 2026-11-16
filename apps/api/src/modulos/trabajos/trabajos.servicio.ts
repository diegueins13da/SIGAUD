import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { SaludServicio } from '../../salud/salud.servicio.js';

/** Un trabajo en segundo plano que un módulo registra (03 §6). */
export interface DefinicionTrabajo {
  /** Nombre en la forma `modulo.accion`, por ejemplo `correo.despachar`. */
  readonly nombre: string;
  /** Expresión cron para ejecutarlo de forma periódica (en la zona horaria configurada). */
  readonly cron?: string;
  /** Encola además una ejecución al arrancar el servicio (para trabajos idempotentes que no deben perder su día). */
  readonly alIniciar?: boolean;
  /** Lo que hace cada ejecución. Si lanza un error, pg-boss lo reintenta según la cola. */
  readonly manejador: (datos: unknown) => Promise<void>;
}

/** Esquema de PostgreSQL donde pg-boss guarda sus tablas, dentro de la misma base de SIGAUD (ADR-006). */
const ESQUEMA_COLAS = 'pgboss';
/** Cada cuántos segundos pregunta cada trabajador si hay trabajos nuevos. */
const INTERVALO_SONDEO_SEGUNDOS = 2;
/** Conexiones que pg-boss mantiene abiertas con la base. */
const CONEXIONES_DE_COLAS = 4;
const REINTENTOS_POR_DEFECTO = 2;
const ESPERA_REINTENTO_SEGUNDOS = 10;
const ESPERA_MAXIMA_CIERRE_MS = 10_000;

/**
 * Cola y programador de trabajos sobre PostgreSQL con pg-boss, sin Redis (ADR-006). Los módulos
 * registran sus trabajos en `onModuleInit`; el servicio los arranca cuando toda la aplicación
 * está lista y los detiene al cerrar.
 */
@Injectable()
export class TrabajosServicio implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly registro = new Logger(TrabajosServicio.name);
  private readonly definiciones = new Map<string, DefinicionTrabajo>();
  private pgBoss: PgBoss | undefined;

  constructor(
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
    private readonly salud: SaludServicio,
  ) {}

  /** Registra un trabajo. Debe llamarse antes de que arranque la aplicación. */
  registrar(definicion: DefinicionTrabajo): void {
    if (this.definiciones.has(definicion.nombre)) {
      throw new Error(`El trabajo ${definicion.nombre} ya está registrado`);
    }
    this.definiciones.set(definicion.nombre, definicion);
  }

  /** Encola una ejecución inmediata. `unicoPorSegundos` evita encolar el mismo trabajo en ráfaga. */
  async encolar(
    nombre: string,
    datos: object = {},
    opciones: { unicoPorSegundos?: number } = {},
  ): Promise<string | null> {
    if (!this.pgBoss) throw new Error('Los trabajos en segundo plano aún no están iniciados');
    return this.pgBoss.send(
      nombre,
      datos,
      opciones.unicoPorSegundos !== undefined
        ? { singletonSeconds: opciones.unicoPorSegundos }
        : undefined,
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.configuracion.urlBaseDatos) return;

    this.pgBoss = new PgBoss({
      connectionString: this.configuracion.urlBaseDatos,
      schema: ESQUEMA_COLAS,
      // Una cola de trabajos pequeña no necesita el grupo de 10 conexiones que trae pg-boss por defecto.
      max: CONEXIONES_DE_COLAS,
      application_name: 'sigaud-trabajos',
    });
    this.pgBoss.on('error', (error) => {
      this.registro.error(
        `Error en pg-boss: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
    await this.pgBoss.start();

    for (const definicion of this.definiciones.values()) {
      await this.pgBoss.createQueue(definicion.nombre, {
        retryLimit: REINTENTOS_POR_DEFECTO,
        retryDelay: ESPERA_REINTENTO_SEGUNDOS,
        retryBackoff: true,
      });
      await this.pgBoss.work(
        definicion.nombre,
        { pollingIntervalSeconds: INTERVALO_SONDEO_SEGUNDOS },
        async (trabajos) => {
          for (const trabajo of trabajos) await definicion.manejador(trabajo.data);
        },
      );
      if (definicion.cron) {
        await this.pgBoss.schedule(definicion.nombre, definicion.cron, null, {
          tz: this.configuracion.zonaHoraria,
        });
      }
      if (definicion.alIniciar) await this.pgBoss.send(definicion.nombre, {});
    }

    this.salud.registrar({
      nombre: 'trabajos',
      ejecutar: () => Promise.resolve({ estado: this.pgBoss ? 'activo' : 'caido' }),
    });
    this.registro.log(`Trabajos en segundo plano iniciados (${this.definiciones.size})`);
  }

  async onApplicationShutdown(): Promise<void> {
    const pgBoss = this.pgBoss;
    this.pgBoss = undefined;
    await pgBoss?.stop({ graceful: true, timeout: ESPERA_MAXIMA_CIERRE_MS });
  }
}
