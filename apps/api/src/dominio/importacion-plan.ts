import { analizarPeriodo, type TipoActividad } from '@sigaud/shared';

/**
 * Análisis de un Excel o CSV del PAAR (RF-14, CA-01.1). Funciones puras sobre una cuadrícula de celdas: no leen
 * archivos ni tocan la base de datos, así que se prueban con cuadrículas armadas a mano. Las tablas se reconocen por
 * sus encabezados («Código», «Unidad auditable», «Trabajo», «Periodo», «JA (h)»…) y no por la posición, de modo que
 * una hoja con una fila de más o un orden distinto de columnas se importa igual.
 */

export type Celda = string | number | boolean | null;

export interface HojaLeida {
  readonly nombre: string;
  readonly filas: readonly (readonly Celda[])[];
}

export interface IntegranteConocido {
  readonly codigo: string;
  readonly nombre: string;
}

export interface ContextoDeImportacion {
  readonly integrantes: readonly IntegranteConocido[];
  /** Tamaño de la escala de riesgo configurada (3, 4 o 5): el impacto y la probabilidad no pueden pasar de él. */
  readonly tamanoEscala: number;
  /** Códigos de las unidades que el plan ya tiene (modo «actividades»). */
  readonly unidadesExistentes: readonly string[];
}

export type ModoImportacion = 'completo' | 'actividades';

export interface UnidadImportada {
  readonly codigo: string;
  readonly nombre: string;
  readonly duenoProceso: string;
  readonly normativa: string;
  readonly impacto: number;
  readonly probabilidad: number;
  readonly ultimaAuditoria: string | null;
  readonly esNormativa: boolean;
  readonly justificacion: string;
}

export interface ActividadImportada {
  readonly codigoUnidad: string | null;
  readonly nombre: string;
  readonly objetivo: string;
  readonly tipo: TipoActividad;
  readonly meses: readonly number[];
  readonly textoPeriodo: string | null;
  readonly solicitadaPor: string | null;
  readonly fechaSolicitud: string | null;
  readonly horas: readonly { readonly codigoIntegrante: string; readonly horas: number }[];
  readonly totalHoras: number;
}

export interface CapacidadImportada {
  readonly personas?: number;
  readonly diasLaborables?: number;
  readonly horasPorDia?: number;
  readonly horasCapacitacion?: number;
  readonly porcentajeAdministracion?: number;
  readonly porcentajeReserva?: number;
}

export interface HorasAdicionalesImportadas {
  readonly codigoIntegrante: string;
  readonly horasSeguimiento: number;
  readonly horasInformes: number;
}

export type CodigoAdvertencia =
  | 'SIN_MESES'
  | 'UNIDAD_REPETIDA'
  | 'UNIDAD_FUERA_DE_ESCALA'
  | 'UNIDAD_INCOMPLETA'
  | 'UNIDAD_DESCONOCIDA'
  | 'COLUMNA_SIN_INTEGRANTE'
  | 'TOTAL_DISTINTO'
  | 'ACTIVIDAD_INCOMPLETA'
  | 'SOLICITANTE_FALTANTE'
  | 'CRONOGRAMA_SIN_TRABAJO'
  | 'PERSONA_DESCONOCIDA'
  | 'SIN_TABLA';

export interface AdvertenciaDeImportacion {
  readonly codigo: CodigoAdvertencia;
  readonly mensaje: string;
  readonly hoja: string | null;
  /** Fila de la hoja (empieza en 1) donde se encontró; `null` si no es de una fila. */
  readonly fila: number | null;
  /** `true` si lo que tenía el problema NO se importa (la fila se omite); si no, se importa con el aviso. */
  readonly omitida: boolean;
}

export interface ResultadoAnalisis {
  readonly unidades: readonly UnidadImportada[];
  readonly actividades: readonly ActividadImportada[];
  readonly capacidad: CapacidadImportada | null;
  readonly horasAdicionales: readonly HorasAdicionalesImportadas[];
  readonly contexto: readonly { readonly etiqueta: string; readonly valor: string }[];
  readonly objetivos: readonly string[];
  readonly brechas: readonly string[];
  readonly advertencias: readonly AdvertenciaDeImportacion[];
  /** Filas del cronograma que se leyeron. */
  readonly filasCronograma: number;
}

// ───── Utilidades de lectura ─────

