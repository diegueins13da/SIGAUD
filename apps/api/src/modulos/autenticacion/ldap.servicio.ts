import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfiguracionLdap, ResultadoPruebaAdministracion } from '@sigaud/shared';
import { Client, InvalidCredentialsError } from 'ldapts';
import { ErrorDeNegocio } from '../../comun/errores.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';
import { SecretosAutenticacionServicio } from './secretos-autenticacion.servicio.js';

/** Lo que el directorio dice de una persona que se autenticó. */
export interface IdentidadLdap {
  /** Nombre distinguido: es único e inmutable para este fin. */
  readonly dn: string;
  readonly nombreCompleto: string | null;
  readonly correo: string | null;
}

/**
 * Una persona tal como la trae el directorio en la sincronización. `usuario` es el nombre de inicio de sesión
 * (`sAMAccountName`); `activa` es `false` si la cuenta está deshabilitada en el directorio.
 */
export interface PersonaDirectorio {
  readonly dn: string;
  readonly usuario: string;
  readonly nombreCompleto: string | null;
  readonly correo: string | null;
  readonly activa: boolean;
  /** Atributos adicionales del directorio, por su nombre en SIGAUD (cargo, departamento…); `null` si no tienen valor. */
  readonly atributos: Readonly<Record<string, string | null>>;
}

/**
 * Atributos del directorio que SIGAUD muestra junto a cada persona: nombre en SIGAUD → atributo de Active Directory.
 * Para leer otro atributo basta con agregarlo aquí.
 */
export const ATRIBUTOS_DIRECTORIO = {
  cargo: 'title',
  departamento: 'department',
  telefono: 'telephoneNumber',
  oficina: 'physicalDeliveryOfficeName',
} as const;

/**
 * Conexión con el directorio activo. Se reemplaza en las pruebas: no hay un servidor LDAP real contra el cual probar
 * en la integración continua.
 */
export interface ClienteLdap {
  /** `null` si la persona no existe o su contraseña no es correcta; lanza un error si no se pudo hablar con el servidor. */
  autenticar(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
    usuario: string,
    contrasena: string,
  ): Promise<IdentidadLdap | null>;
  /** Comprueba la cuenta de servicio y, si se indica, busca a una persona (sin probar su contraseña). */
  probar(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
    usuarioPrueba: string | undefined,
  ): Promise<ResultadoPruebaAdministracion>;
  /** Todas las personas que cumplen el filtro de personas, paginadas. Lanza un error si no se pudo leer el directorio. */
  listarPersonas(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
  ): Promise<PersonaDirectorio[]>;
}

export const TOKEN_CLIENTE_LDAP = Symbol('TOKEN_CLIENTE_LDAP');

const ESPERA_MAXIMA_MS = 8_000;
const ATRIBUTOS = ['dn', 'displayName', 'cn', 'mail'] as const;
/** Tamaño de página al listar personas: el directorio puede tener miles y un solo resultado tendría un límite. */
const TAMANO_PAGINA_PERSONAS = 500;
/** Bit de `userAccountControl` que indica una cuenta deshabilitada (RFC de Active Directory). */
const BIT_CUENTA_DESHABILITADA = 0x0002;

/**
 * Escapa un valor para ponerlo dentro de un filtro LDAP (RFC 4515). Sin esto, quien escribe `*)(uid=*` como usuario
 * alteraría la búsqueda (inyección LDAP).
 */
export function escaparFiltroLdap(valor: string): string {
  let resultado = '';
  for (const caracter of valor) {
    const codigo = caracter.codePointAt(0) ?? 0;
    resultado +=
      '\\*()'.includes(caracter) || codigo === 0
        ? `\\${codigo.toString(16).padStart(2, '0')}`
        : caracter;
  }
  return resultado;
}

/** El filtro de búsqueda de la persona; `{usuario}` se reemplaza por lo que escribió, ya escapado. */
export function filtroDeUsuario(plantilla: string, usuario: string): string {
  return plantilla.replaceAll('{usuario}', escaparFiltroLdap(usuario));
}

/** Un nombre de usuario razonable: sin caracteres de control ni espacios en los bordes, y de largo acotado. */
export function usuarioLdapValido(usuario: string): boolean {
  if (usuario.length === 0 || usuario.length > 100) return false;
  for (const caracter of usuario) {
    const codigo = caracter.codePointAt(0) ?? 0;
    if (codigo < 32 || codigo === 127) return false;
  }
  return true;
}

