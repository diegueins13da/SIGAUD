import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';

describe('barra lateral: logo de la cooperativa', () => {
  it('muestra el logo guardado en lugar de la letra', async () => {
    const sesion = sesionDe('administrador');
    instalarServidorFalso({
      [SESION]: respuestaSesion({
        ...sesion,
        organizacion: { ...sesion.organizacion, tieneLogo: true },
      }),
    });
    renderizarAplicacion('/administracion/bitacora');
    await waitFor(() => {
      expect(document.querySelector('.barra-lateral__marca')).not.toBeNull();
    });
    const logo = document.querySelector('img.barra-lateral__logotipo--imagen');
    expect(logo).toHaveAttribute('src', '/api/v1/configuracion/organizacion/logo');
    expect(document.querySelector('span.barra-lateral__logotipo')).toBeNull();
  });

  it('sin logo muestra la letra de la marca', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('administrador')) });
    renderizarAplicacion('/administracion/bitacora');
    await waitFor(() => {
      expect(document.querySelector('.barra-lateral__marca')).not.toBeNull();
    });
    expect(document.querySelector('img.barra-lateral__logotipo--imagen')).toBeNull();
    expect(document.querySelector('span.barra-lateral__logotipo')).toHaveTextContent('S');
  });
});