/** Texto comparable: sin tildes ni mayúsculas, con los espacios normalizados y sin asteriscos de nota. */
export function normalizar(celda: Celda | undefined): string {
  if (celda === null || celda === undefined) return '';
  return String(celda)
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll('*', '')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

function texto(celda: Celda | undefined): string {
  if (celda === null || celda === undefined) return '';
  return String(celda).replaceAll(/\s+/g, ' ').trim();
}

function entero(celda: Celda | undefined): number | null {
  if (typeof celda === 'number') return Number.isFinite(celda) ? Math.round(celda) : null;
  const limpio = texto(celda).replace(',', '.');
  if (limpio === '' || Number.isNaN(Number(limpio))) return null;
  return Math.round(Number(limpio));
}

const filaVacia = (fila: readonly Celda[]): boolean => fila.every((celda) => texto(celda) === '');

const celdasConTexto = (fila: readonly Celda[]): number =>
  fila.filter((celda) => texto(celda) !== '').length;

const PATRON_CODIGO = /^[A-Za-z][A-Za-z0-9]{0,9}$/;
const GUIONES = new Set(['', '-', '—', '–', 'n/a', 'na']);

interface Encabezado {
  /** Índice de la fila (desde 0). */
  readonly fila: number;
  readonly columnas: ReadonlyMap<string, number>;
}

/** Busca la primera fila que tenga todos los encabezados pedidos (cada uno con sus alias posibles). */
function buscarEncabezado(
  hoja: HojaLeida,
  requeridos: readonly (readonly string[])[],
  desde = 0,
): Encabezado | null {
  for (let i = desde; i < hoja.filas.length; i += 1) {
    const fila = hoja.filas[i] ?? [];
    const columnas = new Map<string, number>();
    const normalizadas = fila.map(normalizar);
    const completa = requeridos.every((alias, indice) => {
      const columna = normalizadas.findIndex((valor) =>
        alias.some((a) => valor === a || valor.startsWith(`${a} (`)),
      );
      if (columna < 0) return false;
      columnas.set(String(indice), columna);
      return true;
    });
    if (completa) return { fila: i, columnas };
  }
  return null;
}

// ───── Matriz de riesgos ─────

function leerUnidades(
  hoja: HojaLeida,
  tamanoEscala: number,
  advertencias: AdvertenciaDeImportacion[],
): UnidadImportada[] {
  const encabezado = buscarEncabezado(hoja, [
    ['codigo'],
    ['unidad auditable', 'unidad'],
    ['impacto'],
    ['probabilidad'],
  ]);
  if (!encabezado) return [];
  const fila0 = hoja.filas[encabezado.fila] ?? [];
  const normalizadas = fila0.map(normalizar);
  const col = (...alias: string[]): number =>
    normalizadas.findIndex((valor) => alias.some((a) => valor === a || valor.startsWith(`${a} (`)));
  const cCodigo = col('codigo');
  const cNombre = col('unidad auditable', 'unidad');
  const cDueno = col('dueno del proceso', 'dueno');
  const cNormativa = col('normativa');
  const cImpacto = col('impacto');
  const cProbabilidad = col('probabilidad');
  const cUltima = col('ultima auditoria');
  const cEsNormativo = col('normativo');
  const cJustificacion = col('justificacion');

  const unidades: UnidadImportada[] = [];
  const vistos = new Set<string>();
  for (let i = encabezado.fila + 1; i < hoja.filas.length; i += 1) {
    const fila = hoja.filas[i] ?? [];
    const codigo = texto(fila[cCodigo]).toUpperCase();
    if (codigo === '') continue;
    const numeroFila = i + 1;
    const nombre = texto(fila[cNombre]);
    const impacto = entero(fila[cImpacto]);
    const probabilidad = entero(fila[cProbabilidad]);
    const omitir = (codigoAviso: CodigoAdvertencia, mensaje: string): void => {
      advertencias.push({
        codigo: codigoAviso,
        mensaje,
        hoja: hoja.nombre,
        fila: numeroFila,
        omitida: true,
      });
    };
    if (!PATRON_CODIGO.test(codigo) || nombre === '' || impacto === null || probabilidad === null) {
      // Las filas de la tabla de escalas no tienen código: las que sí lo tienen y vienen incompletas se avisan.
      if (PATRON_CODIGO.test(codigo))
        omitir(
          'UNIDAD_INCOMPLETA',
          `La unidad ${codigo} está incompleta (nombre, impacto o probabilidad): no se importa.`,
        );
      continue;
    }
    if (impacto < 1 || impacto > tamanoEscala || probabilidad < 1 || probabilidad > tamanoEscala) {
      omitir(
        'UNIDAD_FUERA_DE_ESCALA',
        `La unidad ${codigo} tiene impacto o probabilidad fuera de la escala de 1 a ${String(tamanoEscala)}: no se importa.`,
      );
      continue;
    }
    if (vistos.has(codigo)) {
      omitir(
        'UNIDAD_REPETIDA',
        `El código ${codigo} aparece más de una vez: se importa solo la primera.`,
      );
      continue;
    }
    vistos.add(codigo);
    const ultima = texto(fila[cUltima]);
    unidades.push({
      codigo,
      nombre,
      duenoProceso: texto(fila[cDueno]),
      normativa: texto(fila[cNormativa]),
      impacto,
      probabilidad,
      ultimaAuditoria: ultima === '' ? null : ultima,
      esNormativa: ['si', 'sí', 's', 'true', '1', 'x'].includes(normalizar(fila[cEsNormativo])),
      justificacion: texto(fila[cJustificacion]),
    });
  }
  return unidades;
}

// ───── Trabajos ─────

interface TablaDeTrabajos {
  readonly tipo: TipoActividad;
  readonly encabezado: Encabezado;
}

/** El tipo de una tabla lo dice el título que la precede («Actividades normativas»); sin título es de riesgo. */
function tipoDeTitulo(titulo: string): TipoActividad {
  const t = normalizar(titulo);
  if (t.includes('normativ')) return 'normativa';
  if (t.includes('continu')) return 'continua';
  if (t.includes('solicitud')) return 'solicitud_direccion';
  return 'basada_en_riesgo';
}

function encontrarTablasDeTrabajos(hoja: HojaLeida): TablaDeTrabajos[] {
  const tablas: TablaDeTrabajos[] = [];
  let tituloVigente = '';
  for (let i = 0; i < hoja.filas.length; i += 1) {
    const fila = hoja.filas[i] ?? [];
    const normalizadas = fila.map(normalizar);
    const esEncabezado =
      normalizadas.includes('codigo') &&
      normalizadas.some((v) => ['trabajo', 'actividad', 'solicitud'].includes(v)) &&
      normalizadas.includes('periodo');
    if (esEncabezado) {
      tablas.push({
        tipo: tipoDeTitulo(tituloVigente),
        encabezado: { fila: i, columnas: new Map() },
      });
      continue;
    }
    // Un título es una fila con una sola celda con texto.
    if (celdasConTexto(fila) === 1) {
      const titulo = fila.map(texto).find((v) => v !== '') ?? '';
      if (!normalizar(titulo).startsWith('total')) tituloVigente = titulo;
    }
  }
  return tablas;
}

const PATRON_HORAS = /^(.+?)\s*\(\s*h\s*\)$/i;

function leerTrabajos(
  hoja: HojaLeida,
  contexto: ContextoDeImportacion,
  unidadesConocidas: ReadonlySet<string>,
  advertencias: AdvertenciaDeImportacion[],
): ActividadImportada[] {
  const codigosIntegrantes = new Set(contexto.integrantes.map((i) => i.codigo.toUpperCase()));
  const actividades: ActividadImportada[] = [];
  const columnasSinIntegrante = new Set<string>();

  for (const tabla of encontrarTablasDeTrabajos(hoja)) {
    const filaEncabezado = hoja.filas[tabla.encabezado.fila] ?? [];
    const normalizadas = filaEncabezado.map(normalizar);
    const cCodigo = normalizadas.indexOf('codigo');
    const cNombre = normalizadas.findIndex((v) =>
      ['trabajo', 'actividad', 'solicitud'].includes(v),
    );
    const cObjetivo = normalizadas.indexOf('objetivo');
    const cPeriodo = normalizadas.indexOf('periodo');
    const cSolicitante = normalizadas.findIndex((v) => v.startsWith('solicitada por'));
    const cTotal = normalizadas.findIndex((v) => v.startsWith('total'));
    const columnasHoras: { columna: number; codigo: string }[] = [];
    filaEncabezado.forEach((celda, indice) => {
      if (indice === cTotal) return;
      const texto0 = texto(celda);
      const coincidencia = PATRON_HORAS.exec(texto0);
      const codigo = (
        coincidencia?.[1] ?? (codigosIntegrantes.has(texto0.toUpperCase()) ? texto0 : '')
      )
        .trim()
        .toUpperCase();
      if (codigo === '') return;
      if (!codigosIntegrantes.has(codigo)) {
        if (!columnasSinIntegrante.has(codigo)) {
          columnasSinIntegrante.add(codigo);
          advertencias.push({
            codigo: 'COLUMNA_SIN_INTEGRANTE',
            mensaje: `La columna «${texto0}» no corresponde a ningún integrante del equipo: se ignoran esas horas.`,
            hoja: hoja.nombre,
            fila: tabla.encabezado.fila + 1,
            omitida: false,
          });
        }
        return;
      }
      columnasHoras.push({ columna: indice, codigo });
    });

    for (let i = tabla.encabezado.fila + 1; i < hoja.filas.length; i += 1) {
      const fila = hoja.filas[i] ?? [];
      if (filaVacia(fila)) break;
      const nombre = texto(fila[cNombre]);
      const codigoCrudo = texto(fila[cCodigo]);
      // Una fila de totales o el título de la tabla siguiente cierran esta tabla.
      if (normalizar(nombre).startsWith('total') || (codigoCrudo === '' && nombre === '')) {
        if (normalizar(nombre).startsWith('total')) continue;
        break;
      }
      if (celdasConTexto(fila) === 1 && codigoCrudo === '') break;
      const numeroFila = i + 1;
      const codigoUnidad = GUIONES.has(normalizar(codigoCrudo)) ? null : codigoCrudo.toUpperCase();
      const omitir = (codigoAviso: CodigoAdvertencia, mensaje: string): void => {
        advertencias.push({
          codigo: codigoAviso,
          mensaje,
          hoja: hoja.nombre,
          fila: numeroFila,
          omitida: true,
        });
      };
      if (nombre === '') {
        omitir('ACTIVIDAD_INCOMPLETA', 'Hay un trabajo sin nombre: no se importa.');
        continue;
      }
      let unidad: string | null = codigoUnidad;
      if (unidad !== null && !unidadesConocidas.has(unidad)) {
        if (tabla.tipo === 'basada_en_riesgo') {
          omitir(
            'UNIDAD_DESCONOCIDA',
            `El trabajo «${nombre}» usa la unidad ${unidad}, que no está en la matriz de riesgos: no se importa.`,
          );
          continue;
        }
        advertencias.push({
          codigo: 'UNIDAD_DESCONOCIDA',
          mensaje: `El trabajo «${nombre}» usa la unidad ${unidad}, que no está en la matriz: se importa sin unidad.`,
          hoja: hoja.nombre,
          fila: numeroFila,
          omitida: false,
        });
        unidad = null;
      }
      if (unidad === null && tabla.tipo === 'basada_en_riesgo') {
        omitir(
          'ACTIVIDAD_INCOMPLETA',
          `El trabajo «${nombre}» de riesgo necesita el código de su unidad: no se importa.`,
        );
        continue;
      }
      let solicitadaPor: string | null = null;
      let fechaSolicitud: string | null = null;
      if (tabla.tipo === 'solicitud_direccion') {
        const bruto = texto(fila[cSolicitante >= 0 ? cSolicitante : 3]);
        const fecha = /\((\d{4}-\d{2}-\d{2})\)\s*$/.exec(bruto);
        fechaSolicitud = fecha?.[1] ?? null;
        solicitadaPor = bruto.replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/, '').trim() || null;
        if (solicitadaPor === null) {
          omitir(
            'SOLICITANTE_FALTANTE',
            `La solicitud «${nombre}» no dice quién la pidió: no se importa.`,
          );
          continue;
        }
      }
      const periodoTexto = texto(fila[cPeriodo]);
      const periodo =
        periodoTexto === '' ? { meses: [], reconocido: false } : analizarPeriodo(periodoTexto);
      const horas = columnasHoras
        .map(({ columna, codigo }) => ({
          codigoIntegrante: codigo,
          horas: Math.max(0, entero(fila[columna]) ?? 0),
        }))
        .filter((registro) => registro.horas > 0);
      const totalHoras = horas.reduce((suma, registro) => suma + registro.horas, 0);
      const totalDeclarado = cTotal >= 0 ? entero(fila[cTotal]) : null;
      if (totalDeclarado !== null && totalDeclarado !== totalHoras) {
        advertencias.push({
          codigo: 'TOTAL_DISTINTO',
          mensaje: `En «${nombre}» el total dice ${String(totalDeclarado)} h y las horas por persona suman ${String(totalHoras)} h: se usan las horas por persona.`,
          hoja: hoja.nombre,
          fila: numeroFila,
          omitida: false,
        });
      }
      actividades.push({
        codigoUnidad: unidad,
        nombre,
        objetivo: texto(fila[cObjetivo]),
        tipo: tabla.tipo,
        meses: periodo.meses,
        textoPeriodo: periodo.reconocido ? null : periodoTexto === '' ? null : periodoTexto,
        solicitadaPor,
        fechaSolicitud,
        horas,
        totalHoras,
      });
    }
  }
  return actividades;
}

