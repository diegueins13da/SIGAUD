import { describe, expect, it } from 'vitest';
import {
  datosDeConexion,
  esNombreDeRespaldoValido,
  MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA,
  nombreArchivoConfiguracion,
  nombreArchivoRespaldo,
  nombreBaseDeRestauracion,
  respaldosAConservar,
  seAgotaronLosIntentos,
  tocaRespaldoAutomatico,
  type RespaldoConservable,
} from './respaldos.js';

describe('tocaRespaldoAutomatico', () => {
  const base = {
    horaActual: '01:10',
    horaConfigurada: '01:00',
    hayCorrectoHoy: false,
    intentosHoy: 0,
  };

  it('espera a la hora configurada', () => {
    expect(tocaRespaldoAutomatico({ ...base, horaActual: '00:59' })).toBe(false);
    expect(tocaRespaldoAutomatico({ ...base, horaActual: '01:00' })).toBe(true);
  });

  it('si el servicio estaba apagado, lo hace en cuanto vuelve (más tarde ese mismo día)', () => {
    expect(tocaRespaldoAutomatico({ ...base, horaActual: '14:30' })).toBe(true);
  });

  it('no repite si ya hay uno correcto hoy', () => {
    expect(tocaRespaldoAutomatico({ ...base, hayCorrectoHoy: true, intentosHoy: 1 })).toBe(false);
  });

  it('reintenta tras un fallo hasta agotar los intentos del día', () => {
    expect(tocaRespaldoAutomatico({ ...base, intentosHoy: 1 })).toBe(true);
    expect(
      tocaRespaldoAutomatico({ ...base, intentosHoy: MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA }),
    ).toBe(false);
  });

  it('avisa solo cuando ya no habrá otro intento', () => {
    expect(seAgotaronLosIntentos(MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA - 1)).toBe(false);
    expect(seAgotaronLosIntentos(MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA)).toBe(true);
  });
});

describe('nombres de archivo', () => {
  const instante = new Date('2026-11-23T06:05:09Z');

  it('se ordenan por fecha y marcan el cifrado', () => {
    expect(nombreArchivoRespaldo(instante, false)).toBe('sigaud-20261123T060509Z.dump');
    expect(nombreArchivoRespaldo(instante, true)).toBe('sigaud-20261123T060509Z.dump.cifrado');
    expect(nombreArchivoConfiguracion('sigaud-20261123T060509Z.dump.cifrado')).toBe(
      'sigaud-20261123T060509Z.dump.cifrado.configuracion',
    );
  });

  it('solo acepta nombres propios, sin rutas', () => {
    expect(esNombreDeRespaldoValido('sigaud-20261123T060509Z.dump')).toBe(true);
    expect(esNombreDeRespaldoValido('sigaud-20261123T060509Z.dump.cifrado')).toBe(true);
    expect(esNombreDeRespaldoValido('../sigaud-20261123T060509Z.dump')).toBe(false);
    expect(esNombreDeRespaldoValido('sigaud-20261123T060509Z.dump.configuracion')).toBe(false);
    expect(esNombreDeRespaldoValido('otro.dump')).toBe(false);
  });
});

describe('respaldosAConservar', () => {
  const crear = (id: string, fecha: string, hora = '01:00'): RespaldoConservable => ({
    id,
    fecha,
    iniciadoEn: new Date(`${fecha}T${hora}:00Z`),
  });

  it('conserva el más reciente de cada uno de los últimos días', () => {
    const respaldos = [
      crear('a', '2026-11-23'),
      crear('b', '2026-11-22'),
      crear('c', '2026-11-21'),
      crear('d', '2026-11-20'),
    ];
    expect([...respaldosAConservar(respaldos, 2, 0)].sort()).toEqual(['a', 'b']);
  });

  it('de varios en un mismo día deja solo el último', () => {
    const respaldos = [crear('a', '2026-11-23', '01:00'), crear('b', '2026-11-23', '15:00')];
    expect([...respaldosAConservar(respaldos, 5, 0)]).toEqual(['b']);
  });

  it('agrega el último de cada mes reciente aunque esté fuera de los diarios', () => {
    const respaldos = [
      crear('hoy', '2026-11-23'),
      crear('fin-oct', '2026-10-31'),
      crear('mitad-oct', '2026-10-15'),
      crear('fin-sep', '2026-09-30'),
      crear('mitad-sep', '2026-09-10'),
      crear('fin-ago', '2026-08-31'),
    ];
    // Un diario (hoy) y los 2 meses más recientes (noviembre = hoy; octubre).
    expect([...respaldosAConservar(respaldos, 1, 2)].sort()).toEqual(['fin-oct', 'hoy']);
    // Con 3 meses entra también septiembre.
    expect([...respaldosAConservar(respaldos, 1, 3)].sort()).toEqual(['fin-oct', 'fin-sep', 'hoy']);
  });

  it('nunca borra el respaldo más nuevo ni siquiera con retención cero', () => {
    const respaldos = [crear('a', '2026-11-23'), crear('b', '2026-11-22')];
    expect([...respaldosAConservar(respaldos, 0, 0)]).toEqual(['a']);
  });

  it('sin respaldos no hay nada que conservar', () => {
    expect(respaldosAConservar([], 30, 12).size).toBe(0);
  });
});

describe('datosDeConexion', () => {
  it('separa la contraseña para no ponerla en los argumentos', () => {
    expect(
      datosDeConexion('postgresql://dueno:p%40ss@servidor:6543/sigaud?connection_limit=4'),
    ).toEqual({
      anfitrion: 'servidor',
      puerto: '6543',
      usuario: 'dueno',
      contrasena: 'p@ss',
      baseDatos: 'sigaud',
    });
  });

  it('usa los valores por defecto cuando faltan', () => {
    expect(datosDeConexion('postgres://sigaud@127.0.0.1/sigaud')).toEqual({
      anfitrion: '127.0.0.1',
      puerto: '5432',
      usuario: 'sigaud',
      contrasena: undefined,
      baseDatos: 'sigaud',
    });
  });

  it('rechaza lo que no es una URL de PostgreSQL', () => {
    expect(() => datosDeConexion('mysql://a@b/c')).toThrow();
    expect(() => datosDeConexion('postgresql://a@b')).toThrow();
  });
});

describe('nombreBaseDeRestauracion', () => {
  it('lleva la fecha sin guiones', () => {
    expect(nombreBaseDeRestauracion('2026-11-23')).toBe('sigaud_restauracion_20261123');
  });
});
