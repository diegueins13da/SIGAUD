import type { RespuestaRevisionPendiente } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CasillaVerificacion,
  DialogoConfirmacion,
  EstadoVacio,
  Esqueleto,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import {
  AlertCircle,
  ClipboardCheck,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { etiquetaDePeriodo } from './periodos';
import { useCertificarRevision, useRevisionPendiente, useRevisionesCertificadas } from './api';

type Persona = RespuestaRevisionPendiente['usuarios'][number];
type Decision = 'mantener' | 'revocar';

const formatoMomento = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium' });

/**
 * Revisión trimestral de accesos (RF-101, F-12, SoD-6): la Jefatura de Auditoría decide, persona por persona, si el
 * acceso se mantiene o se revoca. Al certificar, los revocados se desactivan y queda el registro.
 */
export default function PaginaRevisionAccesos() {
  const consulta = useRevisionPendiente();
  return (
    <>
      <CabeceraPagina
        titulo={t('revisionAccesos.titulo')}
        subtitulo={t('revisionAccesos.subtitulo')}
      />
      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('revisionAccesos.error')} />
      ) : null}
      {consulta.data ? <Revision datos={consulta.data} /> : null}
      <Historial />
    </>
  );
}

function Revision({ datos }: { datos: RespuestaRevisionPendiente }) {
  const avisos = useAvisos();
  const certificar = useCertificarRevision();
  const [decisiones, setDecisiones] = useState<ReadonlyMap<string, Decision>>(new Map());
  const [soloInactivos, setSoloInactivos] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  // Sin decisión por defecto: cada cuenta se decide a mano (ADR-063 exige una decisión por cuenta).
  const decisionDe = (id: string): Decision | undefined => decisiones.get(id);
  const pendientes = datos.usuarios.filter((u) => decisionDe(u.id) === undefined).length;
  const revocados = datos.usuarios.filter((u) => decisionDe(u.id) === 'revocar');
  const filas = soloInactivos ? datos.usuarios.filter((u) => u.inactivo) : datos.usuarios;

  function elegir(id: string, decision: Decision): void {
    setDecisiones((anterior) => new Map(anterior).set(id, decision));
  }

  async function confirmar(): Promise<void> {
    if (pendientes > 0) return;
    try {
      await certificar.mutateAsync({
        detalles: datos.usuarios.map((u) => ({
          usuarioId: u.id,
          decision: decisionDe(u.id) ?? 'mantener',
        })),
      });
      avisos.mostrar(
        t('revisionAccesos.certificado', { periodo: etiquetaDePeriodo(datos.periodo) }),
      );
    } catch (fallo) {
      avisos.mostrar(textoDeFallo(fallo), 'error');
    } finally {
      setConfirmando(false);
    }
  }

  const columnas: ColumnaTabla<Persona>[] = [
    {
      clave: 'persona',
      titulo: t('revisionAccesos.tabla.persona'),
      celda: (u) => (
        <>
          <strong>{u.nombreCompleto}</strong>
          <span className="sg-cronograma__detalle">{u.nombreUsuario}</span>
        </>
      ),
    },
    { clave: 'rol', titulo: t('revisionAccesos.tabla.rol'), celda: (u) => u.nombreRol },
    {
      clave: 'seguridad',
      titulo: t('revisionAccesos.tabla.seguridad'),
      celda: (u) =>
        u.dobleFactor ? (
          <span className="usuarios__doble usuarios__doble--si">
            <ShieldCheck size={16} aria-hidden="true" /> {t('usuarios.doble.activo')}
          </span>
        ) : (
          <span className="usuarios__doble">
            <ShieldOff size={16} aria-hidden="true" /> {t('usuarios.doble.no')}
          </span>
        ),
    },
    {
      clave: 'ingreso',
      titulo: t('revisionAccesos.tabla.ultimoIngreso'),
      celda: (u) => (
        <>
          {u.ultimoIngresoEn
            ? formatoMomento.format(new Date(u.ultimoIngresoEn))
            : t('usuarios.nuncaIngreso')}
          {u.inactivo ? <Pildora tono="por_vencer">{t('revisionAccesos.inactivo')}</Pildora> : null}
        </>
      ),
    },
    {
      clave: 'decision',
      titulo: t('revisionAccesos.tabla.decision'),
      celda: (u) => (
        <div
          className="revision__decision"
          role="radiogroup"
          aria-label={t('revisionAccesos.decisionDe', { nombre: u.nombreCompleto })}
        >
          <button
            type="button"
            role="radio"
            aria-checked={decisionDe(u.id) === 'mantener'}
            className="revision__opcion revision__opcion--mantener"
            disabled={datos.certificada}
            onClick={() => {
              elegir(u.id, 'mantener');
            }}
          >
            <UserCheck size={16} aria-hidden="true" /> {t('revisionAccesos.mantener')}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={decisionDe(u.id) === 'revocar'}
            className="revision__opcion revision__opcion--revocar"
            disabled={datos.certificada}
            onClick={() => {
              elegir(u.id, 'revocar');
            }}
          >
            <UserX size={16} aria-hidden="true" /> {t('revisionAccesos.revocar')}
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      {datos.certificada ? (
        <div className="prueba__resultado prueba__resultado--bien" role="status">
          <ShieldCheck size={20} aria-hidden="true" />
          <span>
            {t('revisionAccesos.yaCertificada', { periodo: etiquetaDePeriodo(datos.periodo) })}
          </span>
        </div>
      ) : null}
      <Tarjeta
        titulo={t('revisionAccesos.cuentas', {
          periodo: etiquetaDePeriodo(datos.periodo),
          cantidad: datos.usuarios.length,
        })}
        acciones={
          datos.certificada ? undefined : (
            <Boton
              icono={<ClipboardCheck size={16} />}
              disabled={pendientes > 0}
              onClick={() => {
                setConfirmando(true);
              }}
            >
              {t('revisionAccesos.certificar')}
            </Boton>
          )
        }
      >
        <p className="configuracion__ayuda">{t('revisionAccesos.ayuda')}</p>
        {pendientes > 0 && !datos.certificada ? (
          <p className="configuracion__ayuda" role="status">
            {t('revisionAccesos.faltanDecidir', { cantidad: pendientes })}
          </p>
        ) : null}
        <CasillaVerificacion
          etiqueta={t('revisionAccesos.soloInactivos')}
          checked={soloInactivos}
          onChange={(evento) => {
            setSoloInactivos(evento.target.checked);
          }}
        />
        <Tabla
          descripcion={t('revisionAccesos.titulo')}
          columnas={columnas}
          filas={filas}
          clave={(u) => u.id}
        />
      </Tarjeta>
      <DialogoConfirmacion
        abierto={confirmando}
        alCerrar={() => {
          setConfirmando(false);
        }}
        titulo={t('revisionAccesos.confirmarTitulo')}
        descripcion={
          revocados.length === 0
            ? t('revisionAccesos.confirmarSinRevocados', { cantidad: datos.usuarios.length })
            : t('revisionAccesos.confirmarConRevocados', {
                mantenidos: datos.usuarios.length - revocados.length,
                revocados: revocados.length,
                nombres: revocados.map((u) => u.nombreCompleto).join(', '),
              })
        }
        peligro={revocados.length > 0}
        textoConfirmar={t('revisionAccesos.certificar')}
        textoCancelar={t('comun.cancelar')}
        cargando={certificar.isPending}
        alConfirmar={() => {
          void confirmar();
        }}
      />
    </>
  );
}

function Historial() {
  const consulta = useRevisionesCertificadas();
  if (!consulta.data || consulta.data.length === 0) return null;
  return (
    <Tarjeta titulo={t('revisionAccesos.historial')}>
      <Tabla
        descripcion={t('revisionAccesos.historial')}
        columnas={[
          {
            clave: 'periodo',
            titulo: t('revisionAccesos.tabla.periodo'),
            celda: (r) => (r.periodo ? etiquetaDePeriodo(r.periodo) : '—'),
          },
          {
            clave: 'quien',
            titulo: t('revisionAccesos.tabla.certificadoPor'),
            celda: (r) => r.certificadoPor,
          },
          {
            clave: 'cuando',
            titulo: t('revisionAccesos.tabla.fecha'),
            celda: (r) => formatoMomento.format(new Date(r.certificadoEn)),
          },
          {
            clave: 'mantenidos',
            titulo: t('revisionAccesos.tabla.mantenidos'),
            alineacion: 'derecha',
            celda: (r) => r.mantenidos,
          },
          {
            clave: 'revocados',
            titulo: t('revisionAccesos.tabla.revocados'),
            alineacion: 'derecha',
            celda: (r) => (
              <>
                {r.revocados}
                {r.revocadas.length > 0 ? (
                  <span className="sg-cronograma__detalle">
                    {r.revocadas.map((p) => p.nombreCompleto).join(', ')}
                  </span>
                ) : null}
              </>
            ),
          },
        ]}
        filas={consulta.data}
        clave={(r) => r.id}
      />
    </Tarjeta>
  );
}
