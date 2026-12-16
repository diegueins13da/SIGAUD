/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import {
  TAMANO_MAXIMO_LOGO_BYTES,
  TIPOS_LOGO,
  type RespuestaConfiguracionAuditoria,
} from '@sigaud/shared';
import { Boton, DialogoConfirmacion, Tarjeta, useAvisos } from '@sigaud/ui';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion } from './api';
import { CampoGuardable } from './CampoGuardable';

type Organizacion = RespuestaConfiguracionAuditoria['organizacion'];
type CampoOrganizacion = Exclude<keyof Organizacion, 'tieneLogo'>;

/** Convierte los bytes de un archivo a base64 sin desbordar la pila con archivos grandes. */
function aBase64(bytes: Uint8Array): string {
  let binario = '';
  const bloque = 0x8000;
  for (let inicio = 0; inicio < bytes.length; inicio += bloque) {
    binario += String.fromCharCode(...bytes.subarray(inicio, inicio + bloque));
  }
  return btoa(binario);
}

/** Pestaña «Cooperativa» (RF-90): datos, cifras de referencia y logo. Se guarda al salir de cada campo. */
export function PestanaCooperativa({ organizacion }: { organizacion: Organizacion }) {
  const { guardar, guardarConAviso } = useGuardarConfiguracion();
  const avisos = useAvisos();
  const selector = useRef<HTMLInputElement>(null);
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false);
  // Cambia con cada logo nuevo para que el navegador no muestre el anterior desde su caché.
  const [versionLogo, setVersionLogo] = useState(0);

  const campo = (
    clave: CampoOrganizacion,
    etiqueta: string,
    opciones: { ayuda?: string; inputMode?: 'numeric' } = {},
  ) => {
    const valor = organizacion[clave] ?? '';
    return (
      <CampoGuardable
        key={`${clave}:${valor}`}
        etiqueta={etiqueta}
        valor={valor}
        {...opciones}
        alGuardar={async (texto) => {
          await guardar({ metodo: 'PATCH', ruta: '/organizacion', cuerpo: { [clave]: texto } });
        }}
      />
    );
  };

  async function elegirLogo(archivo: File | undefined): Promise<void> {
    if (!archivo) return;
    const tipo = TIPOS_LOGO.find((permitido) => permitido === archivo.type);
    if (!tipo) {
      avisos.mostrar(t('errores.TIPO_ARCHIVO_NO_PERMITIDO'), 'error');
      return;
    }
    if (archivo.size > TAMANO_MAXIMO_LOGO_BYTES) {
      avisos.mostrar(t('errores.ARCHIVO_MUY_GRANDE'), 'error');
      return;
    }
    try {
      const bytes = new Uint8Array(await archivo.arrayBuffer());
      await guardar({
        metodo: 'POST',
        ruta: '/organizacion/logo',
        cuerpo: { nombreArchivo: archivo.name, tipoMime: tipo, contenidoBase64: aBase64(bytes) },
      });
      setVersionLogo((anterior) => anterior + 1);
    } catch (error) {
      avisos.mostrar(textoDeFallo(error), 'error');
    }
  }

  return (
    <div className="configuracion__rejilla">
      <Tarjeta titulo={t('configuracion.cooperativa.titulo')}>
        <div className="configuracion__campos">
          {campo('nombre', t('configuracion.cooperativa.nombre'))}
          {campo('nombreCorto', t('configuracion.cooperativa.nombreCorto'), {
            ayuda: t('configuracion.cooperativa.nombreCortoAyuda'),
          })}
          {campo('ruc', t('configuracion.cooperativa.ruc'), {
            ayuda: t('configuracion.cooperativa.rucAyuda'),
            inputMode: 'numeric',
          })}
          {campo('ciudad', t('configuracion.cooperativa.ciudad'))}
          {campo('segmento', t('configuracion.cooperativa.segmento'), {
            ayuda: t('configuracion.cooperativa.segmentoAyuda'),
          })}
          {campo('siglaEnteControl', t('configuracion.cooperativa.siglaEnteControl'))}
          {campo('nombreEnteControl', t('configuracion.cooperativa.nombreEnteControl'))}
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('configuracion.cooperativa.logo')}>
        <p className="configuracion__ayuda">{t('configuracion.cooperativa.logoAyuda')}</p>
        {organizacion.tieneLogo ? (
          <img
            className="configuracion__logo"
            src={`/api/v1/configuracion/organizacion/logo?v=${String(versionLogo)}`}
            alt={t('configuracion.cooperativa.logoActual')}
          />
        ) : (
          <p>{t('configuracion.cooperativa.sinLogo')}</p>
        )}
        <input
          ref={selector}
          type="file"
          className="sg-solo-lectores"
          accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
          aria-label={t('configuracion.cooperativa.subirLogo')}
          tabIndex={-1}
          onChange={(evento) => {
            void elegirLogo(evento.target.files?.[0]);
            evento.target.value = '';
          }}
        />
        <div className="configuracion__acciones">
          <Boton
            variante="secundario"
            icono={<ImagePlus size={16} />}
            onClick={() => selector.current?.click()}
          >
            {organizacion.tieneLogo
              ? t('configuracion.cooperativa.cambiarLogo')
              : t('configuracion.cooperativa.subirLogo')}
          </Boton>
          {organizacion.tieneLogo ? (
            <Boton
              variante="peligro"
              icono={<Trash2 size={16} />}
              onClick={() => {
                setConfirmandoQuitar(true);
              }}
            >
              {t('configuracion.cooperativa.quitarLogo')}
            </Boton>
          ) : null}
        </div>
      </Tarjeta>

      <Tarjeta titulo={t('configuracion.cooperativa.cifras')}>
        <p className="configuracion__ayuda">{t('configuracion.cooperativa.cifrasAyuda')}</p>
        <div className="configuracion__campos">
          {campo('referenciaActivos', t('configuracion.cooperativa.referenciaActivos'))}
          {campo('referenciaCartera', t('configuracion.cooperativa.referenciaCartera'))}
          {campo('referenciaMorosidad', t('configuracion.cooperativa.referenciaMorosidad'))}
          {campo('referenciaSocios', t('configuracion.cooperativa.referenciaSocios'))}
          {campo('referenciaAgencias', t('configuracion.cooperativa.referenciaAgencias'))}
        </div>
      </Tarjeta>

      <DialogoConfirmacion
        abierto={confirmandoQuitar}
        alCerrar={() => {
          setConfirmandoQuitar(false);
        }}
        titulo={t('configuracion.cooperativa.quitarLogoTitulo')}
        descripcion={t('configuracion.cooperativa.quitarLogoDescripcion')}
        textoConfirmar={t('configuracion.cooperativa.quitar')}
        textoCancelar={t('comun.cancelar')}
        peligro
        alConfirmar={() => {
          setConfirmandoQuitar(false);
          void guardarConAviso({ metodo: 'DELETE', ruta: '/organizacion/logo' });
        }}
      />
    </div>
  );
}
