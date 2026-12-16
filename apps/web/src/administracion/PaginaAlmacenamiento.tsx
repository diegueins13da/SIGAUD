import type { RespuestaAlmacenamiento, ResultadoPruebaAdministracion } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoTexto,
  EstadoVacio,
  Esqueleto,
  Tarjeta,
  useAvisos,
} from '@sigaud/ui';
import { AlertCircle, FolderCheck, Save } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { t } from '../i18n/textos';
import {
  useAlmacenamiento,
  useGuardarAlmacenamiento,
  useProbarAlmacenamiento,
} from './api-administracion';
import { ResultadoPrueba } from './ResultadoPrueba';

const comoLista = (texto: string): string[] =>
  texto
    .split(/[,\n]/)
    .map((parte) => parte.trim())
    .filter((parte) => parte !== '');

/**
 * Almacenamiento (RF-103): carpeta raíz de los archivos en el NAS, tamaño máximo, tipos de archivo permitidos y
 * dominios aceptados para los enlaces de SharePoint. La prueba escribe, lee y borra un archivo en la carpeta.
 */
export default function PaginaAlmacenamiento() {
  const consulta = useAlmacenamiento();
  return (
    <>
      <CabeceraPagina
        titulo={t('almacenamiento.titulo')}
        subtitulo={t('almacenamiento.subtitulo')}
      />
      {consulta.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('almacenamiento.error')} />
      ) : null}
      {consulta.data ? <Formulario inicial={consulta.data} /> : null}
    </>
  );
}

function Formulario({ inicial }: { inicial: RespuestaAlmacenamiento }) {
  const avisos = useAvisos();
  const guardar = useGuardarAlmacenamiento();
  const probar = useProbarAlmacenamiento();
  const { ejecutar, dialogo } = useAccionSensible();
  const [raiz, setRaiz] = useState(inicial.raiz);
  const [tamano, setTamano] = useState(String(inicial.tamanoMaximoMb));
  const [extensiones, setExtensiones] = useState(inicial.extensiones.join(', '));
  const [dominios, setDominios] = useState(inicial.dominiosSharePoint.join(', '));
  const [resultado, setResultado] = useState<ResultadoPruebaAdministracion | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function probarCarpeta(): Promise<void> {
    setError(undefined);
    setResultado(undefined);
    try {
      setResultado(await probar.mutateAsync(raiz.trim()));
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  async function guardarCambios(): Promise<void> {
    setError(undefined);
    try {
      const extensionesLista = comoLista(extensiones);
      const hecho = await ejecutar(() =>
        guardar
          .mutateAsync({
            raiz: raiz.trim(),
            tamanoMaximoMb: Number(tamano),
            ...(extensionesLista.length > 0 ? { extensiones: extensionesLista } : {}),
            dominiosSharePoint: comoLista(dominios),
          })
          .then(() => true),
      );
      if (hecho) avisos.mostrar(t('almacenamiento.guardado'));
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Tarjeta titulo={t('almacenamiento.carpeta')}>
      {!inicial.configurado ? (
        <p className="configuracion__ayuda">{t('almacenamiento.sinConfigurar')}</p>
      ) : null}
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('almacenamiento.campos.raiz')}
          ayuda={t('almacenamiento.campos.raizAyuda')}
          value={raiz}
          error={erroresDeCampo.raiz}
          onChange={(e) => {
            setRaiz(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('almacenamiento.campos.tamano')}
          type="number"
          value={tamano}
          error={erroresDeCampo.tamanoMaximoMb}
          onChange={(e) => {
            setTamano(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('almacenamiento.campos.extensiones')}
          ayuda={t('almacenamiento.campos.extensionesAyuda')}
          value={extensiones}
          error={erroresDeCampo.extensiones}
          onChange={(e) => {
            setExtensiones(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('almacenamiento.campos.dominios')}
          ayuda={t('almacenamiento.campos.dominiosAyuda')}
          value={dominios}
          error={erroresDeCampo.dominiosSharePoint}
          onChange={(e) => {
            setDominios(e.target.value);
          }}
        />
      </div>
      {error ? (
        <p className="configuracion__ayuda" role="alert">
          {error}
        </p>
      ) : null}
      <ResultadoPrueba resultado={resultado} />
      <div className="configuracion__acciones configuracion__acciones--pie">
        <Boton
          variante="secundario"
          icono={<FolderCheck size={16} />}
          cargando={probar.isPending}
          onClick={() => {
            void probarCarpeta();
          }}
        >
          {t('almacenamiento.probar')}
        </Boton>
        <Boton
          icono={<Save size={16} />}
          cargando={guardar.isPending}
          onClick={() => {
            void guardarCambios();
          }}
        >
          {t('almacenamiento.guardar')}
        </Boton>
      </div>
      {dialogo}
    </Tarjeta>
  );
}
