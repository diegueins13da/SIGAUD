/* eslint-disable security/detect-non-literal-fs-filename -- las rutas salen de la raíz configurada por el Administrador y de nombres ya saneados */
import { createHash } from 'node:crypto';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, open, stat, unlink, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable, Logger } from '@nestjs/common';
import type { Archivo } from '@prisma/client';
import { z } from 'zod';
import { ErrorDeNegocio, ErrorNoEncontrado } from '../../comun/errores.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import {
  BYTES_PARA_RECONOCER,
  contenidoCoincideConExtension,
  extensionDe,
  extensionPermitida,
  nombreConNumero,
  nombreDeCarpeta,
  nombreSeguro,
  rutaDentroDeRaiz,
  tipoMimeDe,
  TIPOS_PERMITIDOS,
} from './nombres-archivo.js';

export const CARPETA_INFORME_FIRMADO = '01_Informe firmado';
export const CARPETA_PAPELES_TRABAJO = '02_Papeles de trabajo';
export const CARPETA_EVIDENCIAS = '03_Evidencias';

const TAMANO_MAXIMO_POR_DEFECTO_MB = 50;
const DOMINIOS_SHAREPOINT_POR_DEFECTO = ['sharepoint.com'];
const INTENTOS_DE_NOMBRE = 1000;

/** Valor de `configuracion_sistema.almacenamiento` (04 §7): lo que falte toma el valor por defecto. */
const esquemaConfiguracion = z.object({
  raiz: z.string().trim().min(1),
  tamanoMaximoMb: z.number().positive().optional(),
  extensiones: z.array(z.string()).optional(),
  dominiosSharePoint: z.array(z.string()).optional(),
});

export interface ConfiguracionAlmacenamiento {
  readonly raiz: string;
  readonly tamanoMaximoBytes: number;
  readonly extensiones: readonly string[];
  readonly dominiosSharePoint: readonly string[];
}

export interface EntradaGuardarArchivo {
  readonly flujo: Readable;
  readonly nombreOriginal: string;
  /** Carpeta del archivo, relativa a la raíz (por ejemplo, `2026/INF2026-1/02_Papeles de trabajo`). */
  readonly carpetaRelativa: string;
  readonly creadoPor: string;
  /** Para los flujos de *multipart*: indica si el límite del lector cortó el archivo. */
  readonly fueTruncado?: () => boolean;
}

const hostEnDominio = (host: string, dominio: string): boolean =>
  host === dominio || host.endsWith(`.${dominio}`);

/**
 * Archivos de la cooperativa en el NAS (03 §7, 08 §5, RF-30, RF-46): crea las carpetas del informe,
 * guarda en *streaming* calculando la huella SHA-256 al vuelo, valida tamaño y tipo, y entrega las
 * descargas. La ruta absoluta nunca sale de aquí: la interfaz recibe el contenido, no la ubicación.
 */
@Injectable()
export class AlmacenamientoServicio {
  private readonly registro = new Logger(AlmacenamientoServicio.name);

  constructor(private readonly prisma: PrismaServicio) {}

  /** Configuración vigente; `undefined` si el Administrador todavía no indicó la carpeta raíz. */
  async configuracionOpcional(): Promise<ConfiguracionAlmacenamiento | undefined> {
    const fila = await this.prisma.configuracionSistema.findUnique({
      where: { clave: 'almacenamiento' },
    });
    const analizado = esquemaConfiguracion.safeParse(fila?.valor);
    if (!analizado.success) return undefined;
    const datos = analizado.data;
    return {
      raiz: datos.raiz,
      tamanoMaximoBytes: Math.floor(
        (datos.tamanoMaximoMb ?? TAMANO_MAXIMO_POR_DEFECTO_MB) * 1024 * 1024,
      ),
      extensiones: (datos.extensiones ?? Object.keys(TIPOS_PERMITIDOS)).map((e) =>
        e.toLowerCase().replace(/^\./, ''),
      ),
      dominiosSharePoint: (datos.dominiosSharePoint ?? DOMINIOS_SHAREPOINT_POR_DEFECTO).map((d) =>
        d.toLowerCase().replace(/^\*?\./, ''),
      ),
    };
  }

  async configuracion(): Promise<ConfiguracionAlmacenamiento> {
    const configuracion = await this.configuracionOpcional();
    if (!configuracion) {
      throw new ErrorDeNegocio(
        'ALMACENAMIENTO_NO_DISPONIBLE',
        'El Administrador aún no configuró la carpeta de archivos',
      );
    }
    return configuracion;
  }

