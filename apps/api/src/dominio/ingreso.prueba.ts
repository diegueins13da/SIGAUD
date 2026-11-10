import { describe, expect, it } from 'vitest';
import {
  DURACION_BLOQUEO_MINUTOS,
  MAXIMO_INTENTOS_FALLIDOS,
  SIN_INTENTOS_FALLIDOS,
  VENTANA_INTENTOS_MINUTOS,
  estaBloqueada,
  registrarIntentoFallido,
  type EstadoIntentos,
} from './bloqueo-cuenta.js';
import { validarContrasena } from './politica-contrasena.js';
import {
  DURACION_ABSOLUTA_SESION_HORAS,
  calcularExpiracionAbsoluta,
  debeActualizarActividad,
  evaluarSesion,
  reautenticacionVigente,
} from './sesion.js';

const minutos = (base: Date, cantidad: number): Date =>
  new Date(base.getTime() + cantidad * 60_000);
const AHORA = new Date('2026-11-10T12:00:00Z');

describe('política de contraseña (08 §1)', () => {
  it('acepta una contraseña larga y no común', () => {
    expect(
      validarContrasena('Cafe-con-leche-de-las-montanas-2026', { nombreUsuario: 'pvega' }),
    ).toEqual([]);
    expect(validarContrasena('trueno-lila-bicicleta-nube')).toEqual([]);
  });

  it('rechaza las contraseñas de menos de 12 caracteres', () => {
    expect(validarContrasena('Corta#1')).toContain('MUY_CORTA');
  });

  it('rechaza palabras comunes aunque tengan números y símbolos', () => {
    for (const comun of [
      'Contrasena2026!!',
      'P4ssw0rd1234',
      'administrador123',
      'Qwerty123456',
      'Horizonte2027!!',
    ]) {
      expect(validarContrasena(comun), comun).toContain('COMUN');
    }
  });

  it('acepta una frase larga que contiene una palabra común', () => {
    expect(validarContrasena('mi contrasena favorita es el cafe de los lunes')).toEqual([]);
  });

  it('rechaza secuencias y caracteres repetidos', () => {
    expect(validarContrasena('123456789012')).toContain('SECUENCIA');
    expect(validarContrasena('abcdefghijklmn')).toContain('SECUENCIA');
    expect(validarContrasena('aaaaaaaaaaaaaa')).toContain('POCOS_CARACTERES_DISTINTOS');
  });

  it('rechaza contraseñas que incluyen el usuario o el nombre de la persona', () => {
    const datos = { nombreUsuario: 'pvega', nombreCompleto: 'Paola Vega' };
    expect(validarContrasena('xx-paola-nube-lila-xx', datos)).toContain(
      'CONTIENE_DATOS_PERSONALES',
    );
    expect(validarContrasena('xx-VEGA-nube-lila-xx', datos)).toContain('CONTIENE_DATOS_PERSONALES');
    expect(validarContrasena('xx-nube-lila-bicicleta', datos)).toEqual([]);
  });
});

