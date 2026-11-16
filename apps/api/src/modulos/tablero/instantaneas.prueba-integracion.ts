import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaTablero } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { InstantaneasServicio } from './instantaneas.servicio.js';

// «Hoy» es 2027-03-10: la foto de ese día cierra febrero.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let gerencia: Conexion;
let instantaneas: InstantaneasServicio;

const prisma = () => entorno.baseDatos.prisma;

async function tablero(consulta = ''): Promise<RespuestaTablero> {
  const respuesta = await entorno.peticion('GET', `/api/v1/tablero${consulta}`, gerencia);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuesta.cuerpo.datos as RespuestaTablero;
}

const clave = (datos: RespuestaTablero, nombre: string) => {
  const encontrado = datos.indicadores.find((fila) => fila.clave === nombre);
  if (!encontrado) throw new Error(`Falta el indicador ${nombre}`);
  return encontrado;
};

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  gerencia = await entorno.ingresar('gerencia');
  instantaneas = entorno.aplicacion.get(InstantaneasServicio);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('fotografía mensual de los indicadores', () => {
  let vencidosAlTomarla: number | null;

  it('el primer día no hay con qué comparar: ni variación ni día de comparación', async () => {
    const antes = await tablero();
    vencidosAlTomarla = clave(antes, 'vencidos').valor;
    expect(clave(antes, 'vencidos')).toMatchObject({
      anterior: null,
      anteriorEl: null,
      variacion: null,
    });
  });

  it('toma una foto del mes que cierra por cada indicador y alcance, y una segunda vez no repite nada', async () => {
    await instantaneas.tomar();
    const segunda = await instantaneas.tomar();
    expect(segunda).toEqual({ periodo: '2027-02', guardadas: 0 });

    const filas = await prisma().instantaneaIndicador.findMany({ where: { periodo: '2027-02' } });
    // Seis indicadores en tres alcances: toda la cooperativa, INF e INT.
    expect(filas).toHaveLength(18);
    expect(new Set(filas.map((fila) => fila.alcance))).toEqual(new Set(['todos', 'INF', 'INT']));
    expect(filas.every((fila) => fila.corteEl.toISOString().startsWith('2027-03-10'))).toBe(true);
    const vencidos = filas.find((fila) => fila.clave === 'vencidos' && fila.alcance === 'todos');
    expect(vencidos?.valor).toBe(vencidosAlTomarla);
  });

  it('una foto no se corrige ni se borra, ni siquiera con SQL directo', async () => {
    const [foto] = await prisma().instantaneaIndicador.findMany({ take: 1 });
    if (!foto) throw new Error('Falta la foto');
    await expect(
      prisma().instantaneaIndicador.update({ where: { id: foto.id }, data: { valor: 999 } }),
    ).rejects.toThrow(/solo inserción/);
    await expect(prisma().instantaneaIndicador.delete({ where: { id: foto.id } })).rejects.toThrow(
      /solo inserción/,
    );
    await expect(prisma().$executeRawUnsafe('TRUNCATE "instantaneas_indicador"')).rejects.toThrow(
      /solo inserción/,
    );
  });

  it('la base rechaza un periodo, un alcance o unos conteos inválidos', async () => {
    const base = { clave: 'vencidos', corteEl: new Date('2027-03-10T00:00:00Z') };
    await expect(
      prisma().instantaneaIndicador.create({ data: { ...base, periodo: '2027-13' } }),
    ).rejects.toThrow();
    await expect(
      prisma().instantaneaIndicador.create({
        data: { ...base, periodo: '2027-01', alcance: 'XYZ' },
      }),
    ).rejects.toThrow();
    await expect(
      prisma().instantaneaIndicador.create({
        data: { ...base, periodo: '2027-01', numerador: 5, denominador: 2 },
      }),
    ).rejects.toThrow();
  });

  it('un mes después, el dashboard compara contra la foto y dice contra qué día', async () => {
    reloj.avanzarMinutos(31 * 24 * 60);
    // La sesión caduca con el tiempo: se vuelve a ingresar en la nueva fecha.
    gerencia = await entorno.ingresar('gerencia');
    const despues = await tablero();
    expect(despues.hoy).toBe('2027-04-10');
    const vencidos = clave(despues, 'vencidos');
    expect(vencidos.anterior).toBe(vencidosAlTomarla);
    expect(vencidos.anteriorEl).toBe('2027-03-10');
    expect(vencidos.variacion).toBe((vencidos.valor ?? 0) - (vencidosAlTomarla ?? 0));
    // Los hallazgos abiertos se siguen reconstruyendo con las fechas: se compara con hace 30 días.
    expect(clave(despues, 'abiertos').anteriorEl).toBe('2027-03-11');
  });

  it('con un filtro por origen compara contra la foto de ese origen', async () => {
    const filas = await prisma().instantaneaIndicador.findMany({
      where: { alcance: 'INF', clave: 'vencidos' },
    });
    const respuesta = await tablero('?origen=INF');
    expect(clave(respuesta, 'vencidos').anterior).toBe(filas[0]?.valor ?? null);
  });
});
