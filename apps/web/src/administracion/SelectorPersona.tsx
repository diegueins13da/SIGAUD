import { CampoSeleccion } from '@sigaud/ui';
import { t } from '../i18n/textos';
import { useUsuarios } from './api-administracion';

/**
 * Las áreas solo **relacionan** con una persona: se elige de la lista de cuentas y nunca se vuelven a escribir su nombre
 * ni su correo, que se piden una sola vez en «Personas» (ADR-071).
 *
 * - `auditados` (titular y suplente): cuentas activas con el rol de Auditado, para que la persona vea los hallazgos de su
 *   área al ingresar.
 * - `todas` (jefe del área): cuentas activas de cualquier rol con correo.
 */
interface Propiedades {
  /** Identificador de la cuenta elegida, o vacío si no hay ninguna. */
  valor: string;
  alCambiar: (usuarioId: string) => void;
  etiqueta: string;
  quienes?: 'auditados' | 'todas';
  /** Texto de la opción vacía; sin él, hay que elegir a alguien. */
  opcionVacia?: string;
}

export function SelectorPersona({
  valor,
  alCambiar,
  etiqueta,
  quienes = 'auditados',
  opcionVacia,
}: Propiedades) {
  const usuarios = useUsuarios();
  const cuentas = (usuarios.data ?? []).filter(
    (usuario) =>
      usuario.activo &&
      usuario.correo !== null &&
      (quienes === 'todas' || (usuario.rol.claveBase ?? usuario.rol.clave) === 'auditado'),
  );
  const elegida = cuentas.find((cuenta) => cuenta.id === valor);

  const ayuda =
    cuentas.length === 0
      ? t('cargos.persona.ayudaSinCuentas')
      : quienes === 'todas'
        ? t('cargos.persona.ayudaJefe')
        : t('cargos.persona.ayuda');

  return (
    <>
      <CampoSeleccion
        etiqueta={etiqueta}
        ayuda={ayuda}
        opciones={[
          { valor: '', etiqueta: opcionVacia ?? t('cargos.persona.elegir') },
          ...cuentas.map((cuenta) => ({
            valor: cuenta.id,
            etiqueta: `${cuenta.nombreCompleto} (${cuenta.nombreUsuario})`,
          })),
        ]}
        value={valor}
        onChange={(e) => {
          alCambiar(e.target.value);
        }}
      />
      {elegida ? (
        <p className="configuracion__ayuda">
          {elegida.correo}
          {quienes === 'auditados' && elegida.areas.length > 0
            ? ` · ${t('cargos.persona.yaEsTitular', { areas: elegida.areas.join(', ') })}`
            : ''}
        </p>
      ) : null}
    </>
  );
}

/** Nombre de la cuenta elegida, para los avisos de «hecho». */
export function useNombreDeCuenta(usuarioId: string): string {
  const usuarios = useUsuarios();
  return usuarios.data?.find((usuario) => usuario.id === usuarioId)?.nombreCompleto ?? '';
}
