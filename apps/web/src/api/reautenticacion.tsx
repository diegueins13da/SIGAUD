import { Boton, CampoTexto, Modal } from '@sigaud/ui';
import { ShieldCheck } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n/textos';
import { textoDeFallo } from './mensajes';
import { ErrorApi, solicitar } from './cliente';

interface EsperaDeIdentidad {
  resolver: (confirmada: boolean) => void;
}

/**
 * Acciones sensibles del Administrador (08 §3): si el servidor responde `REAUTENTICACION_REQUERIDA`, pide la
 * contraseña (o un código del doble factor) en una ventana, la confirma y repite la acción una sola vez.
 *
 * `ejecutar` devuelve el resultado de la acción, o `undefined` si la persona cerró la ventana sin confirmar.
 * `dialogo` es la ventana: hay que dibujarla en la pantalla que usa el hook.
 */
export function useAccionSensible(): {
  ejecutar: <T>(accion: () => Promise<T>) => Promise<T | undefined>;
  dialogo: ReactNode;
} {
  const [abierta, setAbierta] = useState(false);
  const espera = useRef<EsperaDeIdentidad | undefined>(undefined);

  const pedirIdentidad = (): Promise<boolean> =>
    new Promise((resolver) => {
      espera.current = { resolver };
      setAbierta(true);
    });

  async function ejecutar<T>(accion: () => Promise<T>): Promise<T | undefined> {
    try {
      return await accion();
    } catch (error) {
      if (!(error instanceof ErrorApi && error.codigo === 'REAUTENTICACION_REQUERIDA')) throw error;
    }
    if (!(await pedirIdentidad())) return undefined;
    return accion();
  }

  const cerrar = (confirmada: boolean): void => {
    setAbierta(false);
    espera.current?.resolver(confirmada);
    espera.current = undefined;
  };

  return {
    ejecutar,
    dialogo: abierta ? <DialogoIdentidad alResolver={cerrar} /> : null,
  };
}

function DialogoIdentidad({ alResolver }: { alResolver: (confirmada: boolean) => void }) {
  const [usaCodigo, setUsaCodigo] = useState(false);
  const [valor, setValor] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [enviando, setEnviando] = useState(false);

  async function confirmar(): Promise<void> {
    if (valor.trim() === '') return;
    setEnviando(true);
    setError(undefined);
    try {
      await solicitar('POST', '/api/v1/autenticacion/reautenticar', {
        cuerpo: usaCodigo ? { codigo: valor.trim() } : { contrasena: valor },
      });
      alResolver(true);
    } catch (fallo) {
      setError(textoDeFallo(fallo));
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto
      alCerrar={() => {
        alResolver(false);
      }}
      titulo={t('reautenticacion.titulo')}
      descripcion={t('reautenticacion.descripcion')}
      error={error}
      pie={
        <>
          <Boton
            variante="secundario"
            onClick={() => {
              alResolver(false);
            }}
          >
            {t('comun.cancelar')}
          </Boton>
          <Boton
            icono={<ShieldCheck size={16} />}
            cargando={enviando}
            onClick={() => {
              void confirmar();
            }}
          >
            {t('reautenticacion.confirmar')}
          </Boton>
        </>
      }
    >
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          void confirmar();
        }}
      >
        <CampoTexto
          etiqueta={usaCodigo ? t('reautenticacion.codigo') : t('reautenticacion.contrasena')}
          type={usaCodigo ? 'text' : 'password'}
          autoComplete={usaCodigo ? 'one-time-code' : 'current-password'}
          value={valor}
          onChange={(evento) => {
            setValor(evento.target.value);
          }}
        />
        <button
          type="button"
          className="reautenticacion__cambiar"
          onClick={() => {
            setUsaCodigo(!usaCodigo);
            setValor('');
            setError(undefined);
          }}
        >
          {usaCodigo ? t('reautenticacion.usarContrasena') : t('reautenticacion.usarCodigo')}
        </button>
      </form>
    </Modal>
  );
}