// ───── Cronograma ─────

const ABREVIATURAS_MES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

interface FilaCronograma {
  readonly etiqueta: string;
  readonly nivel: string;
  readonly meses: readonly number[];
}

function leerCronograma(hoja: HojaLeida): FilaCronograma[] {
  for (let i = 0; i < hoja.filas.length; i += 1) {
    const normalizadas = (hoja.filas[i] ?? []).map(normalizar);
    const cMeses = ABREVIATURAS_MES.map((mes) => normalizadas.findIndex((v) => v === mes));
    if (normalizadas.includes('trabajo') && cMeses.every((c) => c >= 0)) {
      const cTrabajo = normalizadas.indexOf('trabajo');
      const cNivel = normalizadas.indexOf('nivel');
      const filas: FilaCronograma[] = [];
      for (let j = i + 1; j < hoja.filas.length; j += 1) {
        const fila = hoja.filas[j] ?? [];
        const etiqueta = texto(fila[cTrabajo]);
        if (etiqueta === '') break;
        const meses = cMeses.flatMap((columna, indice) => {
          const marca = normalizar(fila[columna]);
          return marca !== '' && marca !== '0' ? [indice + 1] : [];
        });
        filas.push({ etiqueta, nivel: cNivel >= 0 ? texto(fila[cNivel]) : '', meses });
      }
      return filas;
    }
  }
  return [];
}

