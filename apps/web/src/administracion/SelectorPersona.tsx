import { CampoSeleccion, CampoTexto } from '@sigaud/ui';
import { t } from '../i18n/textos';
import { useUsuarios } from './api-administracion';

/** Valor del selector cuando la persona no tiene cuenta en SIGAUD y se escriben sus datos a mano. */
export const OTRA_PERSONA = '__otra';

export interface PersonaElegida {
  /** Vacío (nada elegido), {@link OTRA_PERSONA} o el identificador de la cuenta. */
  usuarioId: string;
  nombre: string;
  correo: string;
}

export const PERSONA_VACIA: PersonaElegida = { usuarioId: '', nombre: '', correo: '' };

/** Lo que se envía a la API: con cuenta, además de sus datos, el identificador que la vincula (ADR-069). */
export const entradaDePersona = (persona: PersonaElegida) => ({
  nombre: persona.nombre,
  correo: persona.correo,
  ...(persona.usuarioId !== '' && persona.usuarioId !== OTRA_PERSONA
    ? { usuarioId: persona.usuarioId }
    : {}),
});

interface Propiedades {
  valor: PersonaElegida;
  alCambiar: (persona: PersonaElegida) => void;
  etiquetas: { persona: string; nombre: string; correo: string };
}

/**
 * Elige a la persona de una lista de cuentas en vez de escribir su nombre y correo: así el cargo queda vinculado a
 * la cuenta y la persona ve los hallazgos de su área al ingresar. Solo se ofrecen cuentas activas con el rol de
 * Auditado; quien no tiene cuenta se escribe a mano con «Otra persona».
 */
export function SelectorPersona({ valor, alCambiar, etiquetas }: Propiedades) {
  const usuarios = useUsuarios();
  const cuentas = (usuarios.data ?? []).filter(
    (usuario) =>
      usuario.activo &&
      usuario.correo !== null &&
      (usuario.rol.claveBase ?? usuario.rol.clave) === 'auditado',
  );
  const elegida = cuentas.find((cuenta) => cuenta.id === valor.usuarioId);

  return (
    <>
      <CampoSeleccion
        etiqueta={etiquetas.persona}
        ayuda={t(cuentas.length > 0 ? 'cargos.persona.ayuda' : 'cargos.persona.ayudaSinCuentas')}
        opciones={[
          { valor: '', etiqueta: t('cargos.persona.elegir') },
          ...cuentas.map((cuenta) => ({
            valor: cuenta.id,
            etiqueta: `${cuenta.nombreCompleto} (${cuenta.nombreUsuario})`,
          })),
          { valor: OTRA_PERSONA, etiqueta: t('cargos.persona.otra') },
        ]}
        value={valor.usuarioId}
        onChange={(e) => {
          const id = e.target.value;
          const cuenta = cuentas.find((c) => c.id === id);
          alCambiar(
            cuenta
              ? { usuarioId: id, nombre: cuenta.nombreCompleto, correo: cuenta.correo ?? '' }
              : { usuarioId: id, nombre: '', correo: '' },
          );
        }}
      />
      {elegida ? (
        <p className="configuracion__ayuda">
          {elegida.correo}
          {elegida.areas.length > 0
            ? ` · ${t('cargos.persona.yaEsTitular', { areas: elegida.areas.join(', ') })}`
            : ''}
        </p>
      ) : null}
      {valor.usuarioId === OTRA_PERSONA ? (
        <>
          <CampoTexto
            etiqueta={etiquetas.nombre}
            value={valor.nombre}
            onChange={(e) => {
              alCambiar({ ...valor, nombre: e.target.value });
            }}
          />
          <CampoTexto
            etiqueta={etiquetas.correo}
            type="email"
            value={valor.correo}
            onChange={(e) => {
              alCambiar({ ...valor, correo: e.target.value });
            }}
          />
        </>
      ) : null}
    </>
  );
}
