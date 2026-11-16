import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useFiltrosUrl, usePestanaUrl } from './filtros-url';

const POR_DEFECTO = { estado: '', riesgo: '', pagina: 1 };

function ambiente(direccion: string) {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[direccion]}>{children}</MemoryRouter>
  );
}

function usar(direccion: string) {
  return renderHook(
    () => {
      const [filtro, actualizar] = useFiltrosUrl(POR_DEFECTO);
      return { filtro, actualizar, direccion: useLocation().search };
    },
    { wrapper: ambiente(direccion) },
  );
}

describe('useFiltrosUrl', () => {
  it('sin parámetros devuelve los valores por defecto', () => {
    const { result } = usar('/hallazgos');
    expect(result.current.filtro).toEqual(POR_DEFECTO);
  });

  it('lee los filtros y la página de la dirección', () => {
    const { result } = usar('/hallazgos?estado=en_curso&pagina=3');
    expect(result.current.filtro).toEqual({ estado: 'en_curso', riesgo: '', pagina: 3 });
  });

  it('una página inválida, cero o negativa cae a la primera, y los parámetros ajenos se ignoran', () => {
    for (const mala of ['abc', '0', '-2', '1.5']) {
      expect(usar(`/hallazgos?pagina=${mala}&otro=1`).result.current.filtro.pagina).toBe(1);
    }
    expect(usar('/hallazgos?otro=1').result.current.filtro).toEqual(POR_DEFECTO);
  });

  it('cambiar un filtro vuelve a la primera página y deja la dirección sin lo que es por defecto', () => {
    const { result } = usar('/hallazgos?pagina=4');
    act(() => {
      result.current.actualizar({ riesgo: 'alto' });
    });
    expect(result.current.filtro).toEqual({ estado: '', riesgo: 'alto', pagina: 1 });
    expect(result.current.direccion).toBe('?riesgo=alto');
  });

  it('cambiar de página conserva los filtros', () => {
    const { result } = usar('/hallazgos?estado=en_curso');
    act(() => {
      result.current.actualizar({ pagina: 2 });
    });
    expect(result.current.filtro).toEqual({ estado: 'en_curso', riesgo: '', pagina: 2 });
    expect(result.current.direccion).toBe('?estado=en_curso&pagina=2');
  });

  it('quitar un filtro lo borra de la dirección', () => {
    const { result } = usar('/hallazgos?estado=en_curso&riesgo=alto');
    act(() => {
      result.current.actualizar({ estado: '' });
    });
    expect(result.current.direccion).toBe('?riesgo=alto');
  });

  it('al cambiar de página el contenido vuelve arriba', () => {
    const contenido = document.createElement('main');
    contenido.id = 'contenido';
    contenido.scrollTop = 300;
    document.body.append(contenido);
    const { result } = usar('/hallazgos');
    act(() => {
      result.current.actualizar({ pagina: 2 });
    });
    expect(contenido.scrollTop).toBe(0);
    contenido.remove();
  });
});

describe('usePestanaUrl', () => {
  function usarPestana(direccion: string) {
    return renderHook(
      () => {
        const [pestana, cambiar] = usePestanaUrl(['resumen', 'matriz'] as const, 'resumen');
        return { pestana, cambiar, direccion: useLocation().search };
      },
      { wrapper: ambiente(direccion) },
    );
  }

  it('lee la pestaña de la dirección y, si no existe, usa la de por defecto', () => {
    expect(usarPestana('/paar/2027?pestana=matriz').result.current.pestana).toBe('matriz');
    expect(usarPestana('/paar/2027?pestana=inventada').result.current.pestana).toBe('resumen');
    expect(usarPestana('/paar/2027').result.current.pestana).toBe('resumen');
  });

  it('al cambiar de pestaña la escribe en la dirección; la de por defecto no se escribe', () => {
    const { result } = usarPestana('/paar/2027');
    act(() => {
      result.current.cambiar('matriz');
    });
    expect(result.current.direccion).toBe('?pestana=matriz');
    act(() => {
      result.current.cambiar('resumen');
    });
    expect(result.current.direccion).toBe('');
  });
});
