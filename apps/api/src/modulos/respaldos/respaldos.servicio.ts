/* eslint-disable security/detect-non-literal-fs-filename -- las rutas salen de la configuración del servicio, no de datos de la persona */
import { existsSync } from 'node:fs';
import { access, constants, mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  PATRON_HORA_RESPALDO,
  type EntradaConfiguracionRespaldos,
  type RespuestaConfiguracionRespaldos,
  type ResultadoVerificacionRespaldo,
  type ResumenRespaldo,
} from '@sigaud/shared';
import { z } from 'zod';
import type { Actor } from '../../comun/actor.js';
import {
  cifrarArchivo,
  descifrarArchivo,
  ErrorDeFrase,
  huellaDeArchivo,
} from '../../comun/cifrado-archivo.js';
import { CifradoServicio } from '../../comun/cifrado.js';
import {
  ErrorAplicacion,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
} from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio, horaDeNegocio } from '../../comun/fechas.js';
import {
  ejecutarProceso,
  localizarHerramientaPostgres,
} from '../../comun/herramientas-postgres.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  datosDeConexion,
  MINUTOS_PARA_DAR_POR_INTERRUMPIDO,
  nombreArchivoConfiguracion,
  nombreArchivoRespaldo,
  respaldosAConservar,
  seAgotaronLosIntentos,
  tocaRespaldoAutomatico,
} from '../../dominio/respaldos.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';

export const NOMBRE_TRABAJO_RESPALDOS = 'respaldos.programado';
const CLAVE_CONFIGURACION = 'respaldos';
const CONTEXTO_CIFRADO_FRASE = 'configuracion_sistema:respaldos:frase';
const NOMBRE_ARCHIVO_CONFIGURACION_INSTALACION = 'sigaud.configuracion.json';
const MAXIMO_LISTADO = 100;
const LARGO_MAXIMO_ERROR = 600;

const esquemaGuardado = z.object({
  activo: z.boolean().default(true),
  hora: z.string().regex(PATRON_HORA_RESPALDO).default('01:00'),
  conservarDiarios: z.number().int().min(1).max(365).default(30),
  conservarMensuales: z.number().int().min(0).max(120).default(12),
  carpeta: z.string().nullable().default(null),
  cifrar: z.boolean().default(false),
  fraseCifrada: z.string().optional(),
});
type ConfiguracionGuardada = z.infer<typeof esquemaGuardado>;

/** Una ruta de red o de disco completa: `\\NAS\carpeta`, `C:\datos` o `/mnt/auditoria`. */
const RUTA_ABSOLUTA = /^(\\\\[^\\]+\\|[a-z]:[\\/]|\/)/i;

const aTexto = (valor: unknown): string => (valor instanceof Error ? valor.message : String(valor));

/**
 * Respaldos de la base de datos (RNF-04, 10 §6). Cada día, pasada la hora configurada, saca una copia con `pg_dump`,
 * comprueba que `pg_restore` la pueda leer, la cifra si el Administrador definió una frase, registra su huella
 * SHA-256 y aplica la retención (los últimos N días y el último de cada uno de los M meses). Si no se logra tras
 * varios intentos, avisa por correo al Administrador. Restaurar es una acción deliberada y siempre en una base nueva
 * (`npm run bd:restaurar`): desde la aplicación no se puede sobrescribir la base en uso.
 */
