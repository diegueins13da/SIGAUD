import '@sigaud/ui/estilos.css';
import './estilos.css';
import { AvisosProveedor } from '@sigaud/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Aplicacion } from './aplicacion';
import { SesionProveedor } from './autenticacion/sesion';

const clienteConsultas = new QueryClient({
  defaultOptions: {
    // Los datos de auditoría cambian por acciones de otras personas: se revalidan al volver a la pestaña.
    queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 },
  },
});

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Falta el elemento #raiz en index.html');

createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <AvisosProveedor>
        <BrowserRouter>
          <SesionProveedor>
            <Aplicacion />
          </SesionProveedor>
        </BrowserRouter>
      </AvisosProveedor>
    </QueryClientProvider>
  </StrictMode>,
);
