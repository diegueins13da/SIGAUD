/* eslint-disable security/detect-object-injection -- las claves son caracteres de una tabla fija de sustituciones */
import { LONGITUD_MINIMA_CONTRASENA } from '@sigaud/shared';

/** Razones por las que se rechaza una contraseña; la interfaz las traduce (08 §1). */
export type MotivoContrasenaDebil =
  'MUY_CORTA' | 'COMUN' | 'SECUENCIA' | 'POCOS_CARACTERES_DISTINTOS' | 'CONTIENE_DATOS_PERSONALES';

/**
 * Palabras que, solas o con números y símbolos alrededor, vuelven débil una contraseña. Es una lista
 * corta y local (sin consultas externas); la lista completa de las 100 000 contraseñas más
 * comprometidas llega con el endurecimiento de seguridad (ver `11_TAREAS.md`).
 */
const PALABRAS_COMUNES: readonly string[] = [
  'password',
  'passw0rd',
  'contrasena',
  'clave',
  'secreto',
  'admin',
  'administrador',
  'administrator',
  'root',
  'usuario',
  'user',
  'login',
  'welcome',
  'bienvenido',
  'bienvenida',
  'letmein',
  'qwerty',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
  'abc',
  'iloveyou',
  'tequiero',
  'monkey',
  'dragon',
  'master',
  'shadow',
  'sunshine',
  'princess',
  'football',
  'futbol',
  'basketball',
  'baseball',
  'superman',
  'batman',
  'trustno',
  'mustang',
  'michael',
  'jordan',
  'hello',
  'hola',
  'test',
  'prueba',
  'demo',
  'sigaud',
  'auditoria',
  'cooperativa',
  'coac',
  'horizonte',
  'andino',
  'ecuador',
  'quito',
  'guayaquil',
  'cuenca',
  'riobamba',
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
  'verano',
  'invierno',
  'primavera',
  'otono',
  'cambiame',
  'cambiar',
  'nueva',
  'temporal',
  'default',
  'changeme',
  'passwd',
  'pass',
  'abcdef',
  'abcd',
  'asdf',
  'zxcv',
  'soporte',
  'sistema',
  'servidor',
  'oracle',
  'sqlserver',
  'postgres',
  'mysql',
  'office',
  'windows',
  'linux',
  'google',
  'gmail',
  'hotmail',
  'facebook',
  'whatsapp',
  'jesus',
  'dios',
  'amor',
  'familia',
  'mariposa',
  'estrella',
  'corazon',
  'angel',
  'amigo',
  'carlos',
  'maria',
  'daniel',
  'miguel',
  'andres',
  'camila',
  'santiago',
  'sebastian',
];

const SECUENCIAS: readonly string[] = [
  'abcdefghijklmnopqrstuvwxyz',
  '01234567890123456789',
  'qwertyuiopasdfghjklzxcvbnm',
  'qazwsxedcrfvtgbyhnujmikolp',
];

/** Cambia por letras los reemplazos habituales (p4ssw0rd → password) antes de comparar. */
function normalizarSustituciones(texto: string): string {
  const reemplazos: Record<string, string> = {
    '0': 'o',
    '1': 'l',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '@': 'a',
    $: 's',
    '!': 'i',
  };
  return Array.from(texto)
    .map((caracter) => reemplazos[caracter] ?? caracter)
    .join('');
}

function soloLetras(texto: string): string {
  return texto.replace(/[^a-z]/g, '');
}

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Verdadero si la contraseña es, en lo esencial, una palabra común con adornos. */
function esPalabraComunConAdornos(contrasena: string): boolean {
  const letras = soloLetras(normalizarSustituciones(contrasena));
  return PALABRAS_COMUNES.some((palabra) => {
    const letrasPalabra = soloLetras(normalizarSustituciones(palabra));
    if (letrasPalabra.length < 3 || !letras.includes(letrasPalabra)) return false;
    // Se rechaza cuando casi todo lo que hay es la palabra; una frase larga que la contiene es válida.
    return letras.length - letrasPalabra.length <= 4;
  });
}

function esSecuencia(contrasena: string): boolean {
  const compacta = contrasena.replace(/[^a-z0-9]/g, '');
  if (compacta.length < LONGITUD_MINIMA_CONTRASENA) return false;
  return SECUENCIAS.some((secuencia) => {
    const alReves = Array.from(secuencia).reverse().join('');
    return secuencia.includes(compacta) || alReves.includes(compacta);
  });
}

/** Palabras de al menos 4 letras de los datos de la persona que no deben aparecer en su contraseña. */
function datosPersonales(datos: DatosPersonales): string[] {
  const fuentes = [datos.nombreUsuario ?? '', ...(datos.nombreCompleto ?? '').split(/\s+/)];
  return fuentes
    .map((fuente) => soloLetras(sinTildes(fuente.toLowerCase())))
    .filter((palabra) => palabra.length >= 4);
}

export interface DatosPersonales {
  readonly nombreUsuario?: string;
  readonly nombreCompleto?: string;
}

/**
 * Valida una contraseña nueva (08 §1): 12 o más caracteres, que no sea una palabra o secuencia
 * común y que no contenga el usuario ni el nombre de la persona. Devuelve los motivos por los que se
 * rechaza; una lista vacía significa que es aceptable.
 */
export function validarContrasena(
  contrasena: string,
  datos: DatosPersonales = {},
): MotivoContrasenaDebil[] {
  const motivos: MotivoContrasenaDebil[] = [];
  if (Array.from(contrasena).length < LONGITUD_MINIMA_CONTRASENA) motivos.push('MUY_CORTA');

  const minuscula = sinTildes(contrasena.toLowerCase());
  if (new Set(minuscula).size < 5) motivos.push('POCOS_CARACTERES_DISTINTOS');
  if (esPalabraComunConAdornos(minuscula)) motivos.push('COMUN');
  if (esSecuencia(minuscula)) motivos.push('SECUENCIA');

  const letras = soloLetras(normalizarSustituciones(minuscula));
  if (datosPersonales(datos).some((palabra) => letras.includes(palabra))) {
    motivos.push('CONTIENE_DATOS_PERSONALES');
  }
  return motivos;
}