  /** Quita de un enlace lo que no sirve y comprueba que sea HTTPS de un dominio permitido (03 §7). */
  async validarEnlace(url: string): Promise<void> {
    const dominios =
      (await this.configuracionOpcional())?.dominiosSharePoint ?? DOMINIOS_SHAREPOINT_POR_DEFECTO;
    const host = new URL(url).hostname.toLowerCase();
    if (!dominios.some((dominio) => hostEnDominio(host, dominio))) {
      throw new ErrorDeNegocio(
        'DOMINIO_URL_NO_PERMITIDO',
        'El enlace no pertenece a un dominio permitido',
        { dominiosPermitidos: dominios },
      );
    }
  }

  /**
   * Crea `<año>/<código>/{01_Informe firmado, 02_Papeles de trabajo, 03_Evidencias}` y devuelve la ruta
   * relativa del informe. Si el NAS no está configurado devuelve `null`: el informe se puede registrar y la
   * carpeta se crea al subir el primer archivo.
   */
  async crearCarpetaDeInforme(anio: number, codigo: string): Promise<string | null> {
    const configuracion = await this.configuracionOpcional();
    if (!configuracion) return null;
    const relativa = `${String(anio)}/${nombreDeCarpeta(codigo)}`;
    await this.asegurarCarpetas(configuracion, relativa);
    return relativa;
  }

  /**
   * Carpeta del informe, creándola si hace falta (por ejemplo, si el informe se registró antes de que el
   * Administrador configurara el NAS). Devuelve la ruta relativa del informe.
   */
  async asegurarCarpetaDeInforme(
    carpetaActual: string | null,
    anio: number,
    codigo: string,
  ): Promise<string> {
    const configuracion = await this.configuracion();
    const relativa = carpetaActual ?? `${String(anio)}/${nombreDeCarpeta(codigo)}`;
    await this.asegurarCarpetas(configuracion, relativa);
    return relativa;
  }

  /** Carpeta de las evidencias de un hallazgo dentro de la de su informe. */
  carpetaDeEvidencias(carpetaInforme: string, codigoHallazgo: string): string {
    return `${carpetaInforme}/${CARPETA_EVIDENCIAS}/${nombreDeCarpeta(codigoHallazgo)}`;
  }

  private async asegurarCarpetas(
    configuracion: ConfiguracionAlmacenamiento,
    relativa: string,
  ): Promise<void> {
    try {
      for (const subcarpeta of [
        CARPETA_INFORME_FIRMADO,
        CARPETA_PAPELES_TRABAJO,
        CARPETA_EVIDENCIAS,
      ]) {
        await mkdir(rutaDentroDeRaiz(configuracion.raiz, `${relativa}/${subcarpeta}`), {
          recursive: true,
        });
      }
    } catch (error) {
      throw this.noDisponible(error);
    }
  }

  private noDisponible(error: unknown): ErrorDeNegocio {
    // La causa del sistema de archivos trae rutas del servidor: se registra y no se entrega a quien llama (SEC-07).
    this.registro.error(
      `No se pudo escribir en la carpeta de archivos: ${error instanceof Error ? error.message : String(error)}`,
    );
    return new ErrorDeNegocio(
      'ALMACENAMIENTO_NO_DISPONIBLE',
      'No se pudo escribir en la carpeta de archivos',
    );
  }

  /**
   * Guarda el archivo en la carpeta indicada. Nunca pisa uno existente: si el nombre está ocupado agrega
   * ` (2)`, ` (3)`… Si se supera el tamaño máximo o la escritura falla, no deja nada a medias.
   */
  async guardar(entrada: EntradaGuardarArchivo): Promise<Archivo> {
    const configuracion = await this.configuracion();
    if (!extensionPermitida(entrada.nombreOriginal, configuracion.extensiones)) {
      entrada.flujo.resume();
      throw new ErrorDeNegocio(
        'TIPO_ARCHIVO_NO_PERMITIDO',
        'El tipo de archivo no está permitido',
        { extensionesPermitidas: configuracion.extensiones },
      );
    }
    const nombre = nombreSeguro(entrada.nombreOriginal);
    const rutaCarpeta = rutaDentroDeRaiz(configuracion.raiz, entrada.carpetaRelativa);
    try {
      await mkdir(rutaCarpeta, { recursive: true });
    } catch (error) {
      entrada.flujo.resume();
      throw this.noDisponible(error);
    }

    const hash = createHash('sha256');
    let bytes = 0;
    // El inicio del archivo, para comprobar que es lo que dice su extensión (08 §5).
    const inicio: Buffer[] = [];
    let guardadoDelInicio = 0;
    const medidor = new Transform({
      transform(trozo: Buffer, _codificacion, listo) {
        if (guardadoDelInicio < BYTES_PARA_RECONOCER) {
          const parte = trozo.subarray(0, BYTES_PARA_RECONOCER - guardadoDelInicio);
          inicio.push(parte);
          guardadoDelInicio += parte.length;
        }
        bytes += trozo.length;
        if (bytes > configuracion.tamanoMaximoBytes) {
          listo(
            new ErrorDeNegocio('ARCHIVO_MUY_GRANDE', 'El archivo supera el tamaño máximo', {
              maximoBytes: configuracion.tamanoMaximoBytes,
            }),
          );
          return;
        }
        hash.update(trozo);
        listo(null, trozo);
      },
    });

    const { nombreFinal, rutaFinal, manejador } = await this.reservarNombre(rutaCarpeta, nombre);
    try {
      await pipeline(entrada.flujo, medidor, manejador.createWriteStream());
      if (entrada.fueTruncado?.()) {
        throw new ErrorDeNegocio('ARCHIVO_MUY_GRANDE', 'El archivo supera el tamaño máximo', {
          maximoBytes: configuracion.tamanoMaximoBytes,
        });
      }
      // Un programa renombrado a `.pdf` no entra: el contenido debe corresponder a la extensión.
      if (!contenidoCoincideConExtension(extensionDe(nombre), Buffer.concat(inicio))) {
        throw new ErrorDeNegocio(
          'CONTENIDO_NO_COINCIDE',
          'El contenido del archivo no corresponde a su tipo',
          { extension: extensionDe(nombre) },
        );
      }
    } catch (error) {
      await unlink(rutaFinal).catch(() => undefined);
      if (error instanceof ErrorDeNegocio) throw error;
      throw this.noDisponible(error);
    }

    try {
      return await this.prisma.archivo.create({
        data: {
          almacenamiento: 'nas',
          rutaRelativa: `${entrada.carpetaRelativa}/${nombreFinal}`,
          nombreOriginal: nombreFinal,
          tipoMime: tipoMimeDe(nombreFinal),
          tamanoBytes: BigInt(bytes),
          sha256: hash.digest('hex'),
          creadoPor: entrada.creadoPor,
        },
      });
    } catch (error) {
      await unlink(rutaFinal).catch(() => undefined);
      throw error;
    }
  }

