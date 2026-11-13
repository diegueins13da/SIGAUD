import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ESTADOS_HALLAZGO_CERRADO,
  ESTADOS_HALLAZGO_CON_PLAZO,
  ESTADOS_HALLAZGO_SIN_PLAN,
  diasEntre,
  type ClaveReglaAlerta,
} from '@sigaud/shared';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';
import { AvisosServicio } from './avisos.servicio.js';

export const NOMBRE_TRABAJO_ALERTAS_DIARIAS = 'alertas.diarias';
export const NOMBRE_TRABAJO_RESUMEN_SEMANAL = 'alertas.resumen_semanal';

/** Cuántos avisos salieron en una pasada, por regla. */
export type ResumenAlertas = Partial<Record<ClaveReglaAlerta, number>>;

interface HallazgoAbierto {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly estado: string;
  readonly cargoId: string;
  readonly levantadoPor: string | null;
  readonly fechaCompromiso: string | null;
  readonly emitidoEn: Date | null;
}

const enlaceDelHallazgo = (id: string) => ({
  texto: 'Abrir el hallazgo',
  ruta: `/hallazgos/${id}`,
});

/**
 * Alertas programadas por correo (RF-70): cada mañana revisa los hallazgos abiertos y avisa de los que están
 * sin plan, por vencer, vencidos o escalados; cada lunes envía a cada área el resumen de sus hallazgos. Cada
 * aviso lleva una clave de deduplicación (hallazgo, regla y fecha compromiso), de modo que repetir la pasada o
 * reiniciar el servicio no reenvía lo ya avisado; una reprogramación abre un aviso nuevo.
 */
