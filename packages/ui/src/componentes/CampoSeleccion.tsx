import { useId, type ComponentProps } from 'react';

export interface OpcionSeleccion {
  valor: string;
  etiqueta: string;
  /** Título del grupo en el que se muestra. Las opciones sin grupo van primero, sueltas. */
  grupo?: string;
  /** Se ve pero no se puede elegir (por ejemplo, algo que ya está ocupado). */
  deshabilitada?: boolean;
}

/** Agrupa las opciones conservando el orden: primero las sueltas y luego cada grupo en el orden en que aparece. */
function agruparOpciones(opciones: readonly OpcionSeleccion[]) {
  const sueltas = opciones.filter((opcion) => opcion.grupo === undefined);
  const grupos = new Map<string, OpcionSeleccion[]>();
  for (const opcion of opciones) {
    if (opcion.grupo === undefined) continue;
    grupos.set(opcion.grupo, [...(grupos.get(opcion.grupo) ?? []), opcion]);
  }
  return { sueltas, grupos: [...grupos.entries()] };
}

export interface PropiedadesCampoSeleccion extends Omit<
  ComponentProps<'select'>,
  'id' | 'children'
> {
  etiqueta: string;
  opciones: readonly OpcionSeleccion[];
  ayuda?: string;
  error?: string | undefined;
}

/** Lista desplegable nativa con la etiqueta encima y la ayuda y el error debajo (06 §6). */
export function CampoSeleccion({
  etiqueta,
  opciones,
  ayuda,
  error,
  className,
  ...resto
}: PropiedadesCampoSeleccion) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const descritoPor = [error ? idError : '', ayuda ? idAyuda : ''].filter(Boolean).join(' ');
  const { sueltas, grupos } = agruparOpciones(opciones);
  return (
    <div className="sg-campo">
      <label htmlFor={id} className="sg-campo__etiqueta">
        {etiqueta}
      </label>
      <select
        id={id}
        className={['sg-entrada', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={descritoPor || undefined}
        {...resto}
      >
        {sueltas.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor} disabled={opcion.deshabilitada}>
            {opcion.etiqueta}
          </option>
        ))}
        {grupos.map(([titulo, delGrupo]) => (
          <optgroup key={titulo} label={titulo}>
            {delGrupo.map((opcion) => (
              <option key={opcion.valor} value={opcion.valor} disabled={opcion.deshabilitada}>
                {opcion.etiqueta}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {ayuda ? (
        <span id={idAyuda} className="sg-campo__ayuda">
          {ayuda}
        </span>
      ) : null}
      {error ? (
        <span id={idError} className="sg-campo__error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
