import { Boton, EstadoVacio } from '@sigaud/ui';
import { TriangleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../i18n/textos';

interface Propiedades {
  readonly children: ReactNode;
}

interface Estado {
  readonly fallo: boolean;
}

/**
 * Red de seguridad de la pantalla: si un componente lanza una excepción al dibujarse, en lugar de dejar la
 * página en blanco muestra un mensaje con una salida. El shell le pone una `key` por ruta, así que al navegar
 * a otra pantalla se recupera sola. No muestra detalles técnicos al usuario; el error queda en la consola.
 */
export class LimiteDeErrores extends Component<Propiedades, Estado> {
  override state: Estado = { fallo: false };

  static getDerivedStateFromError(): Estado {
    return { fallo: true };
  }

  override componentDidCatch(error: Error, informacion: ErrorInfo): void {
    console.error('Error al dibujar la pantalla', error, informacion.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.fallo) return this.props.children;
    return (
      <EstadoVacio
        icono={<TriangleAlert size={32} />}
        titulo={t('shell.errorPantalla.titulo')}
        descripcion={t('shell.errorPantalla.descripcion')}
        accion={
          <Boton
            onClick={() => {
              this.setState({ fallo: false });
            }}
          >
            {t('shell.errorPantalla.reintentar')}
          </Boton>
        }
      />
    );
  }
}
