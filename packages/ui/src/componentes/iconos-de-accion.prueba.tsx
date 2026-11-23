import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Boton } from './Boton';
import { iconoDeAccionPorTexto } from './iconos-de-accion';

describe('iconoDeAccionPorTexto', () => {
  it('reconoce la acción por el principio del texto, sin tildes ni mayúsculas', () => {
    expect(iconoDeAccionPorTexto('Guardar cambios')).toBeDefined();
    expect(iconoDeAccionPorTexto('CANCELAR')).toBe(iconoDeAccionPorTexto('Cerrar'));
    expect(iconoDeAccionPorTexto('Reintentar')).not.toBe(iconoDeAccionPorTexto('Enviar'));
    expect(iconoDeAccionPorTexto('Emitir el informe')).toBeDefined();
  });

  it('«Ya los guardé» no se confunde con «Guardar»', () => {
    expect(iconoDeAccionPorTexto('Ya los guardé')).not.toBe(iconoDeAccionPorTexto('Guardar'));
  });

  it('un texto que no es una acción conocida no lleva ícono', () => {
    expect(iconoDeAccionPorTexto('Hallazgos del área')).toBeUndefined();
    expect(iconoDeAccionPorTexto('')).toBeUndefined();
  });
});

describe('Boton con ícono automático', () => {
  it('toma el ícono de su texto y el ícono no cambia su nombre accesible', () => {
    const { container } = render(<Boton>Cancelar</Boton>);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('respeta el ícono que se le dé y deja quitarlo con null', () => {
    const { container, rerender } = render(
      <Boton icono={<span data-testid="mio" />}>Guardar</Boton>,
    );
    expect(screen.getByTestId('mio')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
    rerender(<Boton icono={null}>Guardar</Boton>);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('un botón con otros elementos dentro, o sin acción conocida, queda como estaba', () => {
    const { container, rerender } = render(
      <Boton>
        Guardar <strong>ya</strong>
      </Boton>,
    );
    expect(container.querySelector('svg')).toBeNull();
    rerender(<Boton>Hallazgos</Boton>);
    expect(container.querySelector('svg')).toBeNull();
  });
});
