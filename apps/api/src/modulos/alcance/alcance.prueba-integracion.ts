import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { ContrasenasServicio } from '../autenticacion/contrasenas.servicio.js';

const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;

/** Fila de la lista de hallazgos, con lo mínimo que estas pruebas leen. */
interface FilaHallazgo {
  id: string;
  codigo: string;
  estado: string;
  riesgo: string;
  origen: string;
  informe: { id: string; codigo: string };
  cargo: { area: string };
}

async function listarHallazgos(conexion: Conexion, consulta = ''): Promise<CuerpoRespuesta> {
  return (await entorno.peticion('GET', `/api/v1/hallazgos${consulta}`, conexion)).cuerpo;
}

const filas = (cuerpo: CuerpoRespuesta): FilaHallazgo[] => cuerpo.datos as FilaHallazgo[];
const codigos = (cuerpo: CuerpoRespuesta): string[] =>
  filas(cuerpo)
    .map((fila) => fila.codigo)
    .sort();

async function idDeHallazgo(codigo: string): Promise<string> {
  return (await entorno.baseDatos.prisma.hallazgo.findUniqueOrThrow({ where: { codigo } })).id;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('alcance del auditado (CA-S.2, 02 §1)', () => {
  it('Carolina Ríos solo ve los hallazgos de la Jefatura de TI de informes emitidos', async () => {
    const crios = await entorno.ingresar('crios');
    const cuerpo = await listarHallazgos(crios);
    // INF2026-3-01 también es de su cargo, pero su informe aún está en revisión.
    expect(codigos(cuerpo)).toEqual(['INF2026-2-01', 'INF2026-2-02', 'INF2026-2-03']);
    expect(cuerpo.total).toBe(3);
    expect(filas(cuerpo).every((fila) => fila.cargo.area === 'Jefatura de TI')).toBe(true);
  });

  it('puede abrir el detalle de un hallazgo propio, con plan, evidencias y eventos', async () => {
    const crios = await entorno.ingresar('crios');
    const id = await idDeHallazgo('INF2026-2-01');
    const { estado, cuerpo } = await entorno.peticion('GET', `/api/v1/hallazgos/${id}`, crios);
    expect(estado).toBe(200);
    expect(cuerpo.datos).toMatchObject({
      codigo: 'INF2026-2-01',
      estado: 'evidencia_por_aprobar_jefatura',
      planAccion: { postura: 'acepta', estado: 'aprobado' },
      entregable: { estado: 'pendiente_jefatura' },
    });
    const detalle = cuerpo.datos as { entregable: { evidencias: unknown[] }; eventos: unknown[] };
    expect(detalle.entregable.evidencias).toHaveLength(2);
    expect(detalle.eventos.length).toBeGreaterThanOrEqual(3);
  });

  it('el hallazgo de otro cargo responde 404, igual que uno que no existe', async () => {
    const crios = await entorno.ingresar('crios');
    const ajeno = await entorno.peticion(
      'GET',
      `/api/v1/hallazgos/${await idDeHallazgo('INT2026-1-01')}`,
      crios,
    );
    const inexistente = await entorno.peticion(
      'GET',
      '/api/v1/hallazgos/00000000-0000-4000-8000-000000000000',
      crios,
    );
    expect(ajeno.estado).toBe(404);
    expect(ajeno.cuerpo.error.codigo).toBe('NO_ENCONTRADO');
    // No se puede distinguir "existe pero no es suyo" de "no existe".
    expect(ajeno.cuerpo).toEqual(inexistente.cuerpo);
  });

  it('un hallazgo propio de un informe que no está emitido responde 404', async () => {
    const crios = await entorno.ingresar('crios');
    const { estado } = await entorno.peticion(
      'GET',
      `/api/v1/hallazgos/${await idDeHallazgo('INF2026-3-01')}`,
      crios,
    );
    expect(estado).toBe(404);
  });

  it('no puede consultar informes ni el PAAR', async () => {
    const crios = await entorno.ingresar('crios');
    expect((await entorno.peticion('GET', '/api/v1/informes', crios)).estado).toBe(403);
    expect((await entorno.peticion('GET', '/api/v1/planes', crios)).estado).toBe(403);
  });

  it('filtrar por el cargo de otra persona no amplía su alcance', async () => {
    const crios = await entorno.ingresar('crios');
    const cargoAjeno = entorno.baseDatos.prisma.cargo.findUniqueOrThrow({
      where: { area: 'Contador General' },
    });
    const cuerpo = await listarHallazgos(crios, `?cargoId=${(await cargoAjeno).id}`);
    expect(cuerpo.total).toBe(0);
    expect(filas(cuerpo)).toEqual([]);
  });
});

describe('titulares y suplentes (F-09, F-10, RF-62)', () => {
  it('el titular ve los hallazgos de su cargo; si deja de ser titular, los pierde de inmediato', async () => {
    const psalazar = await entorno.ingresar('psalazar');
    expect(codigos(await listarHallazgos(psalazar))).toEqual([
      'INT2026-3-01',
      'INT2026-3-02',
      'INT2026-3-03',
      'INT2026-3-04',
    ]);

    const { prisma } = entorno.baseDatos;
    const titular = await prisma.titularCargo.findFirstOrThrow({
      where: { cargo: { area: 'Gerencia Financiera' }, hasta: null },
    });
    await prisma.titularCargo.update({
      where: { id: titular.id },
      data: { hasta: new Date('2026-11-09') },
    });
    try {
      expect((await listarHallazgos(psalazar)).total).toBe(0);
    } finally {
      await prisma.titularCargo.update({ where: { id: titular.id }, data: { hasta: null } });
    }
  });

  it('el suplente vigente ve los hallazgos del cargo y deja de verlos cuando termina la suplencia', async () => {
    const { prisma } = entorno.baseDatos;
    const rolAuditado = await prisma.rol.findUniqueOrThrow({ where: { clave: 'auditado' } });
    const hashContrasena = await entorno.aplicacion.get(ContrasenasServicio).cifrar('demo');
    const suplente = await prisma.usuario.create({
      data: { nombreUsuario: 'ilema', nombreCompleto: 'Iván Lema', hashContrasena },
    });
    await prisma.rolUsuario.create({ data: { usuarioId: suplente.id, rolId: rolAuditado.id } });
    // La suplencia de demostración (hoy -3 días a hoy +11) pertenece a Iván Lema.
    await prisma.suplencia.updateMany({
      where: { nombre: 'Iván Lema' },
      data: { usuarioId: suplente.id },
    });

    const conexion = await entorno.ingresar('ilema');
    expect(codigos(await listarHallazgos(conexion))).toHaveLength(4);

    // Pasan 12 días: la suplencia terminó (hasta = hoy + 11).
    reloj.avanzarDias(12);
    const despues = await entorno.ingresar('ilema');
    expect((await listarHallazgos(despues)).total).toBe(0);
  });
});

describe('Gerencia y órgano aprobador: todo lo emitido', () => {
  it.each(['gerencia', 'consejo'])(
    '%s ve 21 hallazgos, ninguno de informes sin emitir',
    async (usuario) => {
      const conexion = await entorno.ingresar(usuario);
      const cuerpo = await listarHallazgos(conexion, '?tamanoPagina=100');
      expect(cuerpo.total).toBe(21);
      const sinEmitir = ['INF2026-3', 'INF2026-4'];
      expect(filas(cuerpo).some((fila) => sinEmitir.includes(fila.informe.codigo))).toBe(false);

      const oculto = await entorno.peticion(
        'GET',
        `/api/v1/hallazgos/${await idDeHallazgo('INF2026-3-01')}`,
        conexion,
      );
      expect(oculto.estado).toBe(404);
    },
  );

  it('ven solo los informes emitidos y los PAAR aprobados o enviados', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    const informes = await entorno.peticion('GET', '/api/v1/informes', gerencia);
    expect(informes.cuerpo.total).toBe(5);
    const borrador = await entorno.baseDatos.prisma.informeAuditoria.findFirstOrThrow({
      where: { estado: 'borrador' },
    });
    expect(
      (await entorno.peticion('GET', `/api/v1/informes/${borrador.id}`, gerencia)).estado,
    ).toBe(404);

    // El PAAR 2027 sigue en borrador: solo se ve desde que se aprueba (Q-11).
    const planes = await entorno.peticion('GET', '/api/v1/planes', gerencia);
    expect((planes.cuerpo.datos as { anio: number }[]).map((plan) => plan.anio)).toEqual([2026]);
    expect((await entorno.peticion('GET', '/api/v1/planes/2026', gerencia)).estado).toBe(200);
    expect((await entorno.peticion('GET', '/api/v1/planes/2027', gerencia)).estado).toBe(404);

    const consejo = await entorno.ingresar('consejo');
    expect((await entorno.peticion('GET', '/api/v1/planes/2027', consejo)).estado).toBe(404);
  });
});