@Injectable()
export class AlertasServicio implements OnModuleInit {
  private readonly registro = new Logger(AlertasServicio.name);

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly avisos: AvisosServicio,
    private readonly reloj: Reloj,
    private readonly trabajos: TrabajosServicio,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_ALERTAS_DIARIAS,
      cron: '0 7 * * *',
      manejador: async () => {
        const resumen = await this.ejecutarDiarias();
        this.registro.log(`Alertas diarias: ${JSON.stringify(resumen)}`);
      },
    });
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_RESUMEN_SEMANAL,
      cron: '30 7 * * 1',
      manejador: async () => {
        const resumen = await this.ejecutarResumenSemanal();
        this.registro.log(`Resumen semanal: ${JSON.stringify(resumen)}`);
      },
    });
  }

  private diaDe(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  private async hallazgosAbiertos(): Promise<HallazgoAbierto[]> {
    const filas = await this.prisma.hallazgo.findMany({
      where: {
        eliminadoEn: null,
        estado: { notIn: [...ESTADOS_HALLAZGO_CERRADO] },
        informe: { estado: 'emitido', eliminadoEn: null },
      },
      orderBy: { codigo: 'asc' },
      select: {
        id: true,
        codigo: true,
        titulo: true,
        estado: true,
        cargoId: true,
        levantadoPor: true,
        fechaCompromiso: true,
        informe: { select: { emitidoEn: true } },
      },
    });
    return filas.map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      titulo: fila.titulo,
      estado: fila.estado,
      cargoId: fila.cargoId,
      levantadoPor: fila.levantadoPor,
      fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
      emitidoEn: fila.informe.emitidoEn,
    }));
  }

  /** Alertas del día: sin plan, por vencer, vencido y escalamiento. */
  async ejecutarDiarias(): Promise<ResumenAlertas> {
    const reglas = new Map(
      (await this.prisma.reglaAlerta.findMany({ where: { habilitada: true } })).map((regla) => [
        regla.clave,
        regla,
      ]),
    );
    const hoy = this.diaDe(this.reloj.ahora());
    const conteo = new Map<ClaveReglaAlerta, number>();
    const contar = (clave: ClaveReglaAlerta, enviado: boolean) => {
      if (enviado) conteo.set(clave, (conteo.get(clave) ?? 0) + 1);
    };

    for (const hallazgo of await this.hallazgosAbiertos()) {
      const comun = {
        para: { cargoId: hallazgo.cargoId },
        duenoId: hallazgo.levantadoPor,
        enlace: enlaceDelHallazgo(hallazgo.id),
      } as const;
      const fecha = hallazgo.fechaCompromiso;
      const caso = `Hallazgo ${hallazgo.codigo}: ${hallazgo.titulo}.`;

      const sinPlan = reglas.get('sin_plan_despues_de');
      if (
        sinPlan?.dias != null &&
        hallazgo.emitidoEn &&
        (ESTADOS_HALLAZGO_SIN_PLAN as readonly string[]).includes(hallazgo.estado)
      ) {
        const transcurridos = diasEntre(this.diaDe(hallazgo.emitidoEn), hoy);
        if (transcurridos >= sinPlan.dias) {
          contar(
            'sin_plan_despues_de',
            await this.avisos.avisarPorRegla({
              ...comun,
              regla: 'sin_plan_despues_de',
              valores: { codigo: hallazgo.codigo, dias: transcurridos },
              detalle: caso,
              claveDeduplicacion: `alerta:sin_plan:${hallazgo.id}`,
            }),
          );
        }
      }

      if (
        fecha === null ||
        !(ESTADOS_HALLAZGO_CON_PLAZO as readonly string[]).includes(hallazgo.estado)
      ) {
        continue;
      }
      const faltan = diasEntre(hoy, fecha);
      const porVencer = reglas.get('por_vencer');
      if (faltan >= 0 && porVencer?.dias != null && faltan <= porVencer.dias) {
        contar(
          'por_vencer',
          await this.avisos.avisarPorRegla({
            ...comun,
            regla: 'por_vencer',
            valores: { codigo: hallazgo.codigo, dias: faltan },
            detalle: `${caso} Fecha compromiso: ${fecha}.`,
            claveDeduplicacion: `alerta:por_vencer:${hallazgo.id}:${fecha}`,
          }),
        );
      }
      if (faltan < 0) {
        const vencidos = -faltan;
        contar(
          'vencido',
          await this.avisos.avisarPorRegla({
            ...comun,
            regla: 'vencido',
            valores: { codigo: hallazgo.codigo },
            detalle: `${caso} Fecha compromiso: ${fecha}.`,
            claveDeduplicacion: `alerta:vencido:${hallazgo.id}:${fecha}`,
          }),
        );
        const escalamiento = reglas.get('escalamiento_vencido');
        if (escalamiento?.dias != null && vencidos >= escalamiento.dias) {
          contar(
            'escalamiento_vencido',
            await this.avisos.avisarPorRegla({
              ...comun,
              regla: 'escalamiento_vencido',
              valores: { codigo: hallazgo.codigo },
              detalle: `${caso} Fecha compromiso: ${fecha}, vencido hace ${vencidos} días.`,
              claveDeduplicacion: `alerta:escalamiento:${hallazgo.id}:${fecha}`,
            }),
          );
        }
      }
    }
    return Object.fromEntries(conteo);
  }

  /** Resumen del lunes: a cada área, sus hallazgos abiertos con el estado de su plazo. */
  async ejecutarResumenSemanal(): Promise<ResumenAlertas> {
    const regla = await this.prisma.reglaAlerta.findUnique({ where: { clave: 'resumen_semanal' } });
    if (!regla?.habilitada) return {};
    const porVencer = await this.prisma.reglaAlerta.findUnique({ where: { clave: 'por_vencer' } });
    const diasProximos = porVencer?.dias ?? 15;
    const hoy = this.diaDe(this.reloj.ahora());

    const porCargo = new Map<string, HallazgoAbierto[]>();
    for (const hallazgo of await this.hallazgosAbiertos()) {
      porCargo.set(hallazgo.cargoId, [...(porCargo.get(hallazgo.cargoId) ?? []), hallazgo]);
    }
    let enviados = 0;
    for (const [cargoId, hallazgos] of porCargo) {
      const lineas = hallazgos.map((hallazgo) => {
        const fecha = hallazgo.fechaCompromiso;
        let plazo = 'sin fecha compromiso';
        if (fecha !== null) {
          const faltan = diasEntre(hoy, fecha);
          if (faltan < 0) plazo = `vencido hace ${-faltan} días (${fecha})`;
          else if (faltan <= diasProximos) plazo = `vence en ${faltan} días (${fecha})`;
          else plazo = `vence el ${fecha}`;
        }
        return `${hallazgo.codigo} · ${hallazgo.titulo} — ${plazo}`;
      });
      const enviado = await this.avisos.avisarPorRegla({
        regla: 'resumen_semanal',
        para: { cargoId },
        detalle: [`Hallazgos abiertos: ${hallazgos.length}.`, ...lineas],
        enlace: { texto: 'Ver los hallazgos', ruta: '/hallazgos' },
        claveDeduplicacion: `resumen:${cargoId}:${hoy}`,
      });
      if (enviado) enviados += 1;
    }
    return enviados > 0 ? { resumen_semanal: enviados } : {};
  }
}
