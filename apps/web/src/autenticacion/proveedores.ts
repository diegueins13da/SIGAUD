import { useQuery } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

export interface Proveedores {
  local: boolean;
  ldap: boolean;
}

/** Qué métodos de ingreso hay habilitados (RF-01 y RF-02). Si no se puede saber, devuelve `undefined`. */
export function useProveedores(): Proveedores | undefined {
  const consulta = useQuery({
    queryKey: ['autenticacion', 'proveedores'],
    queryFn: () =>
      solicitar<Proveedores>('GET', '/api/v1/autenticacion/proveedores', {
        sinAvisoDeExpiracion: true,
      }),
    retry: false,
    staleTime: 60_000,
  });
  return consulta.data;
}