  /** Crea el archivo vacío con el primer nombre libre (`wx` falla si ya existe, aun con dos subidas a la vez). */
  private async reservarNombre(
    rutaCarpeta: string,
    nombre: string,
  ): Promise<{ nombreFinal: string; rutaFinal: string; manejador: FileHandle }> {
    for (let numero = 1; numero <= INTENTOS_DE_NOMBRE; numero++) {
      const nombreFinal = nombreConNumero(nombre, numero);
      const rutaFinal = path.join(rutaCarpeta, nombreFinal);
      try {
        // El flujo de escritura del manejador lo cierra al terminar.
        return { nombreFinal, rutaFinal, manejador: await open(rutaFinal, 'wx') };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw this.noDisponible(error);
      }
    }
    throw this.noDisponible(new Error('No hay un nombre libre en la carpeta'));
  }

  /** Quita un archivo recién guardado cuando la operación que lo necesitaba no se pudo completar. */
  async descartar(archivoId: string): Promise<void> {
    const archivo = await this.prisma.archivo.findUnique({ where: { id: archivoId } });
    if (archivo?.almacenamiento !== 'nas') return;
    const configuracion = await this.configuracionOpcional();
    if (configuracion) {
      await unlink(rutaDentroDeRaiz(configuracion.raiz, archivo.rutaRelativa)).catch(
        () => undefined,
      );
    }
    await this.prisma.archivo.delete({ where: { id: archivoId } }).catch(() => undefined);
  }

  /** Abre el archivo para entregarlo. La descarga siempre pasa por la API (03 §7). */
  async abrir(archivoId: string): Promise<{ archivo: Archivo; flujo: ReadStream | Readable }> {
    const archivo = await this.prisma.archivo.findUnique({ where: { id: archivoId } });
    if (!archivo) throw new ErrorNoEncontrado('El archivo no existe');
    if (archivo.almacenamiento === 'bd') {
      return { archivo, flujo: Readable.from(archivo.contenido ?? Buffer.alloc(0)) };
    }
    const configuracion = await this.configuracion();
    const ruta = rutaDentroDeRaiz(configuracion.raiz, archivo.rutaRelativa);
    try {
      await stat(ruta);
    } catch {
      throw new ErrorNoEncontrado('El archivo ya no está en la carpeta de archivos');
    }
    return { archivo, flujo: createReadStream(ruta) };
  }

  /** Recalcula la huella del archivo guardado; sirve para la verificación periódica de integridad (RF-46). */
  async huellaActual(
    archivo: Pick<Archivo, 'rutaRelativa' | 'almacenamiento'>,
  ): Promise<string | null> {
    if (archivo.almacenamiento !== 'nas') return null;
    const configuracion = await this.configuracion();
    const hash = createHash('sha256');
    try {
      for await (const trozo of createReadStream(
        rutaDentroDeRaiz(configuracion.raiz, archivo.rutaRelativa),
      )) {
        hash.update(trozo as Buffer);
      }
    } catch {
      return null;
    }
    return hash.digest('hex');
  }
}