type ActividadEditable = { -readonly [K in keyof ActividadImportada]: ActividadImportada[K] };

/**
 * Aplica los meses del cronograma a la actividad que le corresponde: por el código de su unidad («U4 Tecnología…») o,
 * si la fila no empieza con un código, por el nombre. Con una unidad que tiene trabajo de riesgo y normativo, el
 * nivel «Normativo» elige el normativo.
 */
function aplicarCronograma(
  actividades: readonly ActividadImportada[],
  cronograma: readonly FilaCronograma[],
  hoja: string,
  advertencias: AdvertenciaDeImportacion[],
): ActividadImportada[] {
  const resultado: ActividadEditable[] = actividades.map((actividad) => ({ ...actividad }));
  const usadas = new Set<ActividadEditable>();
  for (const fila of cronograma) {
    const codigo = /^([A-Za-z][A-Za-z0-9]{0,9})\s/.exec(fila.etiqueta)?.[1]?.toUpperCase() ?? null;
    const etiqueta = normalizar(fila.etiqueta);
    const libres = resultado.filter((actividad) => !usadas.has(actividad));
    const porCodigo =
      codigo === null ? [] : libres.filter((actividad) => actividad.codigoUnidad === codigo);
    const normativo = normalizar(fila.nivel).includes('normativ');
    const candidata =
      porCodigo.find((actividad) => (actividad.tipo === 'normativa') === normativo) ??
      porCodigo[0] ??
      libres.find((actividad) => {
        const nombre = normalizar(actividad.nombre);
        return nombre !== '' && (etiqueta.includes(nombre) || nombre.includes(etiqueta));
      });
    if (!candidata) {
      advertencias.push({
        codigo: 'CRONOGRAMA_SIN_TRABAJO',
        mensaje: `El cronograma tiene «${fila.etiqueta}», que no está en la hoja de trabajos: no se importa.`,
        hoja,
        fila: null,
        omitida: true,
      });
      continue;
    }
    usadas.add(candidata);
    if (fila.meses.length > 0) {
      candidata.meses = fila.meses;
      candidata.textoPeriodo = null;
    }
  }
  return resultado;
}

