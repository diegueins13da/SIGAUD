import { Inject, Injectable } from '@nestjs/common';
import type { ClaveReglaAlerta } from '@sigaud/shared';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { BandejaSalidaServicio } from './bandeja-salida.servicio.js';
import { DestinatariosServicio, sinRepetidos } from './destinatarios.servicio.js';
import { NotificacionesAppServicio } from './notificaciones-app.servicio.js';
import { armarCorreoHtml, rellenarPlantilla, type ValoresPlantilla } from './plantilla-correo.js';

/** A quién va un aviso: los responsables de un cargo, las personas con ciertos roles y personas concretas. */
export interface DestinoAviso {
  readonly cargoId?: string;
  readonly roles?: readonly string[];
  readonly usuarioIds?: readonly (string | null | undefined)[];
  /** Personas que no reciben el aviso aunque estén en el destino, por ejemplo quien ejecutó la acción. */
  readonly excluirUsuarioIds?: readonly (string | null | undefined)[];
}

export interface EnlaceAviso {
  readonly texto: string;
  /** Ruta de la aplicación, por ejemplo `/hallazgos/<id>`; se une a la dirección pública de SIGAUD. */
  readonly ruta: string;
}

export interface AvisoPorRegla {
  readonly regla: ClaveReglaAlerta;
  /** Valores para los `{marcadores}` del asunto y del cuerpo de la regla. */
  readonly valores?: ValoresPlantilla;
  /** Uno o más párrafos con el caso concreto, a continuación del cuerpo de la regla. */
  readonly detalle?: string | readonly string[];
  readonly para: DestinoAviso;
  /** Usuario dueño del informe o del hallazgo: es a quien se refiere el rol «auditor» de la copia. */
  readonly duenoId?: string | null;
  readonly enlace?: EnlaceAviso;
  /** Evita repetir el mismo aviso (por ejemplo, la alerta del día para el mismo hallazgo). */
  readonly claveDeduplicacion?: string;
}

export interface AvisoDirecto {
  readonly asunto: string;
  readonly parrafos: readonly string[];
  readonly para: DestinoAviso;
  readonly enlace?: EnlaceAviso;
  readonly claveDeduplicacion?: string;
}

/**
 * Avisos por correo de la aplicación (RF-70, RF-71). Cada aviso se arma con la plantilla de su regla de alerta
 * (editable por la cooperativa), se escribe en el HTML accesible de `armarCorreoHtml` y sale por la bandeja de
 * salida **dentro de la misma transacción** que el cambio que lo origina: si el cambio se deshace, el correo no
 * sale (ADR-007). Una regla deshabilitada no envía nada.
 */
