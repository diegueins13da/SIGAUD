import type { FilaBitacora, VerificacionBitacora } from '@sigaud/shared';
import {
  Boton,
  CabeceraPagina,
  CampoTexto,
  EstadoVacio,
  Esqueleto,
  Paginador,
  Tabla,
  Tarjeta,
  type ColumnaTabla,
} from '@sigaud/ui';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ChevronDown,
  Download,
  ScrollText,
  Search,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { useState } from 'react';
import { useFiltrosUrl } from '../api/filtros-url';
import { solicitar } from '../api/cliente';
import { t } from '../i18n/textos';

const RUTA = '/api/v1/bitacora';
const TAMANO_PAGINA = 25;
const formatoMomento = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

interface Filtro {
  accion: string;
  actor: string;
  desde: string;
  hasta: string;
  pagina: number;
}

interface PaginaDeBitacora {
  datos: FilaBitacora[];
  total: number;
}

function parametros(filtro: Pick<Filtro, 'accion' | 'actor' | 'desde' | 'hasta'>): URLSearchParams {
  const p = new URLSearchParams();
  if (filtro.accion) p.set('accion', filtro.accion);
  if (filtro.actor) p.set('actor', filtro.actor);
  if (filtro.desde) p.set('desde', filtro.desde);
  if (filtro.hasta) p.set('hasta', filtro.hasta);
  return p;
}

/** Valores de antes y después, legibles: un objeto por líneas «campo: valor». */
function Valores({ titulo, valor }: { titulo: string; valor: unknown }) {
  if (valor === null || valor === undefined) return null;
  return (
    <div className="bitacora__valores">
      <p className="bitacora__valores-titulo">{titulo}</p>
      <pre>{JSON.stringify(valor, null, 2)}</pre>
    </div>
  );
}

/**
 * Bitácora del sistema (RF-105, 08 §7): quién hizo qué y cuándo, con filtros, exportación y la verificación de que
 * nadie alteró la cadena de registros. Es de solo lectura.
 */