// ───── Portada, recursos y carga por persona ─────

function leerPortada(hoja: HojaLeida): {
  contexto: { etiqueta: string; valor: string }[];
  objetivos: string[];
} {
  const contexto: { etiqueta: string; valor: string }[] = [];
  const objetivos: string[] = [];
  const encabezado = buscarEncabezado(hoja, [['aspecto'], ['situacion']]);
  const IGNORADOS = new Set(['estado', 'acta de aprobacion']);
  if (encabezado) {
    for (let i = encabezado.fila + 1; i < hoja.filas.length; i += 1) {
      const fila = hoja.filas[i] ?? [];
      const etiqueta = texto(fila[0]);
      const valor = texto(fila[1]);
      if (etiqueta === '' && valor === '') break;
      if (valor === '' || IGNORADOS.has(normalizar(etiqueta))) continue;
      contexto.push({ etiqueta, valor });
    }
  }
  const inicio = hoja.filas.findIndex((fila) => normalizar(fila[0]) === 'objetivos');
  if (inicio >= 0) {
    for (let i = inicio + 1; i < hoja.filas.length; i += 1) {
      const fila = hoja.filas[i] ?? [];
      const valor = texto(fila[1]);
      if (valor === '' || !/^\d+\.?$/.test(texto(fila[0]))) break;
      objetivos.push(valor);
    }
  }
  return { contexto, objetivos };
}