describe('Auditor y Jefatura: todo el contenido de auditoría (Q-10)', () => {
  it.each(['amolina', 'pvega'])('%s ve los 23 hallazgos y los 9 informes', async (usuario) => {
    const conexion = await entorno.ingresar(usuario);
    expect((await listarHallazgos(conexion)).total).toBe(23);
    expect((await entorno.peticion('GET', '/api/v1/informes', conexion)).cuerpo.total).toBe(9);
  });

  it('puede abrir un informe en borrador con el control de su emisión', async () => {
    const conexion = await entorno.ingresar('pvega');
    const emitido = await entorno.baseDatos.prisma.informeAuditoria.findUniqueOrThrow({
      where: { codigo: 'INF2026-1' },
    });
    const { estado, cuerpo } = await entorno.peticion(
      'GET',
      `/api/v1/informes/${emitido.id}`,
      conexion,
    );
    expect(estado).toBe(200);
    expect(cuerpo.datos).toMatchObject({
      codigo: 'INF2026-1',
      estado: 'emitido',
      cantidadHallazgos: 3,
      reunionCierre: { numeroActa: 'RC-INF2026-1' },
    });
    const detalle = cuerpo.datos as {
      papelesTrabajo: { revisado: boolean }[];
      distribuciones: unknown[];
    };
    expect(detalle.papelesTrabajo.every((papel) => papel.revisado)).toBe(true);
    expect(detalle.distribuciones).toHaveLength(2);
  });

  it('el detalle del PAAR trae la capacidad y los conteos', async () => {
    const conexion = await entorno.ingresar('amolina');
    const { estado, cuerpo } = await entorno.peticion('GET', '/api/v1/planes/2027', conexion);
    expect(estado).toBe(200);
    expect(cuerpo.datos).toMatchObject({
      anio: 2027,
      estado: 'borrador',
      cantidadUnidades: 12,
      cantidadActividades: 15,
      capacidad: { personas: 4, diasLaborables: 234 },
    });
    expect((await entorno.peticion('GET', '/api/v1/planes/2030', conexion)).estado).toBe(404);
    expect(
      (await entorno.peticion('GET', '/api/v1/planes/1999', conexion)).cuerpo.error.codigo,
    ).toBe('ERROR_VALIDACION');
  });
});

