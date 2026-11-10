import { describe, expect, it } from 'vitest';
import { mensajeDeError, t } from './textos';

describe('t', () => {
  it('devuelve el texto de una clave anidada', () => {
    expect(t('ingreso.titulo')).toBe('Ingreso a SIGAUD');
  });

  it('devuelve la propia clave si no existe, para que el fallo se vea', () => {
    expect(t('no.existe')).toBe('no.existe');
  });

  it('no trata una rama del árbol como texto', () => {
    expect(t('ingreso')).toBe('ingreso');
  });
});

describe('mensajeDeError', () => {
  it('traduce un código conocido', () => {
    expect(mensajeDeError('CREDENCIALES_INVALIDAS')).toContain('no son correctos');
  });

  it('usa el mensaje genérico para un código desconocido', () => {
    expect(mensajeDeError('CODIGO_INVENTADO')).toBe(mensajeDeError('ERROR_INTERNO'));
  });
});
