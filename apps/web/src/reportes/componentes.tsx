import { Boton } from '@sigaud/ui';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { t } from '../i18n/textos';

const formatoFecha = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' });
export const formatoMomento = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** `AAAA-MM-DD` como «10 mar 2027», sin que la zona horaria del navegador mueva el día. */
export const fechaLegible = (texto: string | null): string =>
  texto === null
    ? t('informes.detalle.sinDato')
    : formatoFecha.format(new Date(`${texto}T00:00:00Z`));

export const SIMBOLO = { '>=': '≥', '<=': '≤' } as const;

export function Cifra({
  etiqueta,
  valor,
  detalle,
  atencion = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  atencion?: boolean;
}) {
  return (
    <div className={`reporte__cifra${atencion ? ' reporte__cifra--atencion' : ''}`}>
      <dt>{etiqueta}</dt>
      <dd>
        <strong>{valor}</strong>
        {detalle ? <span>{detalle}</span> : null}
      </dd>
    </div>
  );
}

export function Lista({ textos, vacio }: { textos: readonly string[]; vacio: string }) {
  return textos.length === 0 ? (
    <p className="dashboard__vacio">{vacio}</p>
  ) : (
    <ul className="reporte__lista">
      {textos.map((texto) => (
        <li key={texto}>{texto}</li>
      ))}
    </ul>
  );
}

/** Imprimir con el navegador y descargar el mismo reporte en Excel y PDF desde el servidor. */
export function AccionesDelReporte({ ruta }: { ruta: string }) {
  const unir = ruta.includes('?') ? '&' : '?';
  return (
    <div className="reporte__acciones reporte__no-imprimir">
      <Boton
        variante="secundario"
        icono={<Printer size={16} />}
        onClick={() => {
          window.print();
        }}
      >
        {t('reportes.informe.imprimir')}
      </Boton>
      <a className="sg-boton sg-boton--secundario" href={`${ruta}${unir}formato=xlsx`} download>
        <FileSpreadsheet size={16} aria-hidden="true" /> {t('reportes.informe.excel')}
      </a>
      <a className="sg-boton sg-boton--secundario" href={`${ruta}${unir}formato=pdf`} download>
        <Download size={16} aria-hidden="true" /> {t('reportes.informe.pdf')}
      </a>
    </div>
  );
}
