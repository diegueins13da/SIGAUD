import { Check } from 'lucide-react';

export interface PasoFlujo {
  titulo: string;
  subtitulo?: string;
}

interface PropiedadesPasos {
  descripcion: string;
  pasos: readonly PasoFlujo[];
  /** Índice (desde 0) del paso en curso; los anteriores se muestran como hechos. */
  actual: number;
}

/** Indicador de un flujo por pasos, como Borrador → Aprobado → Enviado (06 §4). */
export function Pasos({ descripcion, pasos, actual }: PropiedadesPasos) {
  return (
    <ol className="sg-pasos" aria-label={descripcion}>
      {pasos.map((paso, indice) => {
        const hecho = indice < actual;
        const esActual = indice === actual;
        return (
          <li
            key={paso.titulo}
            className={`sg-paso${esActual ? ' sg-paso--actual' : ''}${hecho ? ' sg-paso--hecho' : ''}`}
            aria-current={esActual ? 'step' : undefined}
          >
            <span className="sg-paso__numero" aria-hidden="true">
              {hecho ? <Check size={16} /> : indice + 1}
            </span>
            <span>
              <span className="sg-paso__titulo">{paso.titulo}</span>
              {hecho ? <span className="sg-solo-lectores"> (completado)</span> : null}
              {paso.subtitulo ? (
                <span className="sg-paso__subtitulo"> {paso.subtitulo}</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
