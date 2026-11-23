import { t } from '../i18n/textos';

/** Texto de un periodo `AAAA-Qn`: «3.er trimestre de 2026». */
export function etiquetaDePeriodo(periodo: string): string {
  const [anio = '', trimestre = ''] = periodo.split('-Q');
  return t('trimestral.periodo', { trimestre: t(`trimestral.ordinal.${trimestre}`), anio });
}

function periodoDe(fecha: Date): { anio: number; trimestre: number } {
  return { anio: fecha.getFullYear(), trimestre: Math.floor(fecha.getMonth() / 3) + 1 };
}

/**
 * Los trimestres ya cerrados (hasta seis atrás) que todavía no tienen informe, del más reciente al más antiguo. El
 * servicio vuelve a comprobar que el trimestre haya terminado: esta lista solo evita ofrecer lo que ya existe.
 */
export function periodosGenerables(hoy: Date, existentes: readonly string[]): string[] {
  let { anio, trimestre } = periodoDe(hoy);
  const resultado: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    if (trimestre === 1) {
      anio -= 1;
      trimestre = 4;
    } else {
      trimestre -= 1;
    }
    const periodo = `${String(anio)}-Q${String(trimestre)}`;
    if (!existentes.includes(periodo)) resultado.push(periodo);
  }
  return resultado;
}
