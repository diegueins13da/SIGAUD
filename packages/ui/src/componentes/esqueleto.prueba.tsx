import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Esqueleto } from './Esqueleto';

describe('Esqueleto', () => {
  it('anuncia una sola vez que está cargando y oculta el dibujo a los lectores de pantalla', () => {
    const { container } = render(<Esqueleto etiqueta="Cargando hallazgos…" />);
    const estado = screen.getByRole('status');
    expect(estado).toHaveAttribute('aria-busy', 'true');
    expect(estado).toHaveTextContent('Cargando hallazgos…');
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('dibuja tantas piezas como se piden y, por defecto, las de su forma', () => {
    const { container, rerender } = render(<Esqueleto forma="lineas" cantidad={5} />);
    expect(container.querySelectorAll('.sg-esqueleto__pieza')).toHaveLength(5);
    rerender(<Esqueleto forma="tabla" />);
    expect(container.querySelectorAll('.sg-esqueleto__pieza')).toHaveLength(6);
    rerender(<Esqueleto forma="tarjetas" />);
    expect(container.querySelectorAll('.sg-esqueleto__pieza')).toHaveLength(4);
  });
});