@Injectable()
export class RespaldosServicio implements OnModuleInit {
  private readonly registro = new Logger(RespaldosServicio.name);
  private versionHerramienta: string | null | undefined;

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisos: AvisosServicio,
    private readonly cifrado: CifradoServicio,
    private readonly trabajos: TrabajosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_RESPALDOS,
      // Cada 10 minutos decide si toca: así un servicio que estuvo apagado a la hora del respaldo lo hace al volver.
      cron: '*/10 * * * *',
      manejador: async () => {
        await this.ejecutarSiCorresponde();
      },
    });
  }

  // ───── Configuración ─────

  private async leerConfiguracion(): Promise<ConfiguracionGuardada> {
    const fila = await this.prisma.configuracionSistema.findUnique({
      where: { clave: CLAVE_CONFIGURACION },
    });
    const analizado = esquemaGuardado.safeParse(fila?.valor ?? {});
    return analizado.success ? analizado.data : esquemaGuardado.parse({});
  }

  private carpetaEfectiva(configuracion: ConfiguracionGuardada): string {
    return configuracion.carpeta ?? path.join(this.configuracion.directorioDatos, 'respaldos');
  }

  private async versionDePgDump(): Promise<string | null> {
    if (this.versionHerramienta !== undefined) return this.versionHerramienta;
    const ruta = localizarHerramientaPostgres('pg_dump');
    if (!ruta) return null;
    try {
      const resultado = await ejecutarProceso(ruta, ['--version'], { tiempoMaximoMs: 15_000 });
      this.versionHerramienta = resultado.codigoSalida === 0 ? resultado.salida.trim() : null;
    } catch {
      this.versionHerramienta = null;
    }
    return this.versionHerramienta;
  }

  async obtenerConfiguracion(): Promise<RespuestaConfiguracionRespaldos> {
    const guardada = await this.leerConfiguracion();
    const version = await this.versionDePgDump();
    return {
      activo: guardada.activo,
      hora: guardada.hora,
      conservarDiarios: guardada.conservarDiarios,
      conservarMensuales: guardada.conservarMensuales,
      carpeta: guardada.carpeta,
      carpetaEfectiva: this.carpetaEfectiva(guardada),
      cifrar: guardada.cifrar,
      tieneFrase: guardada.fraseCifrada !== undefined,
      herramientasDisponibles:
        version !== null && localizarHerramientaPostgres('pg_restore') !== undefined,
      versionHerramienta: version,
    };
  }

  async guardarConfiguracion(entrada: EntradaConfiguracionRespaldos, actor: Actor): Promise<void> {
    const actual = await this.leerConfiguracion();
    if (entrada.cifrar && entrada.frase === undefined && actual.fraseCifrada === undefined) {
      throw new ErrorDeNegocio('RESPALDO_SIN_FRASE', 'Falta la frase para cifrar los respaldos');
    }
    if (entrada.carpeta !== null) {
      if (!RUTA_ABSOLUTA.test(entrada.carpeta)) {
        throw new ErrorDeValidacion({ carpeta: 'Indique la ruta completa de la carpeta' });
      }
      await this.comprobarCarpeta(entrada.carpeta);
    }

    const fraseCifrada =
      entrada.frase !== undefined
        ? this.cifrado
            .cifrar(Buffer.from(entrada.frase, 'utf-8'), CONTEXTO_CIFRADO_FRASE)
            .toString('base64')
        : actual.fraseCifrada;
    const siguiente: ConfiguracionGuardada = {
      activo: entrada.activo,
      hora: entrada.hora,
      conservarDiarios: entrada.conservarDiarios,
      conservarMensuales: entrada.conservarMensuales,
      carpeta: entrada.carpeta,
      cifrar: entrada.cifrar,
      ...(fraseCifrada !== undefined ? { fraseCifrada } : {}),
    };
    const valor = siguiente as Prisma.InputJsonObject;
    const resumir = (c: ConfiguracionGuardada) => ({
      activo: c.activo,
      hora: c.hora,
      conservarDiarios: c.conservarDiarios,
      conservarMensuales: c.conservarMensuales,
      carpeta: c.carpeta,
      cifrar: c.cifrar,
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.configuracionSistema.upsert({
        where: { clave: CLAVE_CONFIGURACION },
        create: {
          clave: CLAVE_CONFIGURACION,
          valor,
          cifrado: true,
          actualizadoPor: actor.usuarioId,
        },
        update: { valor, cifrado: true, actualizadoPor: actor.usuarioId },
      });
      await this.bitacora.registrar(
        {
          accion: 'respaldos.configuracion_actualizada',
          entidad: 'configuracion_sistema',
          entidadId: CLAVE_CONFIGURACION,
          antes: resumir(actual),
          despues: { ...resumir(siguiente), fraseCambiada: entrada.frase !== undefined },
          actor,
        },
        tx,
      );
    });
  }

  /** Crea la carpeta si no existe y comprueba que el servicio pueda escribir en ella. */
  private async comprobarCarpeta(carpeta: string): Promise<void> {
    try {
      await mkdir(carpeta, { recursive: true });
      await access(carpeta, constants.W_OK);
    } catch {
      throw new ErrorDeValidacion({
        carpeta: 'SIGAUD no puede escribir en esa carpeta: revise que exista y sus permisos',
      });
    }
  }

  // ───── Consulta ─────

  async listar(): Promise<ResumenRespaldo[]> {
    const filas = await this.prisma.respaldo.findMany({
      orderBy: { iniciadoEn: 'desc' },
      take: MAXIMO_LISTADO,
    });
    const idsPersonas = [
      ...new Set(filas.flatMap((f) => (f.solicitadoPor ? [f.solicitadoPor] : []))),
    ];
    const personas = await this.prisma.usuario.findMany({
      where: { id: { in: idsPersonas } },
      select: { id: true, nombreCompleto: true },
    });
    const nombres = new Map(personas.map((p) => [p.id, p.nombreCompleto]));
    return filas.map((fila) => ({
      id: fila.id,
      iniciadoEn: fila.iniciadoEn.toISOString(),
      terminadoEn: fila.terminadoEn?.toISOString() ?? null,
      origen: fila.origen === 'manual' ? 'manual' : 'automatico',
      estado: fila.estado === 'correcto' || fila.estado === 'fallido' ? fila.estado : 'en_curso',
      archivo: fila.archivo,
      tamanoBytes: fila.tamanoBytes === null ? null : Number(fila.tamanoBytes),
      sha256: fila.sha256,
      cifrado: fila.cifrado,
      incluyeConfiguracion: fila.incluyeConfiguracion,
      error: fila.error,
      eliminado: fila.eliminadoEn !== null,
      solicitadoPor: fila.solicitadoPor ? (nombres.get(fila.solicitadoPor) ?? null) : null,
    }));
  }

  // ───── Ejecución ─────

  /** Lo que corre cada 10 minutos: hace el respaldo del día si ya es hora y todavía no hay uno correcto. */
  async ejecutarSiCorresponde(): Promise<boolean> {
    const configuracion = await this.leerConfiguracion();
    if (!configuracion.activo) return false;

    const ahora = this.reloj.ahora();
    const zona = this.configuracion.zonaHoraria;
    const hoy = formatearFechaNegocio(fechaDeNegocio(ahora, zona));
    const recientes = await this.prisma.respaldo.findMany({
      where: {
        origen: 'automatico',
        iniciadoEn: { gte: new Date(ahora.getTime() - 36 * 60 * 60 * 1000) },
      },
      select: { estado: true, iniciadoEn: true },
    });
    const deHoy = recientes.filter(
      (r) => formatearFechaNegocio(fechaDeNegocio(r.iniciadoEn, zona)) === hoy,
    );
    const toca = tocaRespaldoAutomatico({
      horaActual: horaDeNegocio(ahora, zona),
      horaConfigurada: configuracion.hora,
      hayCorrectoHoy: deHoy.some((r) => r.estado === 'correcto'),
      intentosHoy: deHoy.length,
    });
    if (!toca) return false;
    // Un respaldo en curso (por ejemplo, uno manual) ocupa el turno: se vuelve a decidir en 10 minutos.
    if (await this.hayRespaldoEnCurso()) return false;

    try {
      await this.ejecutar('automatico', null);
      return true;
    } catch (error) {
      this.registro.error(`El respaldo automático falló: ${aTexto(error)}`);
      if (seAgotaronLosIntentos(deHoy.length + 1)) await this.avisarFallo(hoy, aTexto(error));
      return false;
    }
  }

  private async hayRespaldoEnCurso(): Promise<boolean> {
    // Uno que quedó «en curso» porque el servicio se reinició a la mitad no puede bloquear a los siguientes.
    await this.prisma.respaldo.updateMany({
      where: {
        estado: 'en_curso',
        iniciadoEn: {
          lt: new Date(this.reloj.ahora().getTime() - MINUTOS_PARA_DAR_POR_INTERRUMPIDO * 60_000),
        },
      },
      data: {
        estado: 'fallido',
        terminadoEn: this.reloj.ahora(),
        error: 'El servicio se detuvo antes de terminar el respaldo',
      },
    });
    return (await this.prisma.respaldo.count({ where: { estado: 'en_curso' } })) > 0;
  }

  /** Hace un respaldo ahora. Devuelve el registro creado; si falla, lanza `RESPALDO_FALLIDO` con el motivo. */
  async ejecutar(origen: 'automatico' | 'manual', actor: Actor | null): Promise<ResumenRespaldo> {
    if (await this.hayRespaldoEnCurso()) {
      throw new ErrorDeNegocio('RESPALDO_EN_CURSO', 'Ya hay un respaldo en curso');
    }
    const configuracion = await this.leerConfiguracion();
    const frase = this.frase(configuracion);
    const cifrar = configuracion.cifrar && frase !== undefined;
    const carpeta = this.carpetaEfectiva(configuracion);
    const inicio = this.reloj.ahora();
    const nombre = nombreArchivoRespaldo(inicio, cifrar);
    const archivoFinal = path.join(carpeta, nombre);
    const parcial = `${archivoFinal}.parcial`;
    const archivoConfiguracion = path.join(
      this.configuracion.directorioDatos,
      NOMBRE_ARCHIVO_CONFIGURACION_INSTALACION,
    );
    const urlBase = this.configuracion.urlRespaldos ?? this.configuracion.urlBaseDatos;

    // Se registra desde el principio: si algo falta (herramientas, frase), también queda constancia del intento.
    const fila = await this.prisma.respaldo.create({
      data: {
        iniciadoEn: inicio,
        origen,
        estado: 'en_curso',
        cifrado: cifrar,
        solicitadoPor: actor?.usuarioId ?? null,
      },
    });

    try {
      const pgDump = localizarHerramientaPostgres('pg_dump');
      const pgRestore = localizarHerramientaPostgres('pg_restore');
      if (!pgDump || !pgRestore) {
        throw new ErrorDeNegocio(
          'RESPALDO_HERRAMIENTA_NO_ENCONTRADA',
          'No se encontró pg_dump o pg_restore en el servidor',
        );
      }
      if (configuracion.cifrar && frase === undefined) {
        throw new ErrorDeNegocio('RESPALDO_SIN_FRASE', 'Falta la frase para cifrar los respaldos');
      }
      if (!urlBase) throw new Error('No hay base de datos configurada');
      await mkdir(carpeta, { recursive: true });
      const datos = datosDeConexion(urlBase);
      const volcado = await ejecutarProceso(
        pgDump,
        [
          '--format=custom',
          '--no-password',
          '--host',
          datos.anfitrion,
          '--port',
          datos.puerto,
          '--username',
          datos.usuario,
          '--file',
          parcial,
          datos.baseDatos,
        ],
        { entorno: datos.contrasena !== undefined ? { PGPASSWORD: datos.contrasena } : {} },
      );
      if (volcado.codigoSalida !== 0) {
        throw new Error(`pg_dump terminó con error: ${volcado.errores.trim()}`);
      }

      // Un respaldo que no se puede leer no sirve: se comprueba antes de darlo por bueno.
      const lectura = await ejecutarProceso(pgRestore, ['--list', parcial], {
        tiempoMaximoMs: 10 * 60_000,
      });
      if (lectura.codigoSalida !== 0 || lectura.salida.trim() === '') {
        throw new Error(`El respaldo no pasó la verificación: ${lectura.errores.trim()}`);
      }

      if (cifrar) {
        await cifrarArchivo(parcial, archivoFinal, frase);
        await rm(parcial, { force: true });
      } else {
        await rename(parcial, archivoFinal);
      }

      let incluyeConfiguracion = false;
      // La configuración trae la clave maestra y las contraseñas de conexión: solo se copia cifrada.
      if (cifrar && existsSync(archivoConfiguracion)) {
        await cifrarArchivo(archivoConfiguracion, nombreArchivoConfiguracion(archivoFinal), frase);
        incluyeConfiguracion = true;
      }

      const sha256 = await huellaDeArchivo(archivoFinal);
      const tamano = (await stat(archivoFinal)).size;
      const terminado = this.reloj.ahora();
      await this.prisma.$transaction(async (tx) => {
        await tx.respaldo.update({
          where: { id: fila.id },
          data: {
            estado: 'correcto',
            terminadoEn: terminado,
            archivo: nombre,
            tamanoBytes: BigInt(tamano),
            sha256,
            incluyeConfiguracion,
          },
        });
        await this.bitacora.registrar(
          {
            accion: 'respaldo.creado',
            entidad: 'respaldos',
            entidadId: fila.id,
            despues: { origen, archivo: nombre, tamanoBytes: tamano, sha256, cifrado: cifrar },
            actor,
          },
          tx,
        );
      });
    } catch (error) {
      await rm(parcial, { force: true });
      const mensaje = this.limpiarError(aTexto(error), urlBase);
      await this.prisma.$transaction(async (tx) => {
        await tx.respaldo.update({
          where: { id: fila.id },
          data: { estado: 'fallido', terminadoEn: this.reloj.ahora(), error: mensaje },
        });
        await this.bitacora.registrar(
          {
            accion: 'respaldo.fallido',
            entidad: 'respaldos',
            entidadId: fila.id,
            despues: { origen, error: mensaje },
            actor,
          },
          tx,
        );
      });
      if (error instanceof ErrorAplicacion) throw error;
      throw new ErrorDeNegocio('RESPALDO_FALLIDO', mensaje, { respaldoId: fila.id });
    }

    // Que la limpieza de respaldos viejos falle no invalida el respaldo que acaba de salir bien.
    try {
      await this.aplicarRetencion(configuracion, carpeta);
    } catch (error) {
      this.registro.error(`No se pudo aplicar la retención de respaldos: ${aTexto(error)}`);
    }

    const resumen = (await this.listar()).find((r) => r.id === fila.id);
    if (!resumen) throw new Error('No se encontró el respaldo recién creado');
    return resumen;
  }

  private frase(configuracion: ConfiguracionGuardada): string | undefined {
    if (configuracion.fraseCifrada === undefined) return undefined;
    return this.cifrado
      .descifrar(Buffer.from(configuracion.fraseCifrada, 'base64'), CONTEXTO_CIFRADO_FRASE)
      .toString('utf-8');
  }

  /** Recorta el mensaje y le quita la contraseña de conexión por si la herramienta la repitiera. */
  private limpiarError(mensaje: string, urlBase: string | undefined): string {
    let limpio = mensaje;
    let contrasena: string | undefined;
    try {
      contrasena = urlBase ? datosDeConexion(urlBase).contrasena : undefined;
    } catch {
      contrasena = undefined;
    }
    if (contrasena) limpio = limpio.replaceAll(contrasena, '***');
    return limpio.trim().slice(-LARGO_MAXIMO_ERROR);
  }

  // ───── Retención ─────

  private async aplicarRetencion(
    configuracion: ConfiguracionGuardada,
    carpeta: string,
  ): Promise<void> {
    const zona = this.configuracion.zonaHoraria;
    const correctos = await this.prisma.respaldo.findMany({
      where: { estado: 'correcto', eliminadoEn: null },
      select: { id: true, archivo: true, iniciadoEn: true },
    });
    const conservar = respaldosAConservar(
      correctos.map((r) => ({
        id: r.id,
        iniciadoEn: r.iniciadoEn,
        fecha: formatearFechaNegocio(fechaDeNegocio(r.iniciadoEn, zona)),
      })),
      configuracion.conservarDiarios,
      configuracion.conservarMensuales,
    );
    const sobran = correctos.filter((r) => !conservar.has(r.id));
    for (const respaldo of sobran) {
      if (respaldo.archivo) {
        const ruta = path.join(carpeta, path.basename(respaldo.archivo));
        // El nombre lo generó SIGAUD (`nombreArchivoRespaldo`) y se reduce a su nombre de archivo.
        await rm(ruta, { force: true });
        await rm(nombreArchivoConfiguracion(ruta), { force: true });
      }
      await this.prisma.respaldo.update({
        where: { id: respaldo.id },
        data: { eliminadoEn: this.reloj.ahora() },
      });
    }
    if (sobran.length > 0) {
      await this.bitacora.registrar({
        accion: 'respaldo.retencion_aplicada',
        entidad: 'respaldos',
        despues: { eliminados: sobran.map((r) => r.archivo) },
        actor: null,
      });
    }
  }

  // ───── Verificación ─────

  /** Comprueba que el archivo siga igual (huella) y que `pg_restore` pueda leerlo, sin restaurar nada. */
  async verificar(id: string, actor: Actor): Promise<ResultadoVerificacionRespaldo> {
    const fila = await this.prisma.respaldo.findUnique({ where: { id } });
    if (!fila) throw new ErrorNoEncontrado('El respaldo no existe');
    if (fila.estado !== 'correcto' || fila.eliminadoEn !== null || !fila.archivo || !fila.sha256) {
      throw new ErrorDeNegocio('RESPALDO_NO_DISPONIBLE', 'El archivo del respaldo ya no existe');
    }
    const configuracion = await this.leerConfiguracion();
    const ruta = path.join(this.carpetaEfectiva(configuracion), path.basename(fila.archivo));
    if (!existsSync(ruta)) {
      throw new ErrorDeNegocio('RESPALDO_NO_DISPONIBLE', 'El archivo del respaldo ya no existe');
    }

    const huellaCorrecta = (await huellaDeArchivo(ruta)) === fila.sha256;
    let contenidoLegible: boolean | null = null;
    let detalle = huellaCorrecta
      ? 'La huella SHA-256 coincide con la registrada al crear el respaldo.'
      : 'La huella SHA-256 NO coincide: el archivo cambió desde que se creó.';

    const pgRestore = localizarHerramientaPostgres('pg_restore');
    if (huellaCorrecta && pgRestore) {
      let plano = ruta;
      let temporal: string | undefined;
      try {
        if (fila.cifrado) {
          const frase = this.frase(configuracion);
          if (frase === undefined) throw new ErrorDeFrase();
          temporal = `${ruta}.verificacion`;
          await descifrarArchivo(ruta, temporal, frase);
          plano = temporal;
        }
        const lectura = await ejecutarProceso(pgRestore, ['--list', plano], {
          tiempoMaximoMs: 10 * 60_000,
        });
        contenidoLegible = lectura.codigoSalida === 0 && lectura.salida.trim() !== '';
        detalle += contenidoLegible
          ? ' El contenido se puede leer con pg_restore.'
          : ' pg_restore no pudo leer el contenido.';
      } catch (error) {
        contenidoLegible = false;
        detalle +=
          error instanceof ErrorDeFrase
            ? ' No se pudo descifrar: la frase guardada ya no coincide con la del respaldo.'
            : ' No se pudo comprobar el contenido.';
      } finally {
        if (temporal) await rm(temporal, { force: true });
      }
    } else if (huellaCorrecta) {
      detalle += ' No se encontró pg_restore para comprobar el contenido.';
    }

    await this.bitacora.registrar({
      accion: 'respaldo.verificado',
      entidad: 'respaldos',
      entidadId: id,
      despues: { huellaCorrecta, contenidoLegible },
      actor,
    });
    return { huellaCorrecta, contenidoLegible, detalle };
  }

  // ───── Aviso ─────

  private async avisarFallo(hoy: string, motivo: string): Promise<void> {
    await this.avisos.avisarDirecto({
      asunto: 'SIGAUD no pudo hacer el respaldo de la base de datos',
      parrafos: [
        `El respaldo automático del ${hoy} falló en todos sus intentos.`,
        `Motivo: ${motivo.slice(-300)}`,
        'Mientras no se resuelva, la cooperativa queda sin una copia reciente. Revise la carpeta de respaldos, el espacio en disco y la conexión con PostgreSQL.',
      ],
      para: { roles: ['administrador'] },
      enlace: { texto: 'Ver los respaldos', ruta: '/administracion/respaldos' },
      claveDeduplicacion: `respaldo_fallido:${hoy}`,
    });
  }
}