function aPorcentaje(valor: Celda | undefined): number | null {
  const numero =
    typeof valor === 'number' ? valor : Number(texto(valor).replace('%', '').replace(',', '.'));
  if (!Number.isFinite(numero) || texto(valor) === '') return null;
  // Excel guarda 10 % como 0,1; quien escribe «10» quiere decir lo mismo.
  const puntos = numero > 0 && numero <= 1 ? numero * 100 : numero;
  return Math.min(100, Math.max(0, Math.round(puntos)));
}

function leerRecursos(hoja: HojaLeida): {
  capacidad: CapacidadImportada | null;
  brechas: string[];
} {
  const capacidad: { -readonly [K in keyof CapacidadImportada]: CapacidadImportada[K] } = {};
  let encontrados = 0;
  const brechas: string[] = [];
  let enBrechas = false;
  for (const fila of hoja.filas) {
    const etiqueta = normalizar(fila[0]);
    if (etiqueta.startsWith('brechas')) {
      enBrechas = true;
      continue;
    }
    if (enBrechas) {
      const bruto = texto(fila[0]);
      if (bruto !== '') brechas.push(bruto.replace(/^[•\-*]\s*/, ''));
      continue;
    }
    const valor = fila[1];
    if (etiqueta.startsWith('(')) continue;
    const poner = (campo: keyof CapacidadImportada, numero: number | null): void => {
      if (numero === null) return;
      capacidad[campo] = numero;
      encontrados += 1;
    };
    if (etiqueta.startsWith('auditores') || etiqueta.startsWith('personas'))
      poner('personas', entero(valor));
    else if (etiqueta.startsWith('dias laborables')) poner('diasLaborables', entero(valor));
    else if (etiqueta.startsWith('horas por dia')) poner('horasPorDia', entero(valor));
    else if (etiqueta.startsWith('capacitacion')) poner('horasCapacitacion', entero(valor));
    else if (etiqueta.startsWith('% administracion'))
      poner('porcentajeAdministracion', aPorcentaje(valor));
    else if (etiqueta.startsWith('% reserva')) poner('porcentajeReserva', aPorcentaje(valor));
  }
  return { capacidad: encontrados > 0 ? capacidad : null, brechas };
}

