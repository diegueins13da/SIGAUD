import {
  esquemaAgregarEnlacePapel,
  esquemaReunionCierre,
  type RespuestaDetalleInforme,
} from '@sigaud/shared';
import { Boton, CampoAreaTexto, CampoTexto, CasillaVerificacion, Modal } from '@sigaud/ui';
import { useState } from 'react';
import { textoDeFallo, textoDeValidacion } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useCambioInforme } from './api';

interface PropiedadesDialogoTexto {
  titulo: string;
  descripcion: string;
  etiqueta: string;
  textoAccion: string;
  alCerrar: () => void;
  /** Hace la acción con el texto escrito; si falla, el error se muestra en el diálogo. */
  alEnviar: (texto: string) => Promise<void>;
}

/** Diálogo con un único texto obligatorio: el motivo de una eliminación o una reversión, o la observación de una devolución. */
export function DialogoTexto({
  titulo,
  descripcion,
  etiqueta,
  textoAccion,
  alCerrar,
  alEnviar,
}: PropiedadesDialogoTexto) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  async function enviar(): Promise<void> {
    setError(undefined);
    if (texto.trim() === '') {
      setError(t('errores.MOTIVO_REQUERIDO'));
      return;
    }
    setEnviando(true);
    try {
      await alEnviar(texto.trim());
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={titulo}
      descripcion={descripcion}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={enviando}
            onClick={() => {
              void enviar();
            }}
          >
            {textoAccion}
          </Boton>
        </>
      }
    >
      <CampoAreaTexto
        etiqueta={etiqueta}
        value={texto}
        maxLength={1000}
        onChange={(evento) => {
          setTexto(evento.target.value);
        }}
      />
    </Modal>
  );
}

/** Cambia el asunto de un borrador o de un informe devuelto. */
export function DialogoEditarInforme({
  informe,
  alCerrar,
}: {
  informe: RespuestaDetalleInforme;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioInforme();
  const [asunto, setAsunto] = useState(informe.asunto);
  const [error, setError] = useState<string | undefined>(undefined);

  async function guardar(): Promise<void> {
    setError(undefined);
    if (asunto.trim() === '') {
      setError(t('errores.ERROR_VALIDACION'));
      return;
    }
    try {
      await ejecutar({
        metodo: 'PATCH',
        ruta: `/${informe.id}`,
        cuerpo: { asunto: asunto.trim(), version: informe.version },
      });
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('informes.editar.titulo')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void guardar();
            }}
          >
            {t('informes.editar.guardar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('informes.editar.asunto')}
          value={asunto}
          maxLength={300}
          onChange={(evento) => {
            setAsunto(evento.target.value);
          }}
        />
      </div>
    </Modal>
  );
}

/** Acta, fecha, asistentes y respuesta escrita de la reunión de cierre (RF-33). */
export function DialogoReunion({
  informe,
  alCerrar,
}: {
  informe: RespuestaDetalleInforme;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioInforme();
  const actual = informe.reunionCierre;
  const [fecha, setFecha] = useState(actual?.realizadaEl ?? '');
  const [acta, setActa] = useState(actual?.numeroActa ?? '');
  const [asistentes, setAsistentes] = useState(actual?.asistentes ?? '');
  const [respuestaEscrita, setRespuestaEscrita] = useState(actual?.respuestaEscrita ?? false);
  const [error, setError] = useState<string | undefined>(undefined);

  async function guardar(): Promise<void> {
    setError(undefined);
    const analizado = esquemaReunionCierre.safeParse({
      realizadaEl: fecha,
      numeroActa: acta,
      asistentes,
      respuestaEscrita,
    });
    if (!analizado.success) {
      setError(textoDeValidacion(analizado.error.issues));
      return;
    }
    try {
      await ejecutar(
        { metodo: 'PUT', ruta: `/${informe.id}/reunion-cierre`, cuerpo: analizado.data },
        t('informes.reunion.guardada'),
      );
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('informes.reunion.titulo')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void guardar();
            }}
          >
            {actual ? t('informes.reunion.editar') : t('informes.reunion.registrar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('informes.reunion.fecha')}
          type="date"
          value={fecha}
          onChange={(evento) => {
            setFecha(evento.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('informes.reunion.acta')}
          value={acta}
          maxLength={100}
          onChange={(evento) => {
            setActa(evento.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('informes.reunion.asistentes')}
          value={asistentes}
          maxLength={2000}
          onChange={(evento) => {
            setAsistentes(evento.target.value);
          }}
        />
        <CasillaVerificacion
          etiqueta={t('informes.reunion.respuestaEscrita')}
          checked={respuestaEscrita}
          onChange={(evento) => {
            setRespuestaEscrita(evento.target.checked);
          }}
        />
      </div>
    </Modal>
  );
}

/** Registra un enlace de SharePoint como papel de trabajo. */
export function DialogoEnlace({
  informeId,
  alCerrar,
}: {
  informeId: string;
  alCerrar: () => void;
}) {
  const { ejecutar, ejecutando } = useCambioInforme();
  const [nombre, setNombre] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  async function agregar(): Promise<void> {
    setError(undefined);
    const analizado = esquemaAgregarEnlacePapel.safeParse({ nombre, url: url.trim() });
    if (!analizado.success) {
      setError(textoDeValidacion(analizado.error.issues));
      return;
    }
    try {
      await ejecutar(
        { metodo: 'POST', ruta: `/${informeId}/papeles-trabajo`, cuerpo: analizado.data },
        t('informes.enlace.agregado'),
      );
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('informes.enlace.titulo')}
      descripcion={t('informes.enlace.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void agregar();
            }}
          >
            {t('informes.enlace.agregar')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('informes.enlace.nombre')}
          value={nombre}
          maxLength={200}
          onChange={(evento) => {
            setNombre(evento.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('informes.enlace.url')}
          type="url"
          value={url}
          onChange={(evento) => {
            setUrl(evento.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
