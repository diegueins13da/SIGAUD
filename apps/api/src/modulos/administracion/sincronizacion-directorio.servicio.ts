import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ESTADOS_HALLAZGO_CERRADO, type ResultadoSincronizacionDirectorio } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeNegocio } from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import { claveDeArea } from '../../dominio/cargo.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { ConfiguracionAutenticacionServicio } from '../autenticacion/configuracion-autenticacion.servicio.js';
import { LdapServicio, type PersonaDirectorio } from '../autenticacion/ldap.servicio.js';
import { SesionesServicio } from '../autenticacion/sesiones.servicio.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';

/** Nombre del trabajo programado. Corre cada 5 minutos y decide si ya toca sincronizar (ver `sincronizarSiToca`). */
export const NOMBRE_TRABAJO_SINCRONIZACION_DIRECTORIO = 'directorio.sincronizar';
const CADA_CINCO_MINUTOS = '*/5 * * * *';
const CLAVE_ROL_NUEVO = 'usuario';
const TIPO_AVISO_CAMBIO_RESPONSABLE = 'directorio.cambio_responsable';
const ESPERA_TRANSACCION_MS = 120_000;

/** Lo que una persona del directorio tiene a su cargo cuando la dan de baja. */
interface ResponsabilidadesPendientes {
  readonly hallazgos: {
    readonly id: string;
    readonly codigo: string;
    readonly levantadoPor: string | null;
  }[];
  readonly actividadesNormativas: number;
}

interface PersonaLocal {
  readonly id: string;
  readonly nombreUsuario: string;
  readonly origenAutenticacion: string;
  readonly activo: boolean;
}

/**
 * Sincroniza las personas del directorio activo (RF-02). Las cuentas `ldap` siguen al directorio: se crean las nuevas
 * con el rol Auditado, se actualizan sus datos y atributos, y se inactivan cuando el directorio las deshabilita o ya no
 * las trae. Una cuenta local con el mismo nombre no se toca: se reporta como conflicto para resolverla a mano.
 */