const texto = (valor: unknown): string | null => {
  const primero: unknown = Array.isArray(valor) ? valor[0] : valor;
  return typeof primero === 'string' && primero.trim() !== '' ? primero.trim() : null;
};

/** Cliente real con `ldapts`: LDAPS o StartTLS, búsqueda con la cuenta de servicio y *bind* con la credencial de la persona. */
export class ClienteLdapReal implements ClienteLdap {
  private readonly registro = new Logger('ClienteLdap');

  private crear(config: ConfiguracionLdap): Client {
    return new Client({
      url: config.url,
      timeout: ESPERA_MAXIMA_MS,
      connectTimeout: ESPERA_MAXIMA_MS,
      tlsOptions: { rejectUnauthorized: config.verificarCertificado },
    });
  }

  /** Abre la conexión, la cifra si hace falta y entra con la cuenta de servicio. El que llama la cierra. */
  private async conectarComoServicio(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
  ): Promise<Client> {
    const cliente = this.crear(config);
    try {
      if (config.starttls && config.url.startsWith('ldap://')) {
        await cliente.startTLS({ rejectUnauthorized: config.verificarCertificado });
      }
      if (config.cuentaServicioDn !== '') {
        await cliente.bind(config.cuentaServicioDn, contrasenaServicio ?? '');
      }
      return cliente;
    } catch (error) {
      await cliente.unbind().catch(() => undefined);
      throw error;
    }
  }

  private async buscar(
    cliente: Client,
    config: ConfiguracionLdap,
    usuario: string,
  ): Promise<IdentidadLdap | null> {
    const { searchEntries } = await cliente.search(config.baseBusqueda, {
      scope: 'sub',
      filter: filtroDeUsuario(config.filtroUsuario, usuario),
      attributes: [...ATRIBUTOS],
      sizeLimit: 2,
    });
    // Dos coincidencias son ambiguas: es más seguro negar el ingreso que elegir una.
    const [entrada] = searchEntries;
    if (searchEntries.length !== 1 || !entrada) return null;
    return {
      dn: entrada.dn,
      nombreCompleto: texto(entrada.displayName) ?? texto(entrada.cn),
      correo: texto(entrada.mail),
    };
  }

  async autenticar(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
    usuario: string,
    contrasena: string,
  ): Promise<IdentidadLdap | null> {
    // Un *bind* con contraseña vacía es anónimo y el servidor lo acepta: nunca se debe intentar.
    if (contrasena === '' || !usuarioLdapValido(usuario)) return null;
    const servicio = await this.conectarComoServicio(config, contrasenaServicio);
    let identidad: IdentidadLdap | null;
    try {
      identidad = await this.buscar(servicio, config, usuario);
    } finally {
      await servicio.unbind().catch(() => undefined);
    }
    if (!identidad) return null;

    const persona = this.crear(config);
    try {
      if (config.starttls && config.url.startsWith('ldap://')) {
        await persona.startTLS({ rejectUnauthorized: config.verificarCertificado });
      }
      await persona.bind(identidad.dn, contrasena);
      return identidad;
    } catch (error) {
      if (error instanceof InvalidCredentialsError) return null;
      throw error;
    } finally {
      await persona.unbind().catch(() => undefined);
    }
  }

