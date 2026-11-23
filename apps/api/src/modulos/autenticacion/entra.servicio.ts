import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ResultadoPruebaAdministracion } from '@sigaud/shared';
import { CifradoServicio } from '../../comun/cifrado.js';
import { ErrorJwt, verificarJwtRs256, type ClaveJwk } from '../../comun/jwt.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';
import { SecretosAutenticacionServicio } from './secretos-autenticacion.servicio.js';

/** Quién es la persona según Microsoft Entra ID. El rol nunca viene de aquí. */
export interface IdentidadEntra {
  /** Identificador de la persona en el inquilino: no cambia aunque cambie su correo. */
  readonly oid: string;
  readonly tid: string;
  readonly correo: string | null;
  readonly usuarioPrincipal: string | null;
  readonly nombre: string | null;
}

/** El ingreso con Entra falló por una razón que la persona puede entender; `motivo` va en el enlace de regreso. */
export class ErrorEntra extends Error {
  constructor(
    readonly motivo: 'cancelado' | 'invalido' | 'no_disponible',
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ErrorEntra';
  }
}

/** La función `fetch`: se reemplaza en las pruebas, que no pueden hablar con Microsoft. */
export type FuncionFetch = (entrada: string, init?: RequestInit) => Promise<Response>;
export const TOKEN_FETCH_ENTRA = Symbol('TOKEN_FETCH_ENTRA');

export const NOMBRE_COOKIE_ENTRA = 'sigaud_entra';
export const RUTA_COOKIE_ENTRA = '/api/v1/autenticacion/entra';
const CONTEXTO_CIFRADO_FLUJO = 'entra:flujo';
const VIGENCIA_FLUJO_SEGUNDOS = 600;
const VIGENCIA_METADATOS_MS = 3_600_000;
const ESPERA_MAXIMA_MS = 10_000;
const HOST_ENTRA = 'https://login.microsoftonline.com/';

interface Metadatos {
  readonly emisor: string;
  readonly autorizacion: string;
  readonly token: string;
  readonly claves: string;
}

interface Flujo {
  readonly estado: string;
  readonly nonce: string;
  readonly verificador: string;
  readonly expira: number;
}

const aleatorio = (bytes = 32): string => randomBytes(bytes).toString('base64url');

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Ingreso con Microsoft Entra ID por OpenID Connect (RF-03, 08 §1): *authorization code* con PKCE, validación de
 * emisor, audiencia, *nonce* y vigencia del `id_token`, y solo del inquilino configurado. El estado del flujo viaja
 * en una cookie cifrada de 10 minutos, así no hay nada que guardar en el servidor. Los extremos de Microsoft se leen
 * del documento de descubrimiento y se exige que sigan en `login.microsoftonline.com`.
 */
@Injectable()
export class EntraServicio {
  private readonly registro = new Logger(EntraServicio.name);
  private metadatos: { tenant: string; datos: Metadatos; hasta: number } | undefined;

  constructor(
    private readonly configuracion: ConfiguracionAutenticacionServicio,
    private readonly secretos: SecretosAutenticacionServicio,
    private readonly cifrado: CifradoServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly aplicacion: ConfiguracionAplicacion,
    @Inject(TOKEN_FETCH_ENTRA) private readonly buscar: FuncionFetch,
  ) {}

  private urlDeRetorno(): string {
    return `${this.aplicacion.urlPublica.replace(/\/$/, '')}/api/v1/autenticacion/entra/retorno`;
  }

  private async pedir(url: string, init?: RequestInit): Promise<Response> {
    return this.buscar(url, { ...init, signal: AbortSignal.timeout(ESPERA_MAXIMA_MS) });
  }

  private async leerMetadatos(tenant: string): Promise<Metadatos> {
    const ahora = this.reloj.ahora().getTime();
    if (this.metadatos?.tenant === tenant && this.metadatos.hasta > ahora) {
      return this.metadatos.datos;
    }
    const respuesta = await this.pedir(
      `${HOST_ENTRA}${encodeURIComponent(tenant)}/v2.0/.well-known/openid-configuration`,
    );
    if (!respuesta.ok)
      throw new ErrorEntra('no_disponible', 'No se encontró el inquilino de Microsoft indicado');
    const cuerpo = (await respuesta.json()) as Record<string, unknown>;
    const campo = (nombre: string): string => {
      const valor = cuerpo[nombre];
      if (typeof valor !== 'string' || !valor.startsWith(HOST_ENTRA)) {
        throw new ErrorEntra(
          'no_disponible',
          'El descubrimiento de Microsoft trae una dirección inesperada',
        );
      }
      return valor;
    };
    const datos: Metadatos = {
      emisor: campo('issuer'),
      autorizacion: campo('authorization_endpoint'),
      token: campo('token_endpoint'),
      claves: campo('jwks_uri'),
    };
    this.metadatos = { tenant, datos, hasta: ahora + VIGENCIA_METADATOS_MS };
    return datos;
  }

