import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/** Un tramo de la ruta que muestra la barra superior: «Cooperativa › Hallazgos › INF2027-1-01». */
export interface Miga {
  readonly texto: string;
  /** Sin ruta, el tramo no es un enlace (es el actual o no tiene página propia). */
  readonly ruta?: string;
}

interface ContextoMigas {
  readonly extra: readonly Miga[];
  readonly fijar: (migas: readonly Miga[]) => void;
}

const Contexto = createContext<ContextoMigas | undefined>(undefined);

/** Guarda los tramos que las pantallas de detalle agregan a la ruta (el código del hallazgo, el año del plan…). */
export function MigasProveedor({ children }: { children: ReactNode }) {
  const [extra, setExtra] = useState<readonly Miga[]>([]);
  const valor = useMemo(() => ({ extra, fijar: setExtra }), [extra]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Los tramos que la pantalla actual agregó, para que la barra superior los dibuje. */
export function useMigasExtra(): readonly Miga[] {
  return useContext(Contexto)?.extra ?? [];
}

/**
 * Una pantalla de detalle declara aquí su lugar en la ruta. Al salir de la pantalla los tramos desaparecen solos.
 * Sin proveedor (en pruebas de un componente suelto) no hace nada.
 */
export function useMigas(migas: readonly Miga[]): void {
  const fijar = useContext(Contexto)?.fijar;
  // Se compara por contenido: la pantalla escribe un arreglo nuevo en cada dibujo.
  const huella = JSON.stringify(migas);
  useEffect(() => {
    if (!fijar) return;
    fijar(JSON.parse(huella) as Miga[]);
    return () => {
      fijar([]);
    };
  }, [fijar, huella]);
}
