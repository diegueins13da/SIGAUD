import type { RespuestaPlan } from '@sigaud/shared';
import { Boton, CampoTexto, DialogoConfirmacion, Modal, useAvisos } from '@sigaud/ui';
import { CheckCircle2, FileSpreadsheet, FileText, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useSesionActiva } from '../autenticacion/sesion';
import { t } from '../i18n/textos';
import { useCambioPlan, usePrioridad } from './api';

type Dialogo = 'aprobar' | 'anular' | 'envio' | 'eliminar' | undefined;

/** Botones del plan según su estado y los permisos del rol: la API vuelve a validarlo todo (02 §3). */
export function AccionesPlan({ plan }: { plan: RespuestaPlan }) {
  const permisos = useSesionActiva().permisos;
  const [dialogo, setDialogo] = useState<Dialogo>(undefined);
  const cerrar = () => {
    setDialogo(undefined);
  };
  const tiene = (permiso: string) => permisos.includes(permiso);
  const borrador = plan.estado === 'borrador';
  const aprobado = plan.estado === 'aprobado';

  return (
    <>
      <a
        className="sg-boton sg-boton--secundario"
        href={`/api/v1/planes/${String(plan.anio)}/exportar?formato=xlsx`}
        download
      >
        <FileSpreadsheet size={16} aria-hidden="true" /> {t('paar.acciones.exportarExcel')}
      </a>
      <a
        className="sg-boton sg-boton--secundario"
        href={`/api/v1/planes/${String(plan.anio)}/exportar?formato=pdf`}
        download
      >
        <FileText size={16} aria-hidden="true" /> {t('paar.acciones.exportarPdf')}
      </a>
      {borrador && tiene('plan.aprobar') ? (
        <Boton
          icono={<CheckCircle2 size={16} />}
          onClick={() => {
            setDialogo('aprobar');
          }}
        >
          {t('paar.acciones.aprobar')}
        </Boton>
      ) : null}
      {aprobado && tiene('plan.registrar_envio') ? (
        <Boton
          icono={<Send size={16} />}
          onClick={() => {
            setDialogo('envio');
          }}
        >
          {t('paar.acciones.enviar')}
        </Boton>
      ) : null}
      {aprobado && tiene('plan.anular_aprobacion') ? (
        <Boton
          variante="secundario"
          icono={<RotateCcw size={16} />}
          onClick={() => {
            setDialogo('anular');
          }}
        >
          {t('paar.acciones.anular')}
        </Boton>
      ) : null}
      {borrador && tiene('plan.eliminar_borrador') ? (
        <Boton
          variante="peligro"
          icono={<Trash2 size={16} />}
          onClick={() => {
            setDialogo('eliminar');
          }}
        >
          {t('paar.acciones.eliminar')}
        </Boton>
      ) : null}

      {dialogo === 'aprobar' ? <DialogoAprobar plan={plan} alCerrar={cerrar} /> : null}
      {dialogo === 'anular' ? <DialogoAnular plan={plan} alCerrar={cerrar} /> : null}
      {dialogo === 'envio' ? <DialogoEnvio plan={plan} alCerrar={cerrar} /> : null}
      {dialogo === 'eliminar' ? <DialogoEliminar plan={plan} alCerrar={cerrar} /> : null}
    </>
  );
}

interface PropiedadesDialogo {
  plan: RespuestaPlan;
  alCerrar: () => void;
}