describe('filtros, paginación y borrado lógico', () => {
  it('filtra por riesgo, origen, estado y informe, y combina los filtros', async () => {
    const pvega = await entorno.ingresar('pvega');
    const { prisma } = entorno.baseDatos;

    const altos = await listarHallazgos(pvega, '?riesgo=alto&tamanoPagina=100');
    expect(altos.total).toBe(await prisma.hallazgo.count({ where: { riesgo: 'alto' } }));
    expect(filas(altos).every((fila) => fila.riesgo === 'alto')).toBe(true);

    const inf = await listarHallazgos(pvega, '?origen=INF&tamanoPagina=100');
    expect(inf.total).toBe(await prisma.hallazgo.count({ where: { origen: 'INF' } }));

    const variosEstados = await listarHallazgos(
      pvega,
      '?estado=completado,desestimado&tamanoPagina=100',
    );
    expect(new Set(filas(variosEstados).map((fila) => fila.estado))).toEqual(
      new Set(['completado', 'desestimado']),
    );

    const informe = await prisma.informeAuditoria.findUniqueOrThrow({
      where: { codigo: 'INT2026-2' },
    });
    const combinado = await listarHallazgos(pvega, `?informeId=${informe.id}&riesgo=alto`);
    expect(codigos(combinado)).toEqual(['INT2026-2-01', 'INT2026-2-05']);
  });

  it('pagina y ordena por fecha compromiso, con los hallazgos sin fecha al final', async () => {
    const pvega = await entorno.ingresar('pvega');
    const primera = await listarHallazgos(pvega, '?tamanoPagina=5&pagina=1');
    const ultima = await listarHallazgos(pvega, '?tamanoPagina=5&pagina=5');
    expect(primera).toMatchObject({ pagina: 1, tamanoPagina: 5, total: 23 });
    expect(filas(primera)).toHaveLength(5);
    expect(filas(ultima)).toHaveLength(3);

    const todos = filas(await listarHallazgos(pvega, '?tamanoPagina=100')) as (FilaHallazgo & {
      fechaCompromiso: string | null;
    })[];
    const fechas = todos.map((fila) => fila.fechaCompromiso);
    const primeraSinFecha = fechas.indexOf(null);
    // Las fechas van de menor a mayor y, una vez que aparece un hallazgo sin fecha, ya no hay con fecha.
    const conFecha = fechas
      .slice(0, primeraSinFecha)
      .filter((fecha): fecha is string => fecha !== null);
    expect(conFecha).toEqual([...conFecha].sort());
    expect(fechas.slice(primeraSinFecha).every((fecha) => fecha === null)).toBe(true);
    // El primero es el de fecha compromiso más antigua: un hallazgo ya cerrado hace casi un año.
    expect(todos[0]?.codigo).toBe('INT2026-1-05');
  });

  it('rechaza filtros inválidos con ERROR_VALIDACION', async () => {
    const pvega = await entorno.ingresar('pvega');
    for (const consulta of [
      '?estado=inventado',
      '?tamanoPagina=101',
      '?pagina=0',
      '?riesgo=critico',
      '?cargoId=no-es-uuid',
    ]) {
      const cuerpo = await listarHallazgos(pvega, consulta);
      expect(cuerpo.error.codigo, consulta).toBe('ERROR_VALIDACION');
    }
  });

  it('un hallazgo eliminado lógicamente no lo ve nadie, ni la Jefatura', async () => {
    const { prisma } = entorno.baseDatos;
    const hallazgo = await prisma.hallazgo.findUniqueOrThrow({ where: { codigo: 'INT2026-3-02' } });
    await prisma.hallazgo.update({ where: { id: hallazgo.id }, data: { eliminadoEn: new Date() } });
    try {
      const pvega = await entorno.ingresar('pvega');
      expect((await listarHallazgos(pvega)).total).toBe(22);
      expect(
        (await entorno.peticion('GET', `/api/v1/hallazgos/${hallazgo.id}`, pvega)).estado,
      ).toBe(404);
      const psalazar = await entorno.ingresar('psalazar');
      expect(codigos(await listarHallazgos(psalazar))).not.toContain('INT2026-3-02');
    } finally {
      await prisma.hallazgo.update({ where: { id: hallazgo.id }, data: { eliminadoEn: null } });
    }
  });

  it('los informes y planes eliminados lógicamente tampoco se ven', async () => {
    const { prisma } = entorno.baseDatos;
    const informe = await prisma.informeAuditoria.findUniqueOrThrow({
      where: { codigo: 'INT2026-5' },
    });
    await prisma.informeAuditoria.update({
      where: { id: informe.id },
      data: { eliminadoEn: new Date() },
    });
    const plan = await prisma.planAuditoria.findFirstOrThrow({
      where: { anio: 2027, eliminadoEn: null },
    });
    await prisma.planAuditoria.update({
      where: { id: plan.id },
      data: { eliminadoEn: new Date() },
    });
    try {
      const pvega = await entorno.ingresar('pvega');
      expect((await entorno.peticion('GET', '/api/v1/informes', pvega)).cuerpo.total).toBe(8);
      expect((await entorno.peticion('GET', '/api/v1/planes/2027', pvega)).estado).toBe(404);
    } finally {
      await prisma.informeAuditoria.update({
        where: { id: informe.id },
        data: { eliminadoEn: null },
      });
      await prisma.planAuditoria.update({ where: { id: plan.id }, data: { eliminadoEn: null } });
    }
  });
});

describe('Administrador (CA-S.6, SoD-2) y sesión', () => {
  it('no accede a ningún dato de auditoría, ni al detalle de un hallazgo conocido', async () => {
    const admin = await entorno.ingresar('admin');
    const id = await idDeHallazgo('INF2026-1-01');
    for (const url of [
      '/api/v1/hallazgos',
      `/api/v1/hallazgos/${id}`,
      '/api/v1/informes',
      '/api/v1/planes/2026',
    ]) {
      const { estado, cuerpo } = await entorno.peticion('GET', url, admin);
      expect(estado, url).toBe(403);
      expect(cuerpo.error.codigo, url).toBe('PROHIBIDO');
    }
  });

  it('sin sesión no se ve nada', async () => {
    const { estado } = await entorno.peticion('GET', '/api/v1/hallazgos', nuevaConexion());
    expect(estado).toBe(401);
  });
});
