import {
  RIESGOS_HALLAZGO,
  esquemaActualizarHallazgo,
  esquemaCrearHallazgo,
  type RespuestaResumenHallazgo,
} from '@sigaud/shared';
import { Boton, CampoAreaTexto, CampoSeleccion, CampoTexto, Modal } from '@sigaud/ui';
import { useState } from 'react';
import { textoDeFallo, textoDeValidacion } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useCargos } from '../paar/api';
import { useCambioHallazgo, useHallazgo } from './api';

interface Valores {
  titulo: string;
  condicion: string;
  criterio: string;
  causaRaiz: string;
  recomendacion: string;
  riesgo: string;
  cargoId: string;
  entregable: string;
}

const VACIOS: Valores = {
  titulo: '',
  condicion: '',
  criterio: '',
  causaRaiz: '',
  recomendacion: '',
  riesgo: 'medio',
  cargoId: '',
  entregable: '',
};

interface Propiedades {
  informeId: string;
  /** Si se indica, se edita ese hallazgo; si no, se agrega uno nuevo al informe. */
  hallazgo?: RespuestaResumenHallazgo;
  /** El informe ya fue emitido: se avisará al responsable del área. */
  informeEmitido: boolean;
  alCerrar: () => void;
}

/** Cargar o editar un hallazgo (RF-40, RF-51). */
export function FormularioHallazgo({ informeId, hallazgo, informeEmitido, alCerrar }: Propiedades) {
  const detalle = useHallazgo(hallazgo?.id ?? '', hallazgo !== undefined);
  // Al editar hace falta el detalle completo antes de mostrar el formulario.
  if (hallazgo && !detalle.data) {
    return (
      <Modal
        abierto
        alCerrar={alCerrar}
        titulo={t('hallazgos.formulario.tituloEditar', { codigo: hallazgo.codigo })}
        error={detalle.isError ? t('hallazgos.errorCarga') : undefined}
      >
        <p role="status">{t('comun.cargando')}</p>
      </Modal>
    );
  }
  const inicial: Valores = detalle.data
    ? {
        titulo: detalle.data.titulo,
        condicion: detalle.data.condicion,
        criterio: detalle.data.criterio,
        causaRaiz: detalle.data.causaRaiz,
        recomendacion: detalle.data.recomendacion,
        riesgo: detalle.data.riesgo,
        cargoId: detalle.data.cargo.id,
        entregable: detalle.data.entregable?.descripcion ?? '',
      }
    : VACIOS;
  return (
    <Cuerpo
      informeId={informeId}
      {...(hallazgo ? { hallazgo } : {})}
      version={detalle.data?.version}
      inicial={inicial}
      informeEmitido={informeEmitido}
      alCerrar={alCerrar}
    />
  );
}

function Cuerpo({
  informeId,
  hallazgo,
  version,
  inicial,
  informeEmitido,
  alCerrar,
}: Propiedades & { inicial: Valores; version: number | undefined }) {
  const { ejecutar, ejecutando } = useCambioHallazgo();
  const cargos = useCargos();
  const [valores, setValores] = useState<Valores>(inicial);
  const [error, setError] = useState<string | undefined>(undefined);
  const poner = (campo: keyof Valores) => (valor: string) => {
    setValores({ ...valores, [campo]: valor });
  };

  async function guardar(): Promise<void> {
    setError(undefined);
    try {
      if (hallazgo && version !== undefined) {
        const analizado = esquemaActualizarHallazgo.safeParse({ ...valores, version });
        if (!analizado.success) {
          setError(textoDeValidacion(analizado.error.issues));
          return;
        }
        await ejecutar(
          { metodo: 'PATCH', ruta: `/${hallazgo.id}`, cuerpo: analizado.data },
          t('hallazgos.formulario.guardado'),
        );
      } else {
        const analizado = esquemaCrearHallazgo.safeParse({ ...valores, informeId });
        if (!analizado.success) {
          setError(textoDeValidacion(analizado.error.issues));
          return;
        }
        await ejecutar<{ codigo: string }>(
          { metodo: 'POST', ruta: '', cuerpo: analizado.data },
          (creado) => t('hallazgos.formulario.creado', { codigo: creado.codigo }),
        );
      }
      alCerrar();
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={
        hallazgo
          ? t('hallazgos.formulario.tituloEditar', { codigo: hallazgo.codigo })
          : t('hallazgos.formulario.tituloNuevo')
      }
      {...(hallazgo && informeEmitido
        ? { descripcion: t('hallazgos.formulario.avisoEmitido') }
        : {})}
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
            {hallazgo ? t('hallazgos.formulario.guardar') : t('hallazgos.formulario.crear')}
          </Boton>
        </>
      }
    >
      <div className="configuracion__campos">
        <CampoTexto
          etiqueta={t('hallazgos.formulario.titulo')}
          value={valores.titulo}
          maxLength={300}
          onChange={(e) => {
            poner('titulo')(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('hallazgos.formulario.condicion')}
          value={valores.condicion}
          rows={4}
          onChange={(e) => {
            poner('condicion')(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('hallazgos.formulario.criterio')}
          value={valores.criterio}
          onChange={(e) => {
            poner('criterio')(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('hallazgos.formulario.causaRaiz')}
          value={valores.causaRaiz}
          onChange={(e) => {
            poner('causaRaiz')(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('hallazgos.formulario.recomendacion')}
          value={valores.recomendacion}
          onChange={(e) => {
            poner('recomendacion')(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('hallazgos.formulario.riesgo')}
          value={valores.riesgo}
          opciones={RIESGOS_HALLAZGO.map((riesgo) => ({
            valor: riesgo,
            etiqueta: t(`hallazgos.riesgo.${riesgo}`),
          }))}
          onChange={(e) => {
            poner('riesgo')(e.target.value);
          }}
        />
        <CampoSeleccion
          etiqueta={t('hallazgos.formulario.area')}
          value={valores.cargoId}
          opciones={[
            { valor: '', etiqueta: t('hallazgos.formulario.elegirArea') },
            // Solo áreas que reciben hallazgos y tienen responsable (ADR-091). Se conserva el área ya asignada.
            ...(cargos.data ?? [])
              .filter((cargo) => cargo.recibeHallazgos || cargo.id === valores.cargoId)
              .map((cargo) => ({ valor: cargo.id, etiqueta: cargo.area })),
          ]}
          onChange={(e) => {
            poner('cargoId')(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('hallazgos.formulario.entregable')}
          ayuda={t('hallazgos.formulario.entregableAyuda')}
          value={valores.entregable}
          onChange={(e) => {
            poner('entregable')(e.target.value);
          }}
        />
      </div>
    </Modal>
  );
}
