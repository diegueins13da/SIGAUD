import {
  Boton,
  CabeceraPagina,
  EstadoVacio,
  Esqueleto,
  Pildora,
  Tarjeta,
  useAvisos,
  type TonoPildora,
} from '@sigaud/ui';
import {
  AlertCircle,
  Database,
  HardDrive,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { textoDeFallo } from '../api/mensajes';
import { t } from '../i18n/textos';
import { useEstadoSistema, useReintentarCorreos } from './api-administracion';

function Dato({
  icono,
  titulo,
  tono,
  estado,
  children,
}: {
  icono: LucideIcon;
  titulo: string;
  tono: TonoPildora;
  estado: string;
  children?: ReactNode;
}) {
  const Icono = icono;
  return (
    <Tarjeta>
      <div className="sistema__dato">
        <Icono size={24} aria-hidden="true" />
        <div>
          <h2 className="sistema__titulo">{titulo}</h2>
          <Pildora tono={tono}>{estado}</Pildora>
          <div className="sistema__detalle">{children}</div>
        </div>
      </div>
    </Tarjeta>
  );
}

/** Estado del sistema: versión, base de datos, correo, archivos y sesiones, con lo que un Administrador necesita para detectar un problema. */
export default function PaginaSistema() {
  const consulta = useEstadoSistema();
  const reintentar = useReintentarCorreos();
  const avisos = useAvisos();
  const estado = consulta.data;

  async function reencolar(): Promise<void> {
    try {
      const { reencolados } = await reintentar.mutateAsync();
      avisos.mostrar(t('sistema.correo.reintentados', { cantidad: reencolados }));
    } catch (fallo) {
      avisos.mostrar(textoDeFallo(fallo), 'error');
    }
  }

  return (
    <>
      <CabeceraPagina titulo={t('sistema.titulo')} subtitulo={t('sistema.subtitulo')} />
      {consulta.isPending ? <Esqueleto forma="tarjetas" etiqueta={t('comun.cargando')} /> : null}
      {consulta.isError ? (
        <EstadoVacio icono={<AlertCircle size={32} />} titulo={t('sistema.error')} />
      ) : null}
      {estado ? (
        <div className="sistema__rejilla">
          <Dato
            icono={Server}
            titulo={t('sistema.aplicacion')}
            tono="completado"
            estado={`v${estado.version}`}
          >
            <p>{t('sistema.zona', { zona: estado.zonaHoraria })}</p>
            <p>{estado.urlPublica}</p>
          </Dato>
          <Dato
            icono={Database}
            titulo={t('sistema.baseDatos')}
            tono="completado"
            estado={t('sistema.enLinea')}
          >
            <p>{t('sistema.migraciones', { cantidad: estado.baseDatos.migracionesAplicadas })}</p>
          </Dato>
          <Dato
            icono={Mail}
            titulo={t('sistema.correo.titulo')}
            tono={
              !estado.correo.configurado
                ? 'por_vencer'
                : estado.correo.fallidos > 0
                  ? 'vencido'
                  : 'completado'
            }
            estado={
              !estado.correo.configurado
                ? t('sistema.correo.sinConfigurar')
                : estado.correo.fallidos > 0
                  ? t('sistema.correo.conFallos')
                  : t('sistema.correo.bien')
            }
          >
            <p>
              {t('sistema.correo.cifras', {
                pendientes: estado.correo.pendientes,
                fallidos: estado.correo.fallidos,
                enviados: estado.correo.enviados24h,
              })}
            </p>
            {estado.correo.ultimoError ? (
              <p className="sistema__error">{estado.correo.ultimoError}</p>
            ) : null}
            {estado.correo.fallidos > 0 ? (
              <Boton
                variante="secundario"
                icono={<RefreshCw size={16} />}
                cargando={reintentar.isPending}
                onClick={() => {
                  void reencolar();
                }}
              >
                {t('sistema.correo.reintentar')}
              </Boton>
            ) : null}
          </Dato>
          <Dato
            icono={HardDrive}
            titulo={t('sistema.archivos.titulo')}
            tono={
              !estado.almacenamiento.configurado
                ? 'por_vencer'
                : estado.almacenamiento.escribible
                  ? 'completado'
                  : 'vencido'
            }
            estado={
              !estado.almacenamiento.configurado
                ? t('sistema.archivos.sinConfigurar')
                : estado.almacenamiento.escribible
                  ? t('sistema.archivos.bien')
                  : t('sistema.archivos.sinAcceso')
            }
          >
            {estado.almacenamiento.libreMb !== null && estado.almacenamiento.totalMb !== null ? (
              <p>
                {t('sistema.archivos.espacio', {
                  libre: Math.round(estado.almacenamiento.libreMb / 1024),
                  total: Math.round(estado.almacenamiento.totalMb / 1024),
                })}
              </p>
            ) : null}
          </Dato>
          <Dato
            icono={Users}
            titulo={t('sistema.sesiones')}
            tono="en_plazo"
            estado={String(estado.sesionesActivas)}
          >
            <p>{t('sistema.sesionesAyuda')}</p>
          </Dato>
          <Dato
            icono={ShieldCheck}
            titulo={t('sistema.seguridad')}
            tono="completado"
            estado={t(`autenticacion.politicas.${estado.politicaDobleFactor}`)}
          >
            <p>{t('sistema.seguridadAyuda')}</p>
          </Dato>
        </div>
      ) : null}
    </>
  );
}
