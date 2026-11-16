import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ORIGENES_INFORME, type RespuestaTablero } from '@sigaud/shared';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { periodoQueCierra } from '../../dominio/instantaneas.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';
import { TableroServicio } from './tablero.servicio.js';

export const NOMBRE_TRABAJO_INSTANTANEAS = 'indicadores.instantanea';

/** Alcances de la foto: toda la cooperativa y cada origen de informe, que son los filtros del dashboard. */
const ALCANCES = ['todos', ...ORIGENES_INFORME] as const;

/**
 * Fotografía mensual de los indicadores del dashboard. Un indicador describe un estado, no un evento: cuántos
 * hallazgos están vencidos hoy no dice cuántos lo estaban hace un mes, y reconstruirlo con las fechas solo es posible
 * para los hallazgos abiertos. Por eso el primer día de cada mes se guarda su valor, y el dashboard compara contra la
 * última foto (tabla de solo inserción, así una foto nunca se corrige después). La foto del mes se toma una sola vez:
 * si el servicio estuvo apagado ese día, se toma al arrancar y deja constancia del día real en `corte_el`.
 */
@Injectable()
export class InstantaneasServicio implements OnModuleInit {
  private readonly registro = new Logger(InstantaneasServicio.name);

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly tablero: TableroServicio,
    private readonly reloj: Reloj,
    private readonly trabajos: TrabajosServicio,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_INSTANTANEAS,
      // El día 1 de cada mes, antes del primer resumen del día; al arrancar también corre por si ese día no estaba.
      cron: '15 6 1 * *',
      alIniciar: true,
      manejador: async () => {
        const resumen = await this.tomar();
        this.registro.log(`Fotografía mensual de indicadores: ${JSON.stringify(resumen)}`);
      },
    });
  }

  /**
   * Toma la foto del mes que acaba de cerrar, si todavía no existe. Es idempotente: una segunda llamada no cambia
   * nada. Devuelve el periodo y cuántas filas nuevas guardó.
   */
  async tomar(): Promise<{ periodo: string; guardadas: number }> {
    const ahora = this.reloj.ahora();
    const hoy = formatearFechaNegocio(fechaDeNegocio(ahora, this.configuracion.zonaHoraria));
    const periodo = periodoQueCierra(hoy);

    const existentes = await this.prisma.instantaneaIndicador.groupBy({
      by: ['alcance'],
      where: { periodo },
    });
    const hechos = new Set(existentes.map((fila) => fila.alcance));
    let guardadas = 0;
    for (const alcance of ALCANCES) {
      if (hechos.has(alcance)) continue;
      const respuesta = await this.tablero.consultar(
        alcance === 'todos' ? {} : { origen: alcance },
        null,
      );
      const resultado = await this.prisma.instantaneaIndicador.createMany({
        data: this.filas(respuesta, periodo, alcance, hoy),
        skipDuplicates: true,
      });
      guardadas += resultado.count;
    }
    return { periodo, guardadas };
  }

  private filas(respuesta: RespuestaTablero, periodo: string, alcance: string, hoy: string) {
    return respuesta.indicadores.map((indicador) => ({
      periodo,
      clave: indicador.clave,
      alcance,
      valor: indicador.valor,
      numerador: indicador.base?.parte ?? null,
      denominador: indicador.base?.total ?? null,
      corteEl: new Date(`${hoy}T00:00:00Z`),
    }));
  }
}