describe('bloqueo de cuenta (RF-04)', () => {
  function fallar(estado: EstadoIntentos, veces: number, desde: Date): EstadoIntentos {
    let actual = estado;
    for (let i = 0; i < veces; i += 1)
      actual = registrarIntentoFallido(actual, minutos(desde, i * 0.1)).estado;
    return actual;
  }

  it('cuenta los intentos fallidos sin bloquear antes del quinto', () => {
    const estado = fallar(SIN_INTENTOS_FALLIDOS, MAXIMO_INTENTOS_FALLIDOS - 1, AHORA);
    expect(estado.intentosFallidos).toBe(4);
    expect(estaBloqueada(estado, AHORA)).toBe(false);
  });

  it('el quinto intento fallido bloquea la cuenta durante 15 minutos', () => {
    const cuatro = fallar(SIN_INTENTOS_FALLIDOS, 4, AHORA);
    const quinto = registrarIntentoFallido(cuatro, minutos(AHORA, 1));
    expect(quinto.bloqueada).toBe(true);
    expect(quinto.reciénBloqueada).toBe(true);
    expect(quinto.estado.bloqueadoHasta).toEqual(
      minutos(minutos(AHORA, 1), DURACION_BLOQUEO_MINUTOS),
    );
    expect(estaBloqueada(quinto.estado, minutos(AHORA, 10))).toBe(true);
    expect(estaBloqueada(quinto.estado, minutos(AHORA, 17))).toBe(false);
  });

  it('un intento durante el bloqueo no lo extiende ni se vuelve a reportar como nuevo bloqueo', () => {
    const bloqueada = registrarIntentoFallido(
      fallar(SIN_INTENTOS_FALLIDOS, 4, AHORA),
      AHORA,
    ).estado;
    const otro = registrarIntentoFallido(bloqueada, minutos(AHORA, 3));
    expect(otro.estado).toBe(bloqueada);
    expect(otro.reciénBloqueada).toBe(false);
  });

  it('los intentos viejos (fuera de la ventana de 15 minutos) no se acumulan', () => {
    const antiguos = fallar(SIN_INTENTOS_FALLIDOS, 4, AHORA);
    const nuevo = registrarIntentoFallido(antiguos, minutos(AHORA, VENTANA_INTENTOS_MINUTOS + 1));
    expect(nuevo.estado.intentosFallidos).toBe(1);
    expect(nuevo.bloqueada).toBe(false);
  });

  it('tras vencer el bloqueo, el conteo empieza de nuevo', () => {
    const bloqueada = registrarIntentoFallido(
      fallar(SIN_INTENTOS_FALLIDOS, 4, AHORA),
      AHORA,
    ).estado;
    const despues = registrarIntentoFallido(
      bloqueada,
      minutos(AHORA, DURACION_BLOQUEO_MINUTOS + 1),
    );
    expect(despues.estado.intentosFallidos).toBe(1);
    expect(despues.bloqueada).toBe(false);
  });
});

describe('estado de la sesión (08 §2)', () => {
  const sesion = (
    extra: Partial<Parameters<typeof evaluarSesion>[0]> = {},
  ): Parameters<typeof evaluarSesion>[0] => ({
    expiraEn: calcularExpiracionAbsoluta(AHORA),
    ultimaActividadEn: AHORA,
    requiereDobleFactor: false,
    dobleFactorVerificadoEn: null,
    ...extra,
  });

  it('está activa mientras haya actividad dentro del límite', () => {
    expect(evaluarSesion(sesion(), minutos(AHORA, 29), 30)).toBe('activa');
  });

  it('caduca por inactividad al llegar al límite configurado', () => {
    expect(evaluarSesion(sesion(), minutos(AHORA, 30), 30)).toBe('expirada_por_inactividad');
    expect(evaluarSesion(sesion(), minutos(AHORA, 15), 15)).toBe('expirada_por_inactividad');
  });

  it('caduca a las 12 horas aunque haya actividad', () => {
    const tarde = minutos(AHORA, DURACION_ABSOLUTA_SESION_HORAS * 60);
    expect(evaluarSesion(sesion({ ultimaActividadEn: tarde }), tarde, 30)).toBe(
      'expirada_por_duracion',
    );
  });

  it('es parcial hasta verificar el doble factor y caduca pronto', () => {
    const pendiente = sesion({ requiereDobleFactor: true });
    expect(evaluarSesion(pendiente, minutos(AHORA, 2), 30)).toBe('parcial');
    expect(evaluarSesion(pendiente, minutos(AHORA, 11), 30)).toBe('expirada_por_inactividad');
    expect(
      evaluarSesion(
        sesion({ requiereDobleFactor: true, dobleFactorVerificadoEn: AHORA }),
        minutos(AHORA, 2),
        30,
      ),
    ).toBe('activa');
  });

  it('la reautenticación vale 10 minutos', () => {
    expect(reautenticacionVigente(null, AHORA)).toBe(false);
    expect(reautenticacionVigente(AHORA, minutos(AHORA, 9))).toBe(true);
    expect(reautenticacionVigente(AHORA, minutos(AHORA, 10))).toBe(false);
  });

  it('la actividad se actualiza como mucho una vez por minuto', () => {
    expect(debeActualizarActividad(AHORA, new Date(AHORA.getTime() + 30_000))).toBe(false);
    expect(debeActualizarActividad(AHORA, new Date(AHORA.getTime() + 60_000))).toBe(true);
  });
});