  /** Arma la dirección de Microsoft a la que se envía a la persona, y la cookie que recuerda el flujo. */
  async iniciar(): Promise<{ url: string; cookie: string; vigenciaSegundos: number }> {
    const { entra } = await this.configuracion.obtener();
    if (!entra.habilitado || entra.tenantId === '' || entra.clientId === '') {
      throw new ErrorEntra('no_disponible', 'El ingreso con Microsoft no está habilitado');
    }
    const metadatos = await this.leerMetadatos(entra.tenantId);
    const flujo: Flujo = {
      estado: aleatorio(),
      nonce: aleatorio(),
      verificador: aleatorio(48),
      expira: this.reloj.ahora().getTime() + VIGENCIA_FLUJO_SEGUNDOS * 1000,
    };
    const url = new URL(metadatos.autorizacion);
    url.search = new URLSearchParams({
      client_id: entra.clientId,
      response_type: 'code',
      redirect_uri: this.urlDeRetorno(),
      response_mode: 'query',
      scope: 'openid profile email',
      state: flujo.estado,
      nonce: flujo.nonce,
      code_challenge: createHash('sha256').update(flujo.verificador).digest('base64url'),
      code_challenge_method: 'S256',
    }).toString();
    const cookie = this.cifrado
      .cifrar(Buffer.from(JSON.stringify(flujo), 'utf-8'), CONTEXTO_CIFRADO_FLUJO)
      .toString('base64url');
    return { url: url.toString(), cookie, vigenciaSegundos: VIGENCIA_FLUJO_SEGUNDOS };
  }

  private leerFlujo(cookie: string | undefined): Flujo {
    if (!cookie) throw new ErrorEntra('invalido', 'Falta el estado del ingreso');
    try {
      const flujo = JSON.parse(
        this.cifrado
          .descifrar(Buffer.from(cookie, 'base64url'), CONTEXTO_CIFRADO_FLUJO)
          .toString('utf-8'),
      ) as Flujo;
      if (flujo.expira < this.reloj.ahora().getTime())
        throw new ErrorEntra('invalido', 'El ingreso tardó demasiado');
      return flujo;
    } catch (error) {
      if (error instanceof ErrorEntra) throw error;
      throw new ErrorEntra('invalido', 'El estado del ingreso no es válido');
    }
  }

  /** Cierra el flujo: valida el estado, canjea el código, verifica el `id_token` y devuelve quién es la persona. */
  async retornar(
    consulta: { code?: string; state?: string; error?: string },
    cookie: string | undefined,
  ): Promise<IdentidadEntra> {
    if (consulta.error !== undefined) {
      throw new ErrorEntra(
        consulta.error === 'access_denied' ? 'cancelado' : 'invalido',
        'Microsoft no completó el ingreso',
      );
    }
    const flujo = this.leerFlujo(cookie);
    if (!consulta.state || !consulta.code || !iguales(consulta.state, flujo.estado)) {
      throw new ErrorEntra('invalido', 'La respuesta de Microsoft no corresponde a este ingreso');
    }
    const { entra } = await this.configuracion.obtener();
    const { entraSecreto } = await this.secretos.obtener();
    if (!entra.habilitado || !entraSecreto) {
      throw new ErrorEntra('no_disponible', 'El ingreso con Microsoft no está configurado');
    }
    const metadatos = await this.leerMetadatos(entra.tenantId);

    const respuesta = await this.pedir(metadatos.token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        client_id: entra.clientId,
        client_secret: entraSecreto,
        grant_type: 'authorization_code',
        code: consulta.code,
        redirect_uri: this.urlDeRetorno(),
        code_verifier: flujo.verificador,
      }).toString(),
    });
    if (!respuesta.ok) {
      this.registro.warn(`Microsoft rechazó el canje del código (${String(respuesta.status)})`);
      throw new ErrorEntra('invalido', 'Microsoft rechazó el ingreso');
    }
    const token = ((await respuesta.json()) as { id_token?: unknown }).id_token;
    if (typeof token !== 'string')
      throw new ErrorEntra('invalido', 'Microsoft no entregó la identidad');

    const claves = await this.pedir(metadatos.claves);
    if (!claves.ok)
      throw new ErrorEntra('no_disponible', 'No se pudieron leer las claves de Microsoft');
    const { keys } = (await claves.json()) as { keys?: ClaveJwk[] };
    let datos: Record<string, unknown>;
    try {
      datos = verificarJwtRs256(token, keys ?? [], {
        emisor: metadatos.emisor,
        audiencia: entra.clientId,
        nonce: flujo.nonce,
        ahora: this.reloj.ahora(),
      });
    } catch (error) {
      if (error instanceof ErrorJwt) throw new ErrorEntra('invalido', error.message);
      throw error;
    }
    // El inquilino del token debe ser el configurado: el emisor ya lo lleva, pero se comprueba también `tid`.
    const tid = typeof datos.tid === 'string' ? datos.tid : '';
    if (!metadatos.emisor.includes(`/${tid}/`) || tid === '') {
      throw new ErrorEntra('invalido', 'La cuenta no es del inquilino permitido');
    }
    const oid = typeof datos.oid === 'string' ? datos.oid : '';
    if (oid === '') throw new ErrorEntra('invalido', 'El token no identifica a la persona');
    const cadena = (valor: unknown): string | null =>
      typeof valor === 'string' && valor !== '' ? valor : null;
    return {
      oid,
      tid,
      correo: cadena(datos.email),
      usuarioPrincipal: cadena(datos.preferred_username),
      nombre: cadena(datos.name),
    };
  }

  /** Comprueba que el inquilino existe y que Microsoft responde, sin iniciar ningún ingreso. */
  async probar(tenantId: string, clientId: string): Promise<ResultadoPruebaAdministracion> {
    try {
      this.metadatos = undefined;
      const metadatos = await this.leerMetadatos(tenantId);
      this.metadatos = undefined;
      return {
        ok: true,
        mensaje: `Inquilino encontrado (${metadatos.emisor}). Registre en Entra la dirección de retorno ${this.urlDeRetorno()} para la aplicación ${clientId}.`,
      };
    } catch (error) {
      return { ok: false, mensaje: error instanceof Error ? error.message : String(error) };
    }
  }
}