@Injectable()
export class AvisosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bandeja: BandejaSalidaServicio,
    private readonly destinatarios: DestinatariosServicio,
    private readonly campana: NotificacionesAppServicio,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  /** Avisa según una regla de alerta. Devuelve `true` si encoló el correo. */
  async avisarPorRegla(
    aviso: AvisoPorRegla,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<boolean> {
    const regla = await cliente.reglaAlerta.findUnique({ where: { clave: aviso.regla } });
    if (!regla?.habilitada) return false;
    const valores: ValoresPlantilla = {
      ...(regla.dias === null ? {} : { dias: regla.dias }),
      ...aviso.valores,
    };
    const { para, copia: copiaDelDestino } = await this.resolver(aviso.para, cliente);
    const copia = sinRepetidos([
      ...copiaDelDestino,
      ...(await this.resolverCopia(regla.rolesCopia, aviso.duenoId, cliente)),
    ]);
    return this.enviar(
      {
        tipo: aviso.regla,
        asunto: rellenarPlantilla(regla.asuntoPlantilla, valores),
        parrafos: [
          rellenarPlantilla(regla.cuerpoPlantilla, valores),
          ...(aviso.detalle === undefined
            ? []
            : typeof aviso.detalle === 'string'
              ? [aviso.detalle]
              : aviso.detalle),
        ],
        para,
        copia: copia.filter(
          (correo) => !para.some((p) => p.toLowerCase() === correo.toLowerCase()),
        ),
        ...(aviso.enlace ? { enlace: aviso.enlace } : {}),
        ...(aviso.claveDeduplicacion ? { claveDeduplicacion: aviso.claveDeduplicacion } : {}),
      },
      cliente,
    );
  }

  /** Avisa con un texto propio, para lo que ninguna regla de alerta cubre (avisos de sistema). */
  async avisarDirecto(
    aviso: AvisoDirecto,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<boolean> {
    const { para, copia } = await this.resolver(aviso.para, cliente);
    return this.enviar(
      {
        tipo: 'aviso',
        asunto: aviso.asunto,
        parrafos: aviso.parrafos,
        para,
        copia: copia.filter(
          (correo) => !para.some((p) => p.toLowerCase() === correo.toLowerCase()),
        ),
        ...(aviso.enlace ? { enlace: aviso.enlace } : {}),
        ...(aviso.claveDeduplicacion ? { claveDeduplicacion: aviso.claveDeduplicacion } : {}),
      },
      cliente,
    );
  }

  /** Marca como leído el aviso de campana que apuntaba a algo ya resuelto (por ejemplo, una solicitud aprobada). */
  async marcarResuelto(enlace: string, cliente: ClienteBaseDatos = this.prisma): Promise<void> {
    await this.campana.marcarResueltas(enlace, cliente);
  }

  /** Quién recibe el aviso y quién va en copia por ser el titular de un cargo que hoy cubre un suplente. */
  private async resolver(
    destino: DestinoAviso,
    cliente: ClienteBaseDatos,
  ): Promise<{ para: string[]; copia: string[] }> {
    const [deCargo, deRoles, deUsuarios, excluidos] = await Promise.all([
      destino.cargoId
        ? this.destinatarios.responsablesDeCargo(destino.cargoId, cliente)
        : { para: [], copia: [] },
      this.destinatarios.porRoles(destino.roles ?? [], cliente),
      this.destinatarios.deUsuarios(destino.usuarioIds ?? [], cliente),
      this.destinatarios.deUsuarios(destino.excluirUsuarioIds ?? [], cliente),
    ]);
    const fuera = new Set(excluidos.map((correo) => correo.toLowerCase()));
    const sinExcluidos = (correos: readonly string[]): string[] =>
      correos.filter((correo) => !fuera.has(correo.toLowerCase()));
    return {
      para: sinExcluidos(sinRepetidos([...deCargo.para, ...deRoles, ...deUsuarios])),
      copia: sinExcluidos(deCargo.copia),
    };
  }

  /** La copia de la regla: el rol «auditor» es el dueño del caso si se conoce; los demás roles, todas sus personas. */
  private async resolverCopia(
    roles: readonly string[],
    duenoId: string | null | undefined,
    cliente: ClienteBaseDatos,
  ): Promise<string[]> {
    const deRoles = roles.filter((rol) => !(rol === 'auditor' && duenoId));
    const [porRoles, dueno] = await Promise.all([
      this.destinatarios.porRoles(deRoles, cliente),
      roles.includes('auditor') && duenoId ? this.destinatarios.deUsuarios([duenoId], cliente) : [],
    ]);
    return sinRepetidos([...porRoles, ...dueno]);
  }

  private async enviar(
    datos: {
      tipo: string;
      asunto: string;
      parrafos: readonly string[];
      para: readonly string[];
      copia: readonly string[];
      enlace?: EnlaceAviso;
      claveDeduplicacion?: string;
    },
    cliente: ClienteBaseDatos,
  ): Promise<boolean> {
    if (datos.para.length === 0) return false;
    const organizacion = await cliente.organizacion.findUnique({
      where: { id: 1 },
      select: { nombre: true, nombreCorto: true },
    });
    const html = armarCorreoHtml({
      organizacion: organizacion?.nombreCorto ?? organizacion?.nombre ?? 'SIGAUD',
      titulo: datos.asunto,
      parrafos: datos.parrafos,
      ...(datos.enlace
        ? {
            enlace: {
              texto: datos.enlace.texto,
              url: `${this.configuracion.urlPublica.replace(/\/$/, '')}${datos.enlace.ruta}`,
            },
          }
        : {}),
    });
    const encolado = await this.bandeja.encolar(
      {
        destinatarios: datos.para,
        conCopia: datos.copia,
        asunto: datos.asunto,
        html,
        ...(datos.claveDeduplicacion ? { claveDeduplicacion: datos.claveDeduplicacion } : {}),
      },
      cliente,
    );
    // La campana repite el aviso para quienes tienen cuenta; si el correo era un repetido, tampoco se repite.
    if (encolado) {
      await this.campana.crearParaCorreos(
        [...datos.para, ...datos.copia],
        {
          tipo: datos.tipo,
          titulo: datos.asunto,
          cuerpo: datos.parrafos.join(' '),
          ...(datos.enlace ? { enlace: datos.enlace.ruta } : {}),
        },
        cliente,
      );
    }
    return encolado;
  }
}