function leerCarga(
  hoja: HojaLeida,
  contexto: ContextoDeImportacion,
  advertencias: AdvertenciaDeImportacion[],
): HorasAdicionalesImportadas[] {
  const encabezado = buscarEncabezado(hoja, [['persona'], ['seguimiento'], ['informes']]);
  if (!encabezado) return [];
  const normalizadas = (hoja.filas[encabezado.fila] ?? []).map(normalizar);
  const cSeguimiento = normalizadas.findIndex((v) => v.startsWith('seguimiento'));
  const cInformes = normalizadas.findIndex((v) => v.startsWith('informes'));
  const conocidos = new Set(contexto.integrantes.map((i) => i.codigo.toUpperCase()));
  const resultado: HorasAdicionalesImportadas[] = [];
  for (let i = encabezado.fila + 1; i < hoja.filas.length; i += 1) {
    const fila = hoja.filas[i] ?? [];
    const persona = texto(fila[0]);
    if (persona === '' || normalizar(persona) === 'total') break;
    const codigo = /\(([^()]+)\)\s*$/.exec(persona)?.[1]?.trim().toUpperCase();
    if (!codigo || !conocidos.has(codigo)) {
      advertencias.push({
        codigo: 'PERSONA_DESCONOCIDA',
        mensaje: `«${persona}» no corresponde a ningún integrante del equipo: se ignoran sus horas de seguimiento e informes.`,
        hoja: hoja.nombre,
        fila: i + 1,
        omitida: true,
      });
      continue;
    }
    resultado.push({
      codigoIntegrante: codigo,
      horasSeguimiento: Math.max(0, entero(fila[cSeguimiento]) ?? 0),
      horasInformes: Math.max(0, entero(fila[cInformes]) ?? 0),
    });
  }
  return resultado;
}

// ───── Punto de entrada ─────

/**
 * Analiza un libro (o un CSV, que es una sola hoja). En modo `actividades` solo se leen los trabajos y el
 * cronograma; en modo `completo` también la matriz, la portada, los recursos y la carga por persona.
 */
export function analizarLibro(
  hojas: readonly HojaLeida[],
  contexto: ContextoDeImportacion,
  modo: ModoImportacion,
): ResultadoAnalisis {
  const advertencias: AdvertenciaDeImportacion[] = [];
  const hojaDe = (clave: string): HojaLeida | undefined =>
    hojas.find((hoja) => normalizar(hoja.nombre).includes(clave));

  const unidades =
    modo === 'completo'
      ? hojas.flatMap((hoja) => leerUnidades(hoja, contexto.tamanoEscala, advertencias))
      : [];
  const unidadesConocidas = new Set([
    ...contexto.unidadesExistentes.map((codigo) => codigo.toUpperCase()),
    ...unidades.map((unidad) => unidad.codigo),
  ]);

  const hojasDeTrabajos = hojas.filter((hoja) => encontrarTablasDeTrabajos(hoja).length > 0);
  let actividades = hojasDeTrabajos.flatMap((hoja) =>
    leerTrabajos(hoja, contexto, unidadesConocidas, advertencias),
  );
  if (hojasDeTrabajos.length === 0) {
    advertencias.push({
      codigo: 'SIN_TABLA',
      mensaje:
        'No se encontró ninguna tabla de trabajos: debe tener las columnas «Código», «Trabajo» (o «Actividad») y «Periodo».',
      hoja: null,
      fila: null,
      omitida: false,
    });
  }

  const hojaCronograma = hojas.find((hoja) => leerCronograma(hoja).length > 0);
  const cronograma = hojaCronograma ? leerCronograma(hojaCronograma) : [];
  if (hojaCronograma) {
    actividades = aplicarCronograma(actividades, cronograma, hojaCronograma.nombre, advertencias);
  }
  for (const actividad of actividades) {
    if (actividad.meses.length === 0) {
      advertencias.push({
        codigo: 'SIN_MESES',
        mensaje: `«${actividad.nombre}» no tiene meses en el cronograma${actividad.textoPeriodo ? ` (el periodo dice «${actividad.textoPeriodo}»)` : ''}: márquelos a mano después de importar.`,
        hoja: null,
        fila: null,
        omitida: false,
      });
    }
  }

  const portada = modo === 'completo' ? hojaDe('portada') : undefined;
  const recursos = modo === 'completo' ? hojaDe('recursos') : undefined;
  const carga = modo === 'completo' ? hojaDe('carga') : undefined;
  const datosPortada = portada ? leerPortada(portada) : { contexto: [], objetivos: [] };
  const datosRecursos = recursos ? leerRecursos(recursos) : { capacidad: null, brechas: [] };

  return {
    unidades,
    actividades,
    capacidad: datosRecursos.capacidad,
    horasAdicionales: carga ? leerCarga(carga, contexto, advertencias) : [],
    contexto: datosPortada.contexto,
    objetivos: datosPortada.objetivos,
    brechas: datosRecursos.brechas,
    advertencias,
    filasCronograma: cronograma.length,
  };
}

/** Horas totales de las actividades importadas. */
export const horasTotales = (actividades: readonly ActividadImportada[]): number =>
  actividades.reduce((suma, actividad) => suma + actividad.totalHoras, 0);
