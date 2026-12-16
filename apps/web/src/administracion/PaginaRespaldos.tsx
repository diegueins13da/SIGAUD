import type {
  RespuestaConfiguracionRespaldos,
  ResultadoVerificacionRespaldo,
  ResumenRespaldo,
} from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoTexto,
  CasillaVerificacion,
  EstadoVacio,
  Esqueleto,
  Pildora,
  Tabla,
  Tarjeta,
  useAvisos,
  type ColumnaTabla,
} from '@sigaud/ui';
import { AlertCircle, DatabaseBackup, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { useAccionSensible } from '../api/reautenticacion';
import { t } from '../i18n/textos';
import {
  useConfiguracionRespaldos,
  useCrearRespaldo,
  useGuardarConfiguracionRespaldos,
  useRespaldos,
  useVerificarRespaldo,
} from './api-administracion';

const formatoMomento = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function tamanoLegible(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Respaldos de la base de datos (RNF-04): cuándo se hacen, cuántos se conservan, si van cifrados, el historial con su
 * huella y la verificación. Restaurar no se hace desde aquí: es una acción deliberada de quien administra el servidor.
 */
export default function PaginaRespaldos() {
  const configuracion = useConfiguracionRespaldos();
  const lista = useRespaldos();
  return (
    <>
      <CabeceraPagina titulo={t('respaldos.titulo')} subtitulo={t('respaldos.subtitulo')} />
      {configuracion.isPending ? (
        <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} />
      ) : null}
      {configuracion.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('respaldos.error')} />
      ) : null}
      {configuracion.data ? <Formulario inicial={configuracion.data} /> : null}
      {lista.data ? <Historial respaldos={lista.data} /> : null}
    </>
  );
}