/** Antes de pedir el acta se muestra lo que impediría aprobar, con la misma regla que aplica la API (RF-25). */
function DialogoAprobar({ plan, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const prioridad = usePrioridad(plan.anio);
  const [acta, setActa] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  const pendientes: string[] = [];
  if (plan.cantidadActividades === 0) pendientes.push(t('paar.aprobar.sinActividades'));
  for (const unidad of prioridad.data?.sinJustificar ?? []) {
    pendientes.push(
      t('paar.aprobar.sinTrabajo', {
        codigo: unidad.codigo,
        nombre: unidad.nombre,
        nivel: unidad.nivel ?? '—',
        puntaje: unidad.puntaje,
      }),
    );
  }

  async function aprobar(): Promise<void> {
    setError(undefined);
    try {
      await ejecutar({ metodo: 'POST', ruta: `/${String(plan.anio)}/aprobar`, cuerpo: { acta } });
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.aprobar.titulo', { anio: plan.anio })}
      descripcion={t('paar.aprobar.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            disabled={pendientes.length > 0}
            onClick={() => {
              void aprobar();
            }}
          >
            {t('paar.aprobar.confirmar')}
          </Boton>
        </>
      }
    >
      {pendientes.length > 0 ? (
        <div className="configuracion__problemas" role="alert">
          <strong>{t('paar.aprobar.pendientes')}</strong>
          <ul>
            {pendientes.map((texto) => (
              <li key={texto}>{texto}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <CampoTexto
        etiqueta={t('paar.aprobar.acta')}
        ayuda={t('paar.aprobar.actaAyuda')}
        value={acta}
        error={erroresDeCampo.acta}
        onChange={(evento) => {
          setActa(evento.target.value);
        }}
      />
    </Modal>
  );
}

function DialogoAnular({ plan, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function anular(): Promise<void> {
    setError(undefined);
    try {
      await ejecutar({
        metodo: 'POST',
        ruta: `/${String(plan.anio)}/anular-aprobacion`,
        cuerpo: { motivo },
      });
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.anular.titulo')}
      descripcion={t('paar.anular.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            variante="peligro-solido"
            cargando={ejecutando}
            onClick={() => {
              void anular();
            }}
          >
            {t('paar.anular.confirmar')}
          </Boton>
        </>
      }
    >
      <CampoTexto
        etiqueta={t('paar.anular.motivo')}
        value={motivo}
        error={erroresDeCampo.motivo}
        onChange={(evento) => {
          setMotivo(evento.target.value);
        }}
      />
    </Modal>
  );
}

function DialogoEnvio({ plan, alCerrar }: PropiedadesDialogo) {
  const { ejecutar, ejecutando } = useCambioPlan();
  const avisos = useAvisos();
  const hoy = new Date().toLocaleDateString('en-CA');
  const [fecha, setFecha] = useState(hoy);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function registrar(): Promise<void> {
    setError(undefined);
    try {
      const respuesta = await ejecutar<{ fueraDePlazo: boolean }>(
        { metodo: 'POST', ruta: `/${String(plan.anio)}/envio`, cuerpo: { enviadoEl: fecha } },
        t('paar.envio.registrado'),
      );
      if (respuesta.fueraDePlazo) avisos.mostrar(t('paar.envio.fueraDePlazo'), 'error');
      alCerrar();
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(Object.keys(campos).length > 0 ? undefined : textoDeFallo(fallo));
    }
  }

  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.envio.titulo')}
      descripcion={t('paar.envio.descripcion')}
      error={error}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('comun.cancelar')}
          </Boton>
          <Boton
            cargando={ejecutando}
            onClick={() => {
              void registrar();
            }}
          >
            {t('paar.envio.confirmar')}
          </Boton>
        </>
      }
    >
      <CampoTexto
        etiqueta={t('paar.envio.fecha')}
        type="date"
        max={hoy}
        value={fecha}
        error={erroresDeCampo.enviadoEl}
        {...(plan.fechaLimiteEnvio
          ? { ayuda: t('paar.envio.fechaLimite', { fecha: plan.fechaLimiteEnvio }) }
          : {})}
        onChange={(evento) => {
          setFecha(evento.target.value);
        }}
      />
    </Modal>
  );
}

/** Confirmación para eliminar un borrador; la usan la ficha del plan y la lista de planes. */
export function DialogoEliminar({
  plan,
  alCerrar,
}: {
  plan: { anio: number };
  alCerrar: () => void;
}) {
  const { ejecutarConAviso, ejecutando } = useCambioPlan();
  const navegar = useNavigate();

  return (
    <DialogoConfirmacion
      abierto
      alCerrar={alCerrar}
      titulo={t('paar.eliminar.titulo', { anio: plan.anio })}
      descripcion={t('paar.eliminar.descripcion')}
      textoConfirmar={t('paar.eliminar.confirmar')}
      textoCancelar={t('comun.cancelar')}
      peligro
      cargando={ejecutando}
      alConfirmar={() => {
        void ejecutarConAviso({ metodo: 'DELETE', ruta: `/${String(plan.anio)}` }).then(
          (resultado) => {
            alCerrar();
            if (resultado.exito) void navegar('/paar');
          },
        );
      }}
    />
  );
}
