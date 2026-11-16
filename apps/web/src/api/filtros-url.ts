import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';

type Valor = string | number;

/**
 * Filtros, orden y página de una lista, guardados en la dirección (`?estado=en_curso&pagina=3`). Así sobreviven
 * a recargar la página, al botón Atrás y a cambiar de módulo y volver, y se pueden compartir como enlace.
 *
 * Cada clave de `porDefecto` es un parámetro: un número se lee como número entero positivo y un texto, tal cual.
 * Lo que no se reconoce o no es válido cae al valor por defecto (nunca rompe la pantalla) y los valores por defecto
 * no se escriben en la dirección, para que quede corta. Cambiar un filtro vuelve a la página 1 y reemplaza la entrada
 * del historial; cambiar de página agrega una. Al cambiar de página, el contenido vuelve arriba.
 *
 * Solo se leen los parámetros que declara `porDefecto`: los nombres de la dirección nunca se usan como claves.
 */
export function useFiltrosUrl<T extends { [K in keyof T]: Valor }>(
  porDefecto: T,
  opciones: { readonly claveDePagina?: string } = {},
): readonly [T, (cambios: Partial<T>) => void] {
  const [parametros, setParametros] = useSearchParams();
  const claveDePagina = opciones.claveDePagina ?? 'pagina';
  // El objeto de valores por defecto se escribe en el componente: se compara por contenido, no por identidad.
  const huella = JSON.stringify(porDefecto);
  const base = useMemo(
    () => new Map(Object.entries(JSON.parse(huella) as Record<string, Valor>)),
    [huella],
  );

  const actual = useMemo(() => {
    const filtro = new Map<string, Valor>();
    for (const [clave, valorBase] of base) {
      const texto = parametros.get(clave);
      if (texto === null || texto === '') {
        filtro.set(clave, valorBase);
      } else if (typeof valorBase === 'number') {
        const numero = Number(texto);
        filtro.set(clave, Number.isInteger(numero) && numero >= 1 ? numero : valorBase);
      } else {
        filtro.set(clave, texto);
      }
    }
    return filtro;
  }, [parametros, base]);

  const pagina = actual.get(claveDePagina);
  const paginaAnterior = useRef(pagina);
  useEffect(() => {
    if (paginaAnterior.current !== pagina) {
      paginaAnterior.current = pagina;
      const contenido = document.getElementById('contenido');
      if (contenido) contenido.scrollTop = 0;
    }
  }, [pagina]);

  const actualizar = useCallback(
    (cambios: Partial<T>) => {
      const siguiente = new Map(actual);
      const pedidos = new Map<string, Valor>(
        Object.entries(cambios).filter((par): par is [string, Valor] => par[1] !== undefined),
      );
      for (const [clave, valor] of pedidos) siguiente.set(clave, valor);
      const cambiaLaPagina = pedidos.has(claveDePagina);
      // Un filtro nuevo cambia la lista: se vuelve a la primera página.
      if (!cambiaLaPagina && base.has(claveDePagina)) {
        siguiente.set(claveDePagina, base.get(claveDePagina) ?? 1);
      }
      const nuevos = new URLSearchParams(parametros);
      for (const [clave, valor] of siguiente) {
        if (valor === base.get(clave) || valor === '') nuevos.delete(clave);
        else nuevos.set(clave, String(valor));
      }
      setParametros(nuevos, { replace: !cambiaLaPagina });
    },
    [actual, base, claveDePagina, parametros, setParametros],
  );

  return [Object.fromEntries(actual) as T, actualizar] as const;
}

/**
 * La pestaña activa de una pantalla, guardada en la dirección (`?pestana=matriz`). Una pestaña que no existe
 * cae a la de por defecto.
 */
export function usePestanaUrl<V extends string>(
  validas: readonly V[],
  porDefecto: V,
): readonly [V, (pestana: string) => void] {
  const [filtro, actualizar] = useFiltrosUrl<{ pestana: string }>({ pestana: porDefecto });
  const pestana = validas.find((valida) => valida === filtro.pestana) ?? porDefecto;
  return [
    pestana,
    (nueva) => {
      actualizar({ pestana: nueva });
    },
  ];
}
