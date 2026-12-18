import type { RespuestaReglaAlerta } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoAreaTexto,
  CampoTexto,
  CasillaVerificacion,
  EstadoVacio,
  Esqueleto,
  Pestanas,
  Pildora,
  Tarjeta,
  useAvisos,
} from '@sigaud/ui';
import {
  AlertCircle,
  AlarmClock,
  BellRing,
  CalendarClock,
  CalendarRange,
  FileCheck2,
  Repeat,
  Save,
  ShieldAlert,
  TimerOff,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { textoDeFallo, camposDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import {
  useGuardarReglaAlerta,
  useReglasAlerta,
  useRolesAdministracion,
} from './api-administracion';

const ICONOS: Readonly<Record<string, LucideIcon>> = {
  informe_emitido: FileCheck2,
  sin_plan_despues_de: TimerOff,
  por_vencer: AlarmClock,
  vencido: BellRing,
  escalamiento_vencido: ShieldAlert,
  cambio_titular: Repeat,
  solicitud_aprobacion: CalendarClock,
  resumen_semanal: CalendarRange,
};

/**
 * Reglas de alerta (RF-70): cuándo se avisa por correo, a quién se copia y qué dice el mensaje. En el asunto y el
 * cuerpo, `{codigo}` y `{dias}` se reemplazan por los datos de cada caso.
 */
type GrupoReglas = 'plazos' | 'informes' | 'resumen';

/** Cada pestaña agrupa las reglas por lo que avisan; la clave de la regla decide a qué grupo pertenece. */
const GRUPOS: Readonly<Record<GrupoReglas, readonly string[]>> = {
  plazos: ['sin_plan_despues_de', 'por_vencer', 'vencido', 'escalamiento_vencido'],
  informes: ['informe_emitido', 'cambio_titular', 'solicitud_aprobacion'],
  resumen: ['resumen_semanal'],
};

export default function PaginaReglasAlerta() {
  const reglas = useReglasAlerta();
  const [grupo, setGrupo] = useState<GrupoReglas>('plazos');
  const tarjetasDe = (claves: readonly string[]): ReactNode =>
    (reglas.data ?? [])
      .filter((regla) => claves.includes(regla.clave))
      .map((regla) => (
        <TarjetaRegla key={`${regla.clave}-${String(regla.version)}`} regla={regla} />
      ));
  return (
    <>
      <CabeceraPagina titulo={t('reglasAlerta.titulo')} subtitulo={t('reglasAlerta.subtitulo')} />
      {reglas.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {reglas.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('reglasAlerta.error')} />
      ) : null}
      {reglas.data ? (
        <Pestanas
          descripcion={t('reglasAlerta.pestanas.descripcion')}
          valor={grupo}
          alCambiar={(valor) => {
            setGrupo(valor as GrupoReglas);
          }}
          elementos={[
            {
              valor: 'plazos',
              etiqueta: t('reglasAlerta.pestanas.plazos'),
              contenido: tarjetasDe(GRUPOS.plazos),
            },
            {
              valor: 'informes',
              etiqueta: t('reglasAlerta.pestanas.informes'),
              contenido: tarjetasDe(GRUPOS.informes),
            },
            {
              valor: 'resumen',
              etiqueta: t('reglasAlerta.pestanas.resumen'),
              contenido: tarjetasDe(GRUPOS.resumen),
            },
          ]}
        />
      ) : null}
    </>
  );
}

function TarjetaRegla({ regla }: { regla: RespuestaReglaAlerta }) {
  const avisos = useAvisos();
  const guardar = useGuardarReglaAlerta();
  const roles = useRolesAdministracion();
  const [habilitada, setHabilitada] = useState(regla.habilitada);
  const [dias, setDias] = useState(regla.dias === null ? '' : String(regla.dias));
  const [copia, setCopia] = useState<string[]>(regla.rolesCopia);
  const [asunto, setAsunto] = useState(regla.asuntoPlantilla);
  const [cuerpo, setCuerpo] = useState(regla.cuerpoPlantilla);
  const [error, setError] = useState<string | undefined>(undefined);
  const [erroresDeCampo, setErroresDeCampo] = useState<Record<string, string>>({});
  const Icono = ICONOS[regla.clave] ?? BellRing;

  async function guardarCambios(): Promise<void> {
    setError(undefined);
    try {
      await guardar.mutateAsync({
        clave: regla.clave,
        habilitada,
        dias: regla.dias === null ? null : Number(dias),
        rolesCopia: copia,
        asuntoPlantilla: asunto,
        cuerpoPlantilla: cuerpo,
        version: regla.version,
      });
      avisos.mostrar(t('reglasAlerta.guardado'));
    } catch (fallo) {
      const campos = camposDeFallo(fallo);
      setErroresDeCampo(campos);
      setError(
        Object.keys(campos).length > 0 ? t('errores.ERROR_VALIDACION') : textoDeFallo(fallo),
      );
    }
  }

  return (
    <Tarjeta
      titulo={t(`reglasAlerta.claves.${regla.clave}.nombre`)}
      acciones={
        <Pildora tono={habilitada ? 'completado' : 'neutro'}>
          {habilitada ? t('reglasAlerta.activa') : t('reglasAlerta.inactiva')}
        </Pildora>
      }
    >
      <p className="reglas__cuando">
        <Icono size={18} aria-hidden="true" /> {t(`reglasAlerta.claves.${regla.clave}.cuando`)}
      </p>
      <div className="configuracion__campos">
        <CasillaVerificacion
          etiqueta={t('reglasAlerta.habilitada')}
          checked={habilitada}
          onChange={(e) => {
            setHabilitada(e.target.checked);
          }}
        />
        {regla.dias !== null ? (
          <CampoTexto
            etiqueta={t('reglasAlerta.dias')}
            type="number"
            min={1}
            max={365}
            value={dias}
            error={erroresDeCampo.dias}
            onChange={(e) => {
              setDias(e.target.value);
            }}
          />
        ) : null}
        <fieldset className="reglas__copia">
          <legend>{t('reglasAlerta.copia')}</legend>
          {(roles.data ?? []).map((rol) => (
            <CasillaVerificacion
              key={rol.clave}
              etiqueta={rol.nombre}
              checked={copia.includes(rol.clave)}
              onChange={(e) => {
                setCopia(
                  e.target.checked ? [...copia, rol.clave] : copia.filter((c) => c !== rol.clave),
                );
              }}
            />
          ))}
        </fieldset>
        <CampoTexto
          etiqueta={t('reglasAlerta.asunto')}
          value={asunto}
          error={erroresDeCampo.asuntoPlantilla}
          onChange={(e) => {
            setAsunto(e.target.value);
          }}
        />
        <CampoAreaTexto
          etiqueta={t('reglasAlerta.cuerpo')}
          ayuda={t('reglasAlerta.marcadores')}
          value={cuerpo}
          error={erroresDeCampo.cuerpoPlantilla}
          onChange={(e) => {
            setCuerpo(e.target.value);
          }}
        />
      </div>
      {error ? (
        <p className="configuracion__ayuda" role="alert">
          {error}
        </p>
      ) : null}
      <div className="configuracion__acciones configuracion__acciones--pie">
        <Boton
          icono={<Save size={16} />}
          cargando={guardar.isPending}
          onClick={() => {
            void guardarCambios();
          }}
        >
          {t('reglasAlerta.guardar')}
        </Boton>
      </div>
    </Tarjeta>
  );
}
