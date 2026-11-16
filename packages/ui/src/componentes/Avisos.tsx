import * as Aviso from '@radix-ui/react-toast';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type TipoAviso = 'informacion' | 'error';

interface DatosAviso {
  /** Cambia en cada aviso: así uno nuevo reemplaza al anterior aunque tenga el mismo texto. */
  id: number;
  texto: string;
  tipo: TipoAviso;
}

interface ControlAvisos {
  mostrar: (texto: string, tipo?: TipoAviso) => void;
}

const ContextoAvisos = createContext<ControlAvisos | undefined>(undefined);

/** Duración del aviso en pantalla: entre 6 y 9 segundos (06 §4). */
const DURACION_MS = 7000;

/** Muestra los avisos (*toasts*) abajo al centro, de uno en uno, sin botón "Deshacer" (02 §7). */
export function AvisosProveedor({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<DatosAviso | undefined>(undefined);
  const mostrar = useCallback((texto: string, tipo: TipoAviso = 'informacion') => {
    setAviso((anterior) => ({ id: (anterior?.id ?? 0) + 1, texto, tipo }));
  }, []);
  const control = useMemo(() => ({ mostrar }), [mostrar]);

  return (
    <ContextoAvisos.Provider value={control}>
      <Aviso.Provider duration={DURACION_MS} label="Aviso">
        {children}
        {aviso ? (
          <Aviso.Root
            key={aviso.id}
            className={`sg-aviso${aviso.tipo === 'error' ? ' sg-aviso--error' : ''}`}
            type={aviso.tipo === 'error' ? 'foreground' : 'background'}
            onOpenChange={(abierto) => {
              if (!abierto) setAviso(undefined);
            }}
          >
            {/* El ícono repite lo que dice el color: un aviso de error se reconoce también sin verlo. */}
            {aviso.tipo === 'error' ? (
              <CircleAlert
                size={20}
                aria-hidden="true"
                className="sg-aviso__icono sg-aviso__icono--error"
              />
            ) : (
              <CircleCheck size={20} aria-hidden="true" className="sg-aviso__icono" />
            )}
            <Aviso.Description className="sg-aviso__texto">{aviso.texto}</Aviso.Description>
          </Aviso.Root>
        ) : null}
        <Aviso.Viewport className="sg-aviso-vista" label="Avisos ({hotkey})" />
      </Aviso.Provider>
    </ContextoAvisos.Provider>
  );
}

/** Acceso a los avisos desde cualquier componente dentro de `AvisosProveedor`. */
export function useAvisos(): ControlAvisos {
  const control = useContext(ContextoAvisos);
  if (!control) throw new Error('useAvisos debe usarse dentro de AvisosProveedor');
  return control;
}