  async probar(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
    usuarioPrueba: string | undefined,
  ): Promise<ResultadoPruebaAdministracion> {
    let servicio: Client | undefined;
    try {
      servicio = await this.conectarComoServicio(config, contrasenaServicio);
      if (usuarioPrueba === undefined || usuarioPrueba === '') {
        return { ok: true, mensaje: 'Conexión y cuenta de servicio correctas.' };
      }
      if (!usuarioLdapValido(usuarioPrueba))
        return { ok: false, mensaje: 'El usuario de prueba no es válido.' };
      const identidad = await this.buscar(servicio, config, usuarioPrueba);
      return identidad
        ? {
            ok: true,
            mensaje: `Se encontró a ${identidad.nombreCompleto ?? identidad.dn}${identidad.correo ? ` (${identidad.correo})` : ''}.`,
          }
        : {
            ok: false,
            mensaje:
              'La conexión funciona, pero no se encontró a una sola persona con ese usuario.',
          };
    } catch (error) {
      this.registro.warn(
        `Prueba de LDAP fallida: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { ok: false, mensaje: error instanceof Error ? error.message : String(error) };
    } finally {
      await servicio?.unbind().catch(() => undefined);
    }
  }

  async listarPersonas(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
  ): Promise<PersonaDirectorio[]> {
    const servicio = await this.conectarComoServicio(config, contrasenaServicio);
    try {
      const { searchEntries } = await servicio.search(config.baseBusqueda, {
        scope: 'sub',
        filter: config.filtroPersonas,
        attributes: [
          'dn',
          'sAMAccountName',
          'displayName',
          'cn',
          'mail',
          'userAccountControl',
          ...Object.values(ATRIBUTOS_DIRECTORIO),
        ],
        paged: { pageSize: TAMANO_PAGINA_PERSONAS },
      });
      return searchEntries.flatMap((entrada) => {
        const persona = personaDeEntrada(entrada);
        return persona ? [persona] : [];
      });
    } finally {
      await servicio.unbind().catch(() => undefined);
    }
  }
}

/** Convierte una entrada del directorio en una persona; sin nombre de inicio de sesión no se puede sincronizar. */
export function personaDeEntrada(entrada: Record<string, unknown>): PersonaDirectorio | null {
  const usuario = texto(entrada.sAMAccountName);
  if (usuario === null) return null;
  const control = Number(texto(entrada.userAccountControl) ?? '0');
  const atributos: Record<string, string | null> = {};
  for (const [nombre, atributo] of Object.entries(ATRIBUTOS_DIRECTORIO)) {
    atributos[nombre] = texto(entrada[atributo]);
  }
  return {
    dn: String(entrada.dn),
    usuario,
    nombreCompleto: texto(entrada.displayName) ?? texto(entrada.cn),
    correo: texto(entrada.mail),
    activa: (control & BIT_CUENTA_DESHABILITADA) === 0,
    atributos,
  };
}

/** Ingreso con el directorio activo (RF-02): lee la configuración y los secretos guardados por el Administrador. */
@Injectable()
export class LdapServicio {
  private readonly registro = new Logger(LdapServicio.name);

  constructor(
    private readonly configuracion: ConfiguracionAutenticacionServicio,
    private readonly secretos: SecretosAutenticacionServicio,
    @Inject(TOKEN_CLIENTE_LDAP) private readonly cliente: ClienteLdap,
  ) {}

  /** `null` si el directorio no está habilitado, la persona no existe, la contraseña no es correcta o no hay conexión. */
  async autenticar(usuario: string, contrasena: string): Promise<IdentidadLdap | null> {
    const { ldap } = await this.configuracion.obtener();
    if (!ldap.habilitado) return null;
    try {
      const { ldapContrasena } = await this.secretos.obtener();
      return await this.cliente.autenticar(ldap, ldapContrasena, usuario, contrasena);
    } catch (error) {
      // Un directorio inalcanzable no debe distinguirse de una contraseña errónea para quien intenta entrar.
      this.registro.error(
        `No se pudo consultar el directorio: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  async probar(
    config: ConfiguracionLdap,
    contrasenaServicio: string | undefined,
    usuarioPrueba: string | undefined,
  ): Promise<ResultadoPruebaAdministracion> {
    if (config.url === '' || config.baseBusqueda === '') {
      return { ok: false, mensaje: 'Indique la dirección del servidor y la base de búsqueda.' };
    }
    if (!config.filtroUsuario.includes('{usuario}')) {
      return { ok: false, mensaje: 'El filtro de búsqueda debe incluir {usuario}.' };
    }
    const guardada = contrasenaServicio ?? (await this.secretos.obtener()).ldapContrasena;
    return this.cliente.probar(config, guardada, usuarioPrueba);
  }

  /**
   * Las personas del directorio, para la sincronización. A diferencia del ingreso, aquí un error sí se muestra:
   * quien sincroniza debe saber que no se pudo leer el directorio y no dar de baja a nadie por ello.
   */
  async listarPersonas(): Promise<PersonaDirectorio[]> {
    const { ldap } = await this.configuracion.obtener();
    if (!ldap.habilitado) {
      throw new ErrorDeNegocio(
        'DIRECTORIO_NO_HABILITADO',
        'El directorio activo no está habilitado',
      );
    }
    const { ldapContrasena } = await this.secretos.obtener();
    return this.cliente.listarPersonas(ldap, ldapContrasena);
  }
}