function Formulario({ inicial }: { inicial: RespuestaConfiguracionRespaldos }) {
  const avisos = useAvisos();
  const guardar = useGuardarConfiguracionRespaldos();
  const crear = useCrearRespaldo();
  const { ejecutar, dialogo } = useAccionSensible();
  const [activo, setActivo] = useState(inicial.activo);
  const [hora, setHora] = useState(inicial.hora);
  const [diarios, setDiarios] = useState(String(inicial.conservarDiarios));
  const [mensuales, setMensuales] = useState(String(inicial.conservarMensuales));
  const [carpeta, setCarpeta] = useState(inicial.carpeta ?? '');
  const [cifrar, setCifrar] = useState(inicial.cifrar);
  const [frase, setFrase] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});

  async function guardarCambios(): Promise<void> {
    setError(undefined);
    try {
      const hecho = await ejecutar(() =>
        guardar
          .mutateAsync({
            activo,
            hora,
            conservarDiarios: Number(diarios),
            conservarMensuales: Number(mensuales),
            carpeta: carpeta.trim() === '' ? null : carpeta.trim(),
            cifrar,
            ...(frase !== '' ? { frase } : {}),
          })
          .then(() => true),
      );
      if (hecho) {
        setFrase('');
        avisos.mostrar(t('respaldos.guardado'));
      }
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  async function respaldarAhora(): Promise<void> {
    setError(undefined);
    try {
      await crear.mutateAsync();
      avisos.mostrar(t('respaldos.creado'));
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Tarjeta titulo={t('respaldos.configuracion')}>
      {!inicial.herramientasDisponibles ? (
        <p className="configuracion__ayuda" role="alert">
          {t('respaldos.sinHerramientas')}
        </p>
      ) : null}
      {!inicial.cifrar ? <p className="configuracion__ayuda">{t('respaldos.sinCifrar')}</p> : null}
      <div className="configuracion__campos">
        <CasillaVerificacion
          etiqueta={t('respaldos.campos.activo')}
          checked={activo}
          onChange={(e) => {
            setActivo(e.target.checked);
          }}
        />
        <CampoTexto
          etiqueta={t('respaldos.campos.hora')}
          ayuda={t('respaldos.campos.horaAyuda')}
          type="time"
          value={hora}
          error={erroresDeCampo.hora}
          onChange={(e) => {
            setHora(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('respaldos.campos.diarios')}
          type="number"
          value={diarios}
          error={erroresDeCampo.conservarDiarios}
          onChange={(e) => {
            setDiarios(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('respaldos.campos.mensuales')}
          type="number"
          value={mensuales}
          error={erroresDeCampo.conservarMensuales}
          onChange={(e) => {
            setMensuales(e.target.value);
          }}
        />
        <CampoTexto
          etiqueta={t('respaldos.campos.carpeta')}
          ayuda={t('respaldos.campos.carpetaAyuda', { ruta: inicial.carpetaEfectiva })}
          value={carpeta}
          error={erroresDeCampo.carpeta}
          onChange={(e) => {
            setCarpeta(e.target.value);
          }}
        />
        <CasillaVerificacion
          etiqueta={t('respaldos.campos.cifrar')}
          ayuda={t('respaldos.campos.cifrarAyuda')}
          checked={cifrar}
          onChange={(e) => {
            setCifrar(e.target.checked);
          }}
        />
        {cifrar ? (
          <CampoTexto
            etiqueta={t('respaldos.campos.frase')}
            ayuda={
              inicial.tieneFrase
                ? t('respaldos.campos.fraseGuardada')
                : t('respaldos.campos.fraseAyuda')
            }
            type="password"
            autoComplete="new-password"
            value={frase}
            error={erroresDeCampo.frase}
            onChange={(e) => {
              setFrase(e.target.value);
            }}
          />
        ) : null}
      </div>
      {error ? (
        <p className="configuracion__ayuda" role="alert">
          {error}
        </p>
      ) : null}
      <div className="configuracion__acciones configuracion__acciones--pie">
        <Boton
          variante="secundario"
          icono={<DatabaseBackup size={16} />}
          cargando={crear.isPending}
          disabled={!inicial.herramientasDisponibles}
          onClick={() => {
            void respaldarAhora();
          }}
        >
          {t('respaldos.ahora')}
        </Boton>
        <Boton
          icono={<Save size={16} />}
          cargando={guardar.isPending}
          onClick={() => {
            void guardarCambios();
          }}
        >
          {t('respaldos.guardar')}
        </Boton>
      </div>
      {dialogo}
    </Tarjeta>
  );
}

function Historial({ respaldos }: { respaldos: ResumenRespaldo[] }) {
  const verificar = useVerificarRespaldo();
  const [resultado, setResultado] = useState<
    { id: string; datos: ResultadoVerificacionRespaldo } | undefined
  >(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  async function comprobar(id: string): Promise<void> {
    setError(undefined);
    try {
      setResultado({ id, datos: await verificar.mutateAsync(id) });
    } catch (fallo) {
      setError(textoDeFallo(fallo));
    }
  }

  const columnas: ColumnaTabla<ResumenRespaldo>[] = [
    {
      clave: 'fecha',
      titulo: t('respaldos.tabla.fecha'),
      celda: (r) => formatoMomento.format(new Date(r.iniciadoEn)),
    },
    {
      clave: 'estado',
      titulo: t('respaldos.tabla.estado'),
      celda: (r) => (
        <Pildora
          tono={
            r.estado === 'correcto'
              ? 'completado'
              : r.estado === 'fallido'
                ? 'vencido'
                : 'por_vencer'
          }
        >
          {t(`respaldos.estados.${r.estado}`)}
        </Pildora>
      ),
    },
    {
      clave: 'origen',
      titulo: t('respaldos.tabla.origen'),
      celda: (r) =>
        r.origen === 'manual'
          ? (r.solicitadoPor ?? t('respaldos.origenes.manual'))
          : t('respaldos.origenes.automatico'),
    },
    {
      clave: 'tamano',
      titulo: t('respaldos.tabla.tamano'),
      celda: (r) => tamanoLegible(r.tamanoBytes),
    },
    {
      clave: 'huella',
      titulo: t('respaldos.tabla.huella'),
      celda: (r) =>
        r.sha256 ? <code title={r.sha256}>{r.sha256.slice(0, 12)}…</code> : (r.error ?? '—'),
    },
    {
      clave: 'acciones',
      fijada: true,
      titulo: t('respaldos.tabla.acciones'),
      celda: (r) =>
        r.estado === 'correcto' && !r.eliminado ? (
          <Boton
            variante="secundario"
            tamano="tabla"
            icono={<ShieldCheck size={16} />}
            onClick={() => {
              void comprobar(r.id);
            }}
          >
            {t('respaldos.verificar')}
          </Boton>
        ) : r.eliminado ? (
          t('respaldos.eliminado')
        ) : null,
    },
  ];

  return (
    <Tarjeta titulo={t('respaldos.historial')}>
      {error ? (
        <p className="configuracion__ayuda" role="alert">
          {error}
        </p>
      ) : null}
      {resultado ? (
        <p className="configuracion__ayuda" role="status">
          {resultado.datos.detalle}
        </p>
      ) : null}
      <Tabla
        descripcion={t('respaldos.historial')}
        columnas={columnas}
        filas={respaldos}
        clave={(r) => r.id}
        vacio={<EstadoVacio icono={<DatabaseBackup size={32} />} titulo={t('respaldos.vacio')} />}
      />
    </Tarjeta>
  );
}
