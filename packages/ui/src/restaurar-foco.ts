import { useLayoutEffect, useRef } from 'react';

/**
 * Devuelve el foco al elemento que abrió una ventana (modal, panel o confirmación) cuando esta se cierra. Radix
 * solo lo hace si la ventana tiene un `Trigger`; aquí se abren con un estado, así que sin esto el foco caería
 * en `<body>` y quien navega con teclado o lector de pantalla perdería su lugar (WCAG 2.4.3).
 *
 * El elemento se guarda al abrir, en un efecto de maquetación: corre antes de que Radix mueva el foco al
 * interior. Si al cerrar el elemento ya no existe, el foco pasa al contenido principal.
 */
export function useRestaurarFoco(abierto: boolean): (evento: Event) => void {
  const anterior = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    // Si nada tenía el foco (queda en <body>), no hay a qué volver: al cerrar pasa al contenido principal.
    if (
      abierto &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
    ) {
      anterior.current = document.activeElement;
    }
  }, [abierto]);

  return (evento) => {
    evento.preventDefault();
    const destino = anterior.current?.isConnected
      ? anterior.current
      : document.getElementById('contenido');
    destino?.focus({ preventScroll: true });
    anterior.current = null;
  };
}
