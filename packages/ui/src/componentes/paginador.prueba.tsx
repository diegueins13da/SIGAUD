import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Paginador } from './Paginador';

describe('Paginador', () => {
  it('no dibuja nada si todo cabe en una página', () => {
    const { container } = render(
      <Paginador pagina={1} paginas={1} total={7} etiqueta="hallazgos" alCambiar={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('dice dónde está la persona y nombra la lista para los lectores de pantalla', () => {
    render(
      <Paginador pagina={2} paginas={5} total={87} etiqueta="hallazgos" alCambiar={vi.fn()} />,
    );
    expect(screen.getByRole('navigation', { name: 'Páginas de hallazgos' })).toBeInTheDocument();
    expect(screen.getByText('Página 2 de 5 · 87 resultados')).toBeInTheDocument();
  });

  it('avanza y retrocede pidiendo la página vecina', async () => {
    const alCambiar = vi.fn();
    render(
      <Paginador pagina={3} paginas={5} total={87} etiqueta="hallazgos" alCambiar={alCambiar} />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Anterior/ }));
    await userEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    expect(alCambiar.mock.calls).toEqual([[2], [4]]);
  });

  it('deshabilita el extremo que no existe', () => {
    const { rerender } = render(
      <Paginador pagina={1} paginas={3} total={50} etiqueta="x" alCambiar={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeDisabled();
    rerender(<Paginador pagina={3} paginas={3} total={50} etiqueta="x" alCambiar={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeDisabled();
  });
});