export default function PaginaBitacora() {
  const [filtro, cambiar] = useFiltrosUrl<Filtro>({
    accion: '',
    actor: '',
    desde: '',
    hasta: '',
    pagina: 1,
  });
  const [abierta, setAbierta] = useState<string | undefined>(undefined);
  const consulta = useQuery({
    queryKey: ['bitacora', filtro],
    queryFn: () => {
      const p = parametros(filtro);
      p.set('pagina', String(filtro.pagina));
      p.set('tamanoPagina', String(TAMANO_PAGINA));
      return solicitar<PaginaDeBitacora>('GET', `${RUTA}?${p.toString()}`, {
        cuerpoCompleto: true,
      });
    },
    placeholderData: keepPreviousData,
  });
  const verificacion = useMutation({
    mutationFn: () => solicitar<VerificacionBitacora>('GET', `${RUTA}/verificar`),
  });
  const total = consulta.data?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA));
  const filtrado =
    filtro.accion !== '' || filtro.actor !== '' || filtro.desde !== '' || filtro.hasta !== '';

  const columnas: ColumnaTabla<FilaBitacora>[] = [
    {
      clave: 'cuando',
      titulo: t('bitacora.tabla.cuando'),
      celda: (fila) => formatoMomento.format(new Date(fila.ocurridoEn)),
    },
    {
      clave: 'quien',
      titulo: t('bitacora.tabla.quien'),
      celda: (fila) => (
        <>
          {fila.nombreActor ?? t('bitacora.sistema')}
          {fila.rolActor ? <span className="sg-cronograma__detalle">{fila.rolActor}</span> : null}
        </>
      ),
    },
    {
      clave: 'accion',
      titulo: t('bitacora.tabla.accion'),
      celda: (fila) => <code>{fila.accion}</code>,
    },
    {
      clave: 'entidad',
      titulo: t('bitacora.tabla.entidad'),
      celda: (fila) => fila.entidad ?? '—',
    },
    {
      clave: 'detalle',
      titulo: '',
      alineacion: 'derecha',
      celda: (fila) =>
        fila.antes !== null || fila.despues !== null ? (
          <>
            <Boton
              variante="secundario"
              icono={<ChevronDown size={16} />}
              aria-expanded={abierta === fila.id}
              onClick={() => {
                setAbierta(abierta === fila.id ? undefined : fila.id);
              }}
            >
              {abierta === fila.id ? t('bitacora.ocultar') : t('bitacora.ver')}
            </Boton>
            {abierta === fila.id ? (
              <div className="bitacora__detalle">
                <Valores titulo={t('bitacora.antes')} valor={fila.antes} />
                <Valores titulo={t('bitacora.despues')} valor={fila.despues} />
              </div>
            ) : null}
          </>
        ) : null,
    },
  ];

  return (
    <>
      <CabeceraPagina
        titulo={t('bitacora.titulo')}
        subtitulo={t('bitacora.subtitulo')}
        acciones={
          <div className="reporte__acciones">
            <Boton
              variante="secundario"
              icono={<ShieldCheck size={16} />}
              cargando={verificacion.isPending}
              onClick={() => {
                verificacion.mutate();
              }}
            >
              {t('bitacora.verificar')}
            </Boton>
            <a
              className="sg-boton sg-boton--secundario"
              href={`${RUTA}?${parametros(filtro).toString()}${filtrado ? '&' : ''}formato=csv`}
              download
            >
              <Download size={16} aria-hidden="true" /> {t('bitacora.exportar')}
            </a>
          </div>
        }
      />

      {verificacion.data ? (
        <div
          className={`bitacora__verificacion bitacora__verificacion--${verificacion.data.valida ? 'bien' : 'mal'}`}
          role="status"
        >
          {verificacion.data.valida ? (
            <ShieldCheck size={20} aria-hidden="true" />
          ) : (
            <ShieldX size={20} aria-hidden="true" />
          )}
          {verificacion.data.valida
            ? t('bitacora.cadenaValida', { revisadas: verificacion.data.revisadas })
            : t('bitacora.cadenaRota', { id: verificacion.data.idRoto ?? '' })}
        </div>
      ) : null}

      <Tarjeta>
        <div className="informes__filtros">
          <CampoTexto
            etiqueta={t('bitacora.filtros.accion')}
            ayuda={t('bitacora.filtros.accionAyuda')}
            value={filtro.accion}
            onChange={(evento) => {
              cambiar({ accion: evento.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('bitacora.filtros.actor')}
            value={filtro.actor}
            onChange={(evento) => {
              cambiar({ actor: evento.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('bitacora.filtros.desde')}
            type="date"
            value={filtro.desde}
            onChange={(evento) => {
              cambiar({ desde: evento.target.value });
            }}
          />
          <CampoTexto
            etiqueta={t('bitacora.filtros.hasta')}
            type="date"
            value={filtro.hasta}
            onChange={(evento) => {
              cambiar({ hasta: evento.target.value });
            }}
          />
        </div>
      </Tarjeta>

      {consulta.isPending ? <Esqueleto forma="tabla" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('bitacora.error')} />
      ) : null}
      {consulta.data ? (
        <>
          <Tabla
            descripcion={t('bitacora.titulo')}
            columnas={columnas}
            filas={consulta.data.datos}
            clave={(fila) => fila.id}
            vacio={
              <EstadoVacio
                icono={filtrado ? <Search size={32} /> : <ScrollText size={32} />}
                titulo={filtrado ? t('bitacora.vacioFiltro') : t('bitacora.vacio')}
              />
            }
          />
          <Paginador
            pagina={filtro.pagina}
            paginas={paginas}
            total={total}
            etiqueta={t('bitacora.titulo')}
            alCambiar={(pagina) => {
              cambiar({ pagina });
            }}
          />
        </>
      ) : null}
    </>
  );
}
