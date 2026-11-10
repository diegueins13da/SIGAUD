import { describe, expect, it } from 'vitest';
import { exigeDobleFactor } from '../dominio/doble-factor.js';
import { CifradoServicio } from './cifrado.js';
import { LimitadorPeticiones } from './limitador-peticiones.js';
import { Reloj } from './reloj.js';

class RelojPrueba extends Reloj {
  constructor(private actual: Date) {
    super();
  }
  ahora(): Date {
    return this.actual;
  }
  avanzarSegundos(segundos: number): void {
    this.actual = new Date(this.actual.getTime() + segundos * 1000);
  }
}

describe('CifradoServicio (AES-256-GCM, 03 §9)', () => {
  const cifrado = new CifradoServicio(Buffer.alloc(32, 3));

  it('descifra lo que cifró', () => {
    const secreto = Buffer.from('JBSWY3DPEHPK3PXP', 'utf8');
    expect(cifrado.descifrar(cifrado.cifrar(secreto, 'totp:usuario-1'), 'totp:usuario-1')).toEqual(
      secreto,
    );
  });

  it('cifra el mismo texto de forma distinta cada vez y no lo deja legible', () => {
    const secreto = Buffer.from('contrasena-del-smtp', 'utf8');
    const a = cifrado.cifrar(secreto, 'smtp');
    const b = cifrado.cifrar(secreto, 'smtp');
    expect(a.equals(b)).toBe(false);
    expect(a.toString('utf8')).not.toContain('contrasena-del-smtp');
  });

  it('no descifra con otro contexto: un secreto copiado a otra fila no sirve', () => {
    const cifrado1 = cifrado.cifrar(Buffer.from('secreto'), 'totp:usuario-1');
    expect(() => cifrado.descifrar(cifrado1, 'totp:usuario-2')).toThrow();
  });

  it('detecta si el valor cifrado fue alterado', () => {
    const valor = cifrado.cifrar(Buffer.from('secreto'), 'x');
    valor[valor.length - 1] = (valor.at(-1) ?? 0) ^ 0xff;
    expect(() => cifrado.descifrar(valor, 'x')).toThrow();
  });

  it('no descifra con otra clave maestra', () => {
    const otra = new CifradoServicio(Buffer.alloc(32, 4));
    expect(() => otra.descifrar(cifrado.cifrar(Buffer.from('secreto'), 'x'), 'x')).toThrow();
  });

  it('exige una clave de 32 bytes', () => {
    expect(() => new CifradoServicio(Buffer.alloc(16))).toThrow(/32 bytes/);
  });
});

describe('LimitadorPeticiones (08 §6)', () => {
  it('permite hasta el máximo y rechaza el siguiente indicando cuándo reintentar', () => {
    const reloj = new RelojPrueba(new Date('2026-11-10T12:00:00Z'));
    const limitador = new LimitadorPeticiones(reloj);
    for (let i = 0; i < 3; i += 1) expect(limitador.consumir('ip:1', 3, 60).permitido).toBe(true);
    reloj.avanzarSegundos(20);
    const rechazada = limitador.consumir('ip:1', 3, 60);
    expect(rechazada).toEqual({ permitido: false, reintentarEnSegundos: 40 });
  });

  it('libera cupo cuando pasa la ventana y separa las claves entre sí', () => {
    const reloj = new RelojPrueba(new Date('2026-11-10T12:00:00Z'));
    const limitador = new LimitadorPeticiones(reloj);
    limitador.consumir('a', 1, 60);
    expect(limitador.consumir('a', 1, 60).permitido).toBe(false);
    expect(limitador.consumir('b', 1, 60).permitido).toBe(true);
    reloj.avanzarSegundos(61);
    expect(limitador.consumir('a', 1, 60).permitido).toBe(true);
  });
});

describe('exigencia del doble factor (08 §1)', () => {
  const base = { cuentaMarcada: false, inscrito: false } as const;

  it('por defecto lo exige a los roles de auditoría y al Administrador, no al resto', () => {
    const politica = 'roles_auditoria_y_administrador';
    for (const rolBase of ['auditor', 'jefatura_auditoria', 'administrador'] as const) {
      expect(exigeDobleFactor({ ...base, politica, rolBase }), rolBase).toBe(true);
    }
    for (const rolBase of ['auditado', 'gerencia', 'organo_aprobador'] as const) {
      expect(exigeDobleFactor({ ...base, politica, rolBase }), rolBase).toBe(false);
    }
  });

  it('la política "todos" lo exige a todos y "opcional" a nadie', () => {
    expect(exigeDobleFactor({ ...base, politica: 'todos', rolBase: 'auditado' })).toBe(true);
    expect(exigeDobleFactor({ ...base, politica: 'opcional', rolBase: 'administrador' })).toBe(
      false,
    );
  });

  it('quien lo activó o fue marcado por el Administrador siempre lo necesita', () => {
    expect(
      exigeDobleFactor({
        politica: 'opcional',
        rolBase: 'auditado',
        cuentaMarcada: false,
        inscrito: true,
      }),
    ).toBe(true);
    expect(
      exigeDobleFactor({
        politica: 'opcional',
        rolBase: 'auditado',
        cuentaMarcada: true,
        inscrito: false,
      }),
    ).toBe(true);
  });
});