@Injectable()
export class SincronizacionDirectorioServicio implements OnModuleInit {
  private readonly log = new Logger(SincronizacionDirectorioServicio.name);
  private enCurso = false;

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly ldap: LdapServicio,
    private readonly configuracion: ConfiguracionAutenticacionServicio,
    private readonly sesiones: SesionesServicio,
    private readonly trabajos: TrabajosServicio,
    private readonly reloj: Reloj,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_SINCRONIZACION_DIRECTORIO,
      cron: CADA_CINCO_MINUTOS,
      manejador: async () => {
        await this.sincronizarSiToca();
      },
    });
  }

  /** Sincroniza solo si el directorio está habilitado y pasó el intervalo configurado desde la última vez. */
  async sincronizarSiToca(): Promise<ResultadoSincronizacionDirectorio | null> {
    const { ldap } = await this.configuracion.obtener();
    if (!ldap.habilitado) return null;
    const ultima = await this.prisma.usuario.findFirst({
      where: { origenAutenticacion: 'ldap', sincronizadoEn: { not: null } },
      orderBy: { sincronizadoEn: 'desc' },
      select: { sincronizadoEn: true },
    });
    const intervaloMs = ldap.minutosSincronizacion * 60_000;
    if (
      ultima?.sincronizadoEn &&
      this.reloj.ahora().getTime() - ultima.sincronizadoEn.getTime() < intervaloMs
    ) {
      return null;
    }
    return this.sincronizar(null);
  }

  /** Sincronización completa. `actor` es `null` cuando la hace el sistema (trabajo programado). */
  async sincronizar(actor: Actor | null): Promise<ResultadoSincronizacionDirectorio> {
    if (this.enCurso) {
      throw new ErrorDeNegocio('SINCRONIZACION_EN_CURSO', 'Ya hay una sincronización en curso');
    }
    this.enCurso = true;
    try {
      // Si el directorio no responde, el error sale tal cual: no se da de baja a nadie por una caída.
      const personas = await this.ldap.listarPersonas();
      return await this.aplicar(personas, actor);
    } finally {
      this.enCurso = false;
    }
  }

  private async aplicar(
    personas: readonly PersonaDirectorio[],
    actor: Actor | null,
  ): Promise<ResultadoSincronizacionDirectorio> {
    const ahora = this.reloj.ahora();
    const resultado = {
      creadas: 0,
      actualizadas: 0,
      desactivadas: 0,
      reactivadas: 0,
      conflictos: [] as string[],
      avisosCambioResponsable: 0,
      sincronizadoEn: ahora.toISOString(),
    };
    const dadasDeBaja: string[] = [];
    const cuentasDelDirectorio = new Set<string>();

    await this.prisma.$transaction(
      async (tx) => {
        const rol = await tx.rol.findUniqueOrThrow({ where: { clave: CLAVE_ROL_NUEVO } });
        const locales = await tx.usuario.findMany({
          select: { id: true, nombreUsuario: true, origenAutenticacion: true, activo: true },
        });
        const porNombre = new Map<string, PersonaLocal>(
          locales.map((u) => [u.nombreUsuario.toLowerCase(), u]),
        );

        for (const persona of personas) {
          const clave = persona.usuario.toLowerCase();
          cuentasDelDirectorio.add(clave);
          const existente = porNombre.get(clave);

          if (existente && existente.origenAutenticacion !== 'ldap') {
            resultado.conflictos.push(persona.usuario);
            continue;
          }
          if (!existente) {
            // Una persona deshabilitada en el directorio no se da de alta: solo se cuidan las que siguen activas.
            if (!persona.activa) continue;
            const nueva = await tx.usuario.create({
              data: {
                nombreUsuario: persona.usuario,
                nombreCompleto: persona.nombreCompleto ?? persona.usuario,
                correo: persona.correo,
                origenAutenticacion: 'ldap',
                idExterno: persona.dn,
                atributosDirectorio: persona.atributos,
                sincronizadoEn: ahora,
                creadoPor: actor?.usuarioId ?? null,
                // Nace activa y con el rol Usuario; su área sale del departamento del directorio (ADR-099).
                activo: true,
                rolUsuario: { create: { rolId: rol.id } },
              },
              select: { id: true },
            });
            porNombre.set(clave, {
              id: nueva.id,
              nombreUsuario: persona.usuario,
              origenAutenticacion: 'ldap',
              activo: false,
            });
            resultado.creadas += 1;
            await this.bitacora.registrar(
              {
                accion: 'usuario.sincronizado_desde_directorio',
                entidad: 'usuarios',
                entidadId: nueva.id,
                despues: { nombreUsuario: persona.usuario, origen: 'ldap', alta: true },
                actor,
              },
              tx,
            );
            continue;
          }

          // Activa mientras el directorio la tenga activa (ADR-099).
          const nuevoActivo = persona.activa;
          const cambioActivo = existente.activo !== nuevoActivo;
          await tx.usuario.update({
            where: { id: existente.id },
            data: {
              nombreCompleto: persona.nombreCompleto ?? existente.nombreUsuario,
              correo: persona.correo,
              idExterno: persona.dn,
              atributosDirectorio: persona.atributos,
              sincronizadoEn: ahora,
              activo: nuevoActivo,
              version: { increment: 1 },
            },
          });
          resultado.actualizadas += 1;
          if (cambioActivo && nuevoActivo) resultado.reactivadas += 1;
          if (cambioActivo && !nuevoActivo) {
            resultado.desactivadas += 1;
            dadasDeBaja.push(existente.id);
            await this.registrarBajaDeDirectorio(tx, existente.id, persona.usuario, actor);
          }
        }

        // Cuentas del directorio que ya no aparecen en la búsqueda: también se dan de baja en SIGAUD.
        const ausentes = locales.filter(
          (u) =>
            u.origenAutenticacion === 'ldap' &&
            u.activo &&
            !cuentasDelDirectorio.has(u.nombreUsuario.toLowerCase()),
        );
        for (const cuenta of ausentes) {
          resultado.desactivadas += 1;
          dadasDeBaja.push(cuenta.id);
          await tx.usuario.update({
            where: { id: cuenta.id },
            data: { activo: false, sincronizadoEn: ahora, version: { increment: 1 } },
          });
          await this.registrarBajaDeDirectorio(tx, cuenta.id, cuenta.nombreUsuario, actor);
        }

        if (dadasDeBaja.length > 0) {
          await tx.sesion.deleteMany({ where: { usuarioId: { in: dadasDeBaja } } });
        }
        for (const id of dadasDeBaja) {
          resultado.avisosCambioResponsable += await this.avisarSiTieneResponsabilidades(tx, id);
        }

        // Cada departamento del directorio es un área: nace sin titular y apagada para hallazgos (plan de áreas).
        // Si ya existe un área con ese nombre (aun dada de baja), no se crea otra.
        const departamentos = new Set(
          personas
            .filter((persona) => persona.activa)
            .map((persona) => persona.atributos.departamento?.trim() ?? '')
            .filter((departamento) => departamento !== ''),
        );
        if (departamentos.size > 0) {
          const existentes = await tx.cargo.findMany({
            select: { id: true, area: true, origen: true },
          });
          const claves = new Set(existentes.map((c) => claveDeArea(c.area)));
          // Un área que ya existía con el nombre de un departamento del directorio pasa a ser de origen AD (ADR-088).
          const idsDelDirectorio = existentes
            .filter(
              (c) =>
                departamentos.has(c.area) ||
                [...departamentos].some((d) => claveDeArea(d) === claveDeArea(c.area)),
            )
            .filter((c) => c.origen !== 'directorio')
            .map((c) => c.id);
          if (idsDelDirectorio.length > 0) {
            await tx.cargo.updateMany({
              where: { id: { in: idsDelDirectorio } },
              data: { origen: 'directorio' },
            });
          }
          for (const area of departamentos) {
            if (claves.has(claveDeArea(area))) continue;
            const cargo = await tx.cargo.create({
              data: { area, denominacion: '', usaParaHallazgos: false, origen: 'directorio' },
            });
            claves.add(claveDeArea(area));
            await this.bitacora.registrar(
              {
                accion: 'cargo.creado',
                entidad: 'cargos',
                entidadId: cargo.id,
                despues: { area, origen: 'directorio', usaParaHallazgos: false },
                actor,
              },
              tx,
            );
          }
        }

        await this.alinearAreasYRoles(tx, actor);

        await this.bitacora.registrar(
          {
            accion: 'directorio.sincronizado',
            entidad: 'usuarios',
            despues: {
              creadas: resultado.creadas,
              actualizadas: resultado.actualizadas,
              desactivadas: resultado.desactivadas,
              reactivadas: resultado.reactivadas,
              conflictos: resultado.conflictos.length,
            },
            actor,
          },
          tx,
        );
      },
      { timeout: ESPERA_TRANSACCION_MS },
    );

    this.log.log(
      `Directorio sincronizado: ${resultado.creadas} nuevas, ${resultado.actualizadas} actualizadas, ${resultado.desactivadas} dadas de baja`,
    );
    return resultado;
  }

  /**
   * Cada persona del directorio pertenece al área de su departamento, y tiene el rol Auditado solo si es responsable
   * de un área o suplente (ADR-099). Corre al final de la sincronización, cuando ya existen las áreas nuevas.
   */
  private async alinearAreasYRoles(tx: ClienteBaseDatos, actor: Actor | null): Promise<void> {
    const areas = await tx.cargo.findMany({
      where: { eliminadoEn: null },
      select: { id: true, area: true },
    });
    const idPorClave = new Map(areas.map((area) => [claveDeArea(area.area), area.id]));
    const cuentas = await tx.usuario.findMany({
      where: { origenAutenticacion: 'ldap' },
      select: {
        id: true,
        nombreUsuario: true,
        areaPertenenciaId: true,
        atributosDirectorio: true,
        rolUsuario: { select: { rol: { select: { clave: true } } } },
      },
    });
    for (const cuenta of cuentas) {
      const atributos = cuenta.atributosDirectorio;
      const departamento =
        atributos !== null && typeof atributos === 'object' && !Array.isArray(atributos)
          ? atributos.departamento
          : null;
      const idArea =
        typeof departamento === 'string' && departamento.trim() !== ''
          ? idPorClave.get(claveDeArea(departamento))
          : undefined;
      if (idArea !== undefined && idArea !== cuenta.areaPertenenciaId) {
        await tx.usuario.update({ where: { id: cuenta.id }, data: { areaPertenenciaId: idArea } });
      }
    }
    const responsables = new Set<string>([
      ...(
        await tx.titularCargo.findMany({
          where: { hasta: null, usuarioId: { not: null }, cargo: { eliminadoEn: null } },
          select: { usuarioId: true },
        })
      ).flatMap((titular) => (titular.usuarioId ? [titular.usuarioId] : [])),
      ...(
        await tx.suplencia.findMany({
          where: { terminadaEn: null, usuarioId: { not: null } },
          select: { usuarioId: true },
        })
      ).flatMap((suplencia) => (suplencia.usuarioId ? [suplencia.usuarioId] : [])),
    ]);
    const rolUsuario = await tx.rol.findUniqueOrThrow({ where: { clave: 'usuario' } });
    const rolAuditado = await tx.rol.findUniqueOrThrow({ where: { clave: 'auditado' } });
    for (const cuenta of cuentas) {
      const actual = cuenta.rolUsuario?.rol.clave;
      if (actual !== 'usuario' && actual !== 'auditado') continue;
      const destino = responsables.has(cuenta.id) ? 'auditado' : 'usuario';
      if (destino === actual) continue;
      await tx.rolUsuario.update({
        where: { usuarioId: cuenta.id },
        data: { rolId: destino === 'auditado' ? rolAuditado.id : rolUsuario.id },
      });
      await tx.sesion.deleteMany({ where: { usuarioId: cuenta.id } });
      await this.bitacora.registrar(
        {
          accion: 'usuario.rol_cambiado',
          entidad: 'usuarios',
          entidadId: cuenta.id,
          antes: { rol: actual },
          despues: { rol: destino, motivo: 'sincronización con el directorio' },
          actor,
        },
        tx,
      );
    }
  }

  private async registrarBajaDeDirectorio(
    tx: ClienteBaseDatos,
    usuarioId: string,
    nombreUsuario: string,
    actor: Actor | null,
  ): Promise<void> {
    await this.bitacora.registrar(
      {
        accion: 'usuario.dado_de_baja_por_directorio',
        entidad: 'usuarios',
        entidadId: usuarioId,
        despues: { nombreUsuario, activo: false },
        actor,
      },
      tx,
    );
  }

  /**
   * Si la persona dada de baja tenía hallazgos abiertos en su área o actividades normativas a su cargo, avisa a la
   * Jefatura de Auditoría y a quien levantó cada hallazgo, para que cambien el responsable. No reasigna nada.
   */
  private async avisarSiTieneResponsabilidades(
    tx: ClienteBaseDatos,
    usuarioId: string,
  ): Promise<number> {
    const pendientes = await this.responsabilidadesPendientes(tx, usuarioId);
    if (pendientes.hallazgos.length === 0 && pendientes.actividadesNormativas === 0) return 0;

    const jefatura = await tx.usuario.findMany({
      where: {
        activo: true,
        rolUsuario: { rol: { claveRolBase: 'jefatura_auditoria' } },
      },
      select: { id: true },
    });
    const destinatarios = new Set<string>([
      ...jefatura.map((u) => u.id),
      ...pendientes.hallazgos.flatMap((h) => (h.levantadoPor ? [h.levantadoPor] : [])),
    ]);
    if (destinatarios.size === 0) return 0;

    const persona = await tx.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { nombreCompleto: true },
    });
    const partes: string[] = [];
    if (pendientes.hallazgos.length > 0) {
      const codigos = pendientes.hallazgos.map((h) => h.codigo).join(', ');
      partes.push(`${pendientes.hallazgos.length} hallazgo(s) abiertos en su área (${codigos})`);
    }
    if (pendientes.actividadesNormativas > 0) {
      partes.push(`${pendientes.actividadesNormativas} actividad(es) normativa(s) a su cargo`);
    }
    const cuerpo = `${persona.nombreCompleto} ya no está activo en el directorio y tiene ${partes.join(' y ')}. Cambie el responsable antes de que siga el seguimiento.`;

    await tx.notificacion.createMany({
      data: [...destinatarios].map((usuarioDestinoId) => ({
        usuarioId: usuarioDestinoId,
        tipo: TIPO_AVISO_CAMBIO_RESPONSABLE,
        titulo: `Cambiar el responsable: ${persona.nombreCompleto} está inactivo`,
        cuerpo,
        enlace: '/personas',
      })),
    });
    return destinatarios.size;
  }

  private async responsabilidadesPendientes(
    tx: ClienteBaseDatos,
    usuarioId: string,
  ): Promise<ResponsabilidadesPendientes> {
    const titulares = await tx.titularCargo.findMany({
      where: { usuarioId, hasta: null },
      select: { cargoId: true },
    });
    const hallazgos =
      titulares.length === 0
        ? []
        : await tx.hallazgo.findMany({
            where: {
              eliminadoEn: null,
              cargoId: { in: titulares.map((t) => t.cargoId) },
              estado: { notIn: [...ESTADOS_HALLAZGO_CERRADO] as string[] },
            },
            select: { id: true, codigo: true, levantadoPor: true },
          });
    const actividadesNormativas = await tx.actividadNormativa.count({
      where: { activa: true, integranteResponsable: { usuarioId } },
    });
    return { hallazgos, actividadesNormativas };
  }
}
