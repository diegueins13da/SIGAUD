/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import type { RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import { Tarjeta } from '@sigaud/ui';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion } from './api';
import { CampoGuardable } from './CampoGuardable';

type Aprobacion = RespuestaConfiguracionAuditoria['aprobacion'];
type CampoTextoAprobacion =
  | 'organoAprobador'
  | 'firmaElabora'
  | 'firmaAprueba'
  | 'fechaLimiteEnvio'
  | 'patronCodigoInformeInf'
  | 'patronCodigoInformeInt';
type CampoNumeroAprobacion =
  | 'plazoDiasAlto'
  | 'plazoDiasMedio'
  | 'plazoDiasBajo'
  | 'diasPorVencer'
  | 'diasVerificacionPosterior'
  | 'nivelesCoberturaObligatoria'
  | 'aniosRetencion';

/** Pestaña «Aprobación y plazos» (RF-95). Cada campo se guarda al salir, con la versión vigente de la fila. */
export function PestanaAprobacion({ aprobacion }: { aprobacion: Aprobacion }) {
  const { guardar } = useGuardarConfiguracion();

  const guardarCampo = async (campo: string, valor: unknown): Promise<void> => {
    await guardar({
      metodo: 'PATCH',
      ruta: '/aprobacion',
      cuerpo: { version: aprobacion.version, [campo]: valor },
    });
  };

  const texto = (clave: CampoTextoAprobacion, etiqueta: string, ayuda?: string) => {
    const valor = aprobacion[clave] ?? '';
    return (
      <CampoGuardable
        key={`${clave}:${valor}:${String(aprobacion.version)}`}
        etiqueta={etiqueta}
        valor={valor}
        {...(ayuda ? { ayuda } : {})}
        alGuardar={(nuevo) => guardarCampo(clave, nuevo)}
      />
    );
  };
  const numero = (clave: CampoNumeroAprobacion, etiqueta: string, ayuda?: string) => {
    const valor = String(aprobacion[clave]);
    return (
      <CampoGuardable
        key={`${clave}:${valor}:${String(aprobacion.version)}`}
        etiqueta={etiqueta}
        valor={valor}
        type="number"
        min={1}
        {...(ayuda ? { ayuda } : {})}
        alGuardar={(nuevo) => guardarCampo(clave, Number(nuevo))}
      />
    );
  };

  return (
    <div className="configuracion__rejilla">
      <Tarjeta titulo={t('configuracion.aprobacion.titulo')}>
        <div className="configuracion__campos">
          {texto(
            'organoAprobador',
            t('configuracion.aprobacion.organo'),
            t('configuracion.aprobacion.organoAyuda'),
          )}
          {texto('firmaElabora', t('configuracion.aprobacion.firmaElabora'))}
          {texto('firmaAprueba', t('configuracion.aprobacion.firmaAprueba'))}
          {texto(
            'fechaLimiteEnvio',
            t('configuracion.aprobacion.fechaLimite'),
            t('configuracion.aprobacion.fechaLimiteAyuda'),
          )}
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('configuracion.aprobacion.plazosTitulo')}>
        <div className="configuracion__campos">
          {numero('plazoDiasAlto', t('configuracion.aprobacion.plazoAlto'))}
          {numero('plazoDiasMedio', t('configuracion.aprobacion.plazoMedio'))}
          {numero('plazoDiasBajo', t('configuracion.aprobacion.plazoBajo'))}
          {numero('diasPorVencer', t('configuracion.aprobacion.diasPorVencer'))}
          {numero('diasVerificacionPosterior', t('configuracion.aprobacion.diasVerificacion'))}
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('configuracion.aprobacion.priorizacionTitulo')}>
        <div className="configuracion__campos">
          {numero(
            'nivelesCoberturaObligatoria',
            t('configuracion.aprobacion.nivelesObligatorios'),
            t('configuracion.aprobacion.nivelesObligatoriosAyuda'),
          )}
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('configuracion.aprobacion.codigosTitulo')}>
        <div className="configuracion__campos">
          {texto(
            'patronCodigoInformeInf',
            t('configuracion.aprobacion.patronInf'),
            t('configuracion.aprobacion.patronAyuda'),
          )}
          {texto(
            'patronCodigoInformeInt',
            t('configuracion.aprobacion.patronInt'),
            t('configuracion.aprobacion.patronAyuda'),
          )}
          {numero('aniosRetencion', t('configuracion.aprobacion.aniosRetencion'))}
        </div>
      </Tarjeta>
    </div>
  );
}
