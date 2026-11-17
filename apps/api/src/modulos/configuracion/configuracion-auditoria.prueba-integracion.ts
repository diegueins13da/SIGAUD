import 'reflect-metadata';
import {
  esquemaRespuestaConfiguracionAuditoria,
  type RespuestaConfiguracionAuditoria,
} from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/configuracion';
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;

/** PNG mínimo: la firma de 8 bytes y relleno; la API valida la firma, no decodifica la imagen. */
const png = (bytes = 64): Buffer =>
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(bytes),
  ]);
const svg = (cuerpo = ''): Buffer =>
  Buffer.from(
    `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${cuerpo}</svg>`,
  );
const logo = (contenido: Buffer, tipoMime: string, nombreArchivo = 'logo') => ({
  nombreArchivo,
  tipoMime,
  contenidoBase64: contenido.toString('base64'),
});

async function leerConfiguracion(): Promise<RespuestaConfiguracionAuditoria> {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/auditoria`, jefatura);
  expect(estado).toBe(200);
  return esquemaRespuestaConfiguracionAuditoria.parse(cuerpo.datos);
}

/** Último registro de bitácora de la configuración para una entidad. */
async function ultimaBitacora(entidad: string, entidadId?: string) {
  const fila = await entorno.baseDatos.prisma.bitacora.findFirst({
    where: { accion: 'configuracion.actualizada', entidad, ...(entidadId ? { entidadId } : {}) },
    orderBy: { id: 'desc' },
  });
  if (!fila) throw new Error(`Sin registro de bitácora para ${entidad}`);
  return fila;
}

const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso', () => {
  it('solo la Jefatura de Auditoría ve y cambia la configuración', async () => {
    for (const usuario of ['amolina', 'crios', 'gerencia', 'consejo', 'admin']) {
      const conexion = await entorno.ingresar(usuario);
      const lectura = await entorno.peticion('GET', `${BASE}/auditoria`, conexion);
      expect(lectura.estado, usuario).toBe(403);
      const cambio = await entorno.peticion('PATCH', `${BASE}/organizacion`, conexion, {
        ciudad: 'X',
      });
      expect(cambio.estado, usuario).toBe(403);
    }
    const sinSesion = await entorno.peticion('GET', `${BASE}/auditoria`, nuevaConexion());
    expect(sinSesion.estado).toBe(401);
  });
});

describe('lectura', () => {
  it('devuelve toda la configuración de la cooperativa de demostración', async () => {
    const configuracion = await leerConfiguracion();
    expect(configuracion.organizacion.nombre).toBe('COAC Horizonte Andino Ltda.');
    expect(configuracion.organizacion.tieneLogo).toBe(false);
    expect(configuracion.escala.tamano).toBe(5);
    expect(configuracion.escala.impacto).toHaveLength(5);
    expect(configuracion.escala.probabilidad).toHaveLength(5);
    expect(configuracion.niveles.map((nivel) => nivel.desdePuntaje)).toEqual([1, 5, 10, 16]);
    expect(configuracion.equipo.map((integrante) => integrante.codigo).sort()).toEqual([
      'A1',
      'A2',
      'AI',
      'JA',
    ]);
    expect(configuracion.indicadores.some((indicador) => indicador.clave === 'cumplimiento')).toBe(
      true,
    );
    expect(configuracion.aprobacion.organoAprobador).toBe('Consejo de Vigilancia');
    expect(configuracion.aprobacion.fechaLimiteEnvio).toBe('15/12');
    // Por defecto los dos niveles de riesgo más altos son de programación obligatoria (ADR-028).
    expect(configuracion.aprobacion.nivelesCoberturaObligatoria).toBe(2);
  });
});

describe('cooperativa (RF-90)', () => {
  it('cambia solo los campos enviados y registra el antes y el después (CA-13.4)', async () => {
    const antes = (await leerConfiguracion()).organizacion;
    const respuesta = await entorno.peticion('PATCH', `${BASE}/organizacion`, jefatura, {
      ciudad: 'Ambato',
      nombreCorto: '',
    });
    expect(respuesta.estado).toBe(204);
    const despues = (await leerConfiguracion()).organizacion;
    expect(despues.ciudad).toBe('Ambato');
    expect(despues.nombreCorto).toBeNull();
    expect(despues.nombre).toBe(antes.nombre);

    const registro = await ultimaBitacora('organizacion');
    expect(registro.antes).toEqual({ ciudad: antes.ciudad, nombreCorto: antes.nombreCorto });
    expect(registro.despues).toEqual({ ciudad: 'Ambato', nombreCorto: null });
    expect(registro.nombreActor).toBe('Paola Vega');
  });

  it('rechaza un cuerpo vacío, campos desconocidos y un RUC mal formado', async () => {
    const vacio = await entorno.peticion('PATCH', `${BASE}/organizacion`, jefatura, {});
    expect(vacio.estado).toBe(400);
    const desconocido = await entorno.peticion('PATCH', `${BASE}/organizacion`, jefatura, {
      color: 'rojo',
    });
    expect(desconocido.cuerpo.error.campos).toMatchObject({ '(cuerpo)': 'CAMPO_DESCONOCIDO' });
    const ruc = await entorno.peticion('PATCH', `${BASE}/organizacion`, jefatura, { ruc: '123' });
    expect(ruc.cuerpo.error.campos).toMatchObject({ ruc: 'FORMATO_INVALIDO' });
  });
});

describe('logo (RF-90)', () => {
  it('se sube, lo ve cualquier persona con sesión, se reemplaza sin dejar huérfanos y se quita', async () => {
    const archivosIniciales = await entorno.baseDatos.prisma.archivo.count();
    const subida = await entorno.peticion(
      'POST',
      `${BASE}/organizacion/logo`,
      jefatura,
      logo(png(), 'image/png', 'logo.png'),
    );
    expect(subida.estado).toBe(204);
    expect((await leerConfiguracion()).organizacion.tieneLogo).toBe(true);

    const auditor = await entorno.ingresar('amolina');
    const respuesta = await entorno.aplicacion.inject({
      method: 'GET',
      url: `${BASE}/organizacion/logo`,
      cookies: { sigaud_sesion: auditor.cookie ?? '' },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.headers['content-type']).toBe('image/png');
    expect(respuesta.rawPayload.equals(png())).toBe(true);
    // Aunque el contenido fuera inesperado, abierto directamente no puede ejecutar nada.
    expect(respuesta.headers['content-security-policy']).toContain('sandbox');

    // Reemplazar: queda un solo archivo guardado.
    await entorno.peticion(
      'POST',
      `${BASE}/organizacion/logo`,
      jefatura,
      logo(svg(), 'image/svg+xml', 'logo.svg'),
    );
    expect(await entorno.baseDatos.prisma.archivo.count()).toBe(archivosIniciales + 1);

    const quitado = await entorno.peticion('DELETE', `${BASE}/organizacion/logo`, jefatura);
    expect(quitado.estado).toBe(204);
    expect(await entorno.baseDatos.prisma.archivo.count()).toBe(archivosIniciales);
    const ausente = await entorno.peticion('GET', `${BASE}/organizacion/logo`, auditor);
    expect(ausente.estado).toBe(404);
  });

  it('rechaza un archivo cuyo contenido no corresponde a su tipo', async () => {
    const falso = await entorno.peticion(
      'POST',
      `${BASE}/organizacion/logo`,
      jefatura,
      logo(Buffer.from('no soy un png'), 'image/png'),
    );
    expect(falso.estado).toBe(422);
    expect(codigo(falso.cuerpo)).toBe('TIPO_ARCHIVO_NO_PERMITIDO');
  });

  it('rechaza un SVG con scripts', async () => {
    for (const peligroso of [
      '<script>alert(1)</script>',
      '<rect onload="alert(1)"/>',
      '<a href="javascript:alert(1)"/>',
    ]) {
      const respuesta = await entorno.peticion(
        'POST',
        `${BASE}/organizacion/logo`,
        jefatura,
        logo(svg(peligroso), 'image/svg+xml'),
      );
      expect(respuesta.estado, peligroso).toBe(422);
      expect(codigo(respuesta.cuerpo)).toBe('TIPO_ARCHIVO_NO_PERMITIDO');
    }
  });

  it('rechaza un logo de más de 400 KB', async () => {
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/organizacion/logo`,
      jefatura,
      logo(png(400 * 1024 - 7), 'image/png'),
    );
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('ARCHIVO_MUY_GRANDE');
  });

  it('no permite quitar un logo que no existe', async () => {
    const respuesta = await entorno.peticion('DELETE', `${BASE}/organizacion/logo`, jefatura);
    expect(respuesta.estado).toBe(404);
  });
});

describe('equipo de auditoría (RF-91, CA-13.2)', () => {
  it('agrega un integrante, lo edita con control de versión y lo quita si no tiene horas', async () => {
    const creado = await entorno.peticion('POST', `${BASE}/integrantes`, jefatura, {
      codigo: 'a3',
      nombre: 'Tercer Auditor',
      puesto: 'Auditor 3',
    });
    expect(creado.estado).toBe(201);
    const id = (creado.cuerpo.datos as { id: string }).id;

    let integrante = (await leerConfiguracion()).equipo.find((candidato) => candidato.id === id);
    expect(integrante).toMatchObject({
      codigo: 'A3',
      nombre: 'Tercer Auditor',
      activo: true,
      conHoras: false,
      version: 1,
    });

    const edicion = await entorno.peticion('PATCH', `${BASE}/integrantes/${id}`, jefatura, {
      version: 1,
      especialidad: 'Crédito',
    });
    expect(edicion.estado).toBe(204);
    integrante = (await leerConfiguracion()).equipo.find((candidato) => candidato.id === id);
    expect(integrante).toMatchObject({ especialidad: 'Crédito', version: 2 });

    // Otra persona editó antes: la versión recibida ya no es la vigente.
    const conflicto = await entorno.peticion('PATCH', `${BASE}/integrantes/${id}`, jefatura, {
      version: 1,
      activo: false,
    });
    expect(conflicto.estado).toBe(409);
    expect(codigo(conflicto.cuerpo)).toBe('CONFLICTO_VERSION');
    expect(conflicto.cuerpo.error.detalles).toMatchObject({ versionActual: 2 });

    const registro = await ultimaBitacora('integrantes_equipo_auditoria', id);
    expect(registro.antes).toEqual({ especialidad: '' });
    expect(registro.despues).toEqual({ especialidad: 'Crédito' });

    const quitado = await entorno.peticion('DELETE', `${BASE}/integrantes/${id}`, jefatura);
    expect(quitado.estado).toBe(204);
    expect((await leerConfiguracion()).equipo.some((candidato) => candidato.id === id)).toBe(false);
  });

  it('no permite repetir el código ni vincular un usuario inexistente', async () => {
    const repetido = await entorno.peticion('POST', `${BASE}/integrantes`, jefatura, {
      codigo: 'A1',
      nombre: 'Otra Persona',
    });
    expect(repetido.estado).toBe(409);
    expect(codigo(repetido.cuerpo)).toBe('DUPLICADO');
    const huerfano = await entorno.peticion('POST', `${BASE}/integrantes`, jefatura, {
      codigo: 'A9',
      nombre: 'Sin Usuario',
      usuarioId: '00000000-0000-4000-8000-000000000000',
    });
    expect(huerfano.cuerpo.error.campos).toMatchObject({ usuarioId: 'NO_EXISTE' });
  });

  it('no permite quitar a quien tiene horas asignadas (CA-13.2)', async () => {
    const equipo = (await leerConfiguracion()).equipo;
    const conHoras = equipo.find((integrante) => integrante.conHoras);
    expect(conHoras, 'la demostración asigna horas a todo el equipo').toBeDefined();
    const respuesta = await entorno.peticion(
      'DELETE',
      `${BASE}/integrantes/${conHoras?.id ?? ''}`,
      jefatura,
    );
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('INTEGRANTE_CON_HORAS');
    expect(
      (await leerConfiguracion()).equipo.some((integrante) => integrante.id === conHoras?.id),
    ).toBe(true);
  });

  it('al quitar un integrante sin horas, sus actividades normativas quedan sin responsable', async () => {
    const creado = await entorno.peticion('POST', `${BASE}/integrantes`, jefatura, {
      codigo: 'ZZ',
      nombre: 'Persona Temporal',
    });
    const id = (creado.cuerpo.datos as { id: string }).id;
    const actividad = await entorno.peticion('POST', `${BASE}/actividades-normativas`, jefatura, {
      nombre: 'Informe temporal',
      integranteResponsableId: id,
    });
    const actividadId = (actividad.cuerpo.datos as { id: string }).id;

    expect((await entorno.peticion('DELETE', `${BASE}/integrantes/${id}`, jefatura)).estado).toBe(
      204,
    );
    const sinResponsable = (await leerConfiguracion()).actividadesNormativas.find(
      (a) => a.id === actividadId,
    );
    expect(sinResponsable?.integranteResponsableId).toBeNull();
  });
});

describe('metodología de riesgo (RF-92, CA-13.1)', () => {
  const niveles = (...umbrales: number[]) =>
    umbrales.map((desdePuntaje, indice) => ({
      nombre: `Nivel ${String(indice + 1)}`,
      desdePuntaje,
      color: 'verde',
      frecuenciaAuditoria: '',
    }));
  const puntos = (cantidad: number) =>
    Array.from({ length: cantidad }, (_, indice) => ({
      valor: indice + 1,
      nombre: `P${String(indice + 1)}`,
      criterio: '',
    }));

  it('rechaza umbrales repetidos o mayores a n² (CA-13.1)', async () => {
    const repetidos = await entorno.peticion(
      'PUT',
      `${BASE}/niveles-riesgo`,
      jefatura,
      niveles(1, 5, 5),
    );
    expect(repetidos.estado).toBe(422);
    expect(codigo(repetidos.cuerpo)).toBe('NIVELES_RIESGO_INVALIDOS');
    expect(repetidos.cuerpo.error.detalles).toMatchObject({ problemas: ['UMBRAL_REPETIDO'] });

    const demasiado = await entorno.peticion(
      'PUT',
      `${BASE}/niveles-riesgo`,
      jefatura,
      niveles(1, 26),
    );
    expect(codigo(demasiado.cuerpo)).toBe('NIVELES_RIESGO_INVALIDOS');
    expect(demasiado.cuerpo.error.detalles).toMatchObject({ problemas: ['UMBRAL_FUERA_DE_RANGO'] });

    const sinInicio = await entorno.peticion(
      'PUT',
      `${BASE}/niveles-riesgo`,
      jefatura,
      niveles(5, 10),
    );
    expect(sinInicio.cuerpo.error.detalles).toMatchObject({ problemas: ['FALTA_UMBRAL_INICIAL'] });
    // Nada cambió.
    expect((await leerConfiguracion()).niveles.map((nivel) => nivel.desdePuntaje)).toEqual([
      1, 5, 10, 16,
    ]);
  });

  it('reemplaza los niveles y los entrega ordenados por umbral', async () => {
    const respuesta = await entorno.peticion('PUT', `${BASE}/niveles-riesgo`, jefatura, [
      { nombre: 'Alto', desdePuntaje: 12, color: 'rojo', frecuenciaAuditoria: 'Cada año' },
      { nombre: 'Bajo', desdePuntaje: 1, color: 'verde', frecuenciaAuditoria: '' },
      { nombre: 'Medio', desdePuntaje: 6, color: 'amarillo', frecuenciaAuditoria: '' },
    ]);
    expect(respuesta.estado).toBe(204);
    const guardados = (await leerConfiguracion()).niveles;
    expect(guardados.map((nivel) => `${nivel.nombre}:${String(nivel.desdePuntaje)}`)).toEqual([
      'Bajo:1',
      'Medio:6',
      'Alto:12',
    ]);
    const registro = await ultimaBitacora('niveles_riesgo');
    expect(JSON.stringify(registro.antes)).toContain('Crítico');
    expect(JSON.stringify(registro.despues)).toContain('Alto');
  });

  it('rechaza una escala con tamaño o puntos incorrectos', async () => {
    const tamano = await entorno.peticion('PUT', `${BASE}/escala-riesgo`, jefatura, {
      tamano: 6,
      impacto: puntos(5),
      probabilidad: puntos(5),
    });
    expect(tamano.estado).toBe(400);
    expect(tamano.cuerpo.error.campos).toMatchObject({ tamano: 'TAMANO_NO_SOPORTADO' });
    const incompleta = await entorno.peticion('PUT', `${BASE}/escala-riesgo`, jefatura, {
      tamano: 4,
      impacto: puntos(3),
      probabilidad: puntos(4),
    });
    expect(incompleta.cuerpo.error.campos).toMatchObject({ impacto: 'PUNTOS_IMPACTO_INCOMPLETOS' });
  });

  it('al reducir la escala exige niveles que sigan siendo válidos y acota solo los PAAR en borrador', async () => {
    const prisma = entorno.baseDatos.prisma;
    const enBorrador = { plan: { estado: 'borrador' } };
    const esperadas =
      (await prisma.unidadAuditable.count({ where: { ...enBorrador, impacto: { gt: 3 } } })) +
      (await prisma.unidadAuditable.count({ where: { ...enBorrador, probabilidad: { gt: 3 } } }));
    const aprobadasAntes = await prisma.unidadAuditable.findMany({
      where: { plan: { estado: { not: 'borrador' } } },
      select: { id: true, impacto: true, probabilidad: true },
      orderBy: { id: 'asc' },
    });
    expect(esperadas, 'la demostración tiene un borrador con riesgos altos').toBeGreaterThan(0);

    // Con umbrales de la escala 5×5 (12 > 9) la escala 3×3 no es válida.
    const sinNiveles = await entorno.peticion('PUT', `${BASE}/escala-riesgo`, jefatura, {
      tamano: 3,
      impacto: puntos(3),
      probabilidad: puntos(3),
    });
    expect(sinNiveles.estado).toBe(422);
    expect(codigo(sinNiveles.cuerpo)).toBe('NIVELES_RIESGO_INVALIDOS');
    expect((await leerConfiguracion()).escala.tamano).toBe(5);

    const respuesta = await entorno.peticion('PUT', `${BASE}/escala-riesgo`, jefatura, {
      tamano: 3,
      impacto: puntos(3),
      probabilidad: puntos(3),
      niveles: niveles(1, 4, 7),
    });
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cuerpo.datos).toEqual({ unidadesAjustadas: esperadas });

    const configuracion = await leerConfiguracion();
    expect(configuracion.escala.tamano).toBe(3);
    expect(configuracion.escala.impacto.map((punto) => punto.nombre)).toEqual(['P1', 'P2', 'P3']);
    expect(configuracion.niveles.map((nivel) => nivel.desdePuntaje)).toEqual([1, 4, 7]);
    expect(
      await prisma.unidadAuditable.count({
        where: { ...enBorrador, OR: [{ impacto: { gt: 3 } }, { probabilidad: { gt: 3 } }] },
      }),
    ).toBe(0);
    // Los planes aprobados o enviados conservan lo que se evaluó con la escala anterior.
    const aprobadasDespues = await prisma.unidadAuditable.findMany({
      where: { plan: { estado: { not: 'borrador' } } },
      select: { id: true, impacto: true, probabilidad: true },
      orderBy: { id: 'asc' },
    });
    expect(aprobadasDespues).toEqual(aprobadasAntes);

    // Volver a una escala mayor no necesita ajustes.
    const ampliada = await entorno.peticion('PUT', `${BASE}/escala-riesgo`, jefatura, {
      tamano: 5,
      impacto: puntos(5),
      probabilidad: puntos(5),
      niveles: niveles(1, 5, 10, 16),
    });
    expect(ampliada.cuerpo.datos).toEqual({ unidadesAjustadas: 0 });
  });
});

describe('catálogo normativo (RF-93)', () => {
  it('crea, edita con control de versión y elimina una actividad', async () => {
    const creada = await entorno.peticion('POST', `${BASE}/actividades-normativas`, jefatura, {
      nombre: 'Informe de cumplimiento anual',
      periodicidad: 'Anual',
      horasSugeridas: 40,
    });
    expect(creada.estado).toBe(201);
    const id = (creada.cuerpo.datos as { id: string }).id;

    expect(
      (
        await entorno.peticion('PATCH', `${BASE}/actividades-normativas/${id}`, jefatura, {
          version: 1,
          horasSugeridas: 60,
          activa: false,
        })
      ).estado,
    ).toBe(204);
    const guardada = (await leerConfiguracion()).actividadesNormativas.find((a) => a.id === id);
    expect(guardada).toMatchObject({ horasSugeridas: 60, activa: false, version: 2 });

    const conflicto = await entorno.peticion(
      'PATCH',
      `${BASE}/actividades-normativas/${id}`,
      jefatura,
      { version: 1, nombre: 'Otro nombre' },
    );
    expect(codigo(conflicto.cuerpo)).toBe('CONFLICTO_VERSION');

    expect(
      (await entorno.peticion('DELETE', `${BASE}/actividades-normativas/${id}`, jefatura)).estado,
    ).toBe(204);
    expect(
      (await entorno.peticion('DELETE', `${BASE}/actividades-normativas/${id}`, jefatura)).estado,
    ).toBe(404);
  });

  it('valida el responsable y las horas', async () => {
    const huerfano = await entorno.peticion('POST', `${BASE}/actividades-normativas`, jefatura, {
      nombre: 'Con responsable falso',
      integranteResponsableId: '00000000-0000-4000-8000-000000000000',
    });
    expect(huerfano.cuerpo.error.campos).toMatchObject({ integranteResponsableId: 'NO_EXISTE' });
    const horas = await entorno.peticion('POST', `${BASE}/actividades-normativas`, jefatura, {
      nombre: 'Horas negativas',
      horasSugeridas: -1,
    });
    expect(horas.estado).toBe(400);
  });
});

describe('indicadores (RF-94)', () => {
  it('los automáticos se editan pero no se eliminan ni cambian de operador', async () => {
    const automatico = (await leerConfiguracion()).indicadores.find(
      (indicador) => indicador.clave === 'cumplimiento',
    );
    expect(automatico?.tipo).toBe('automatico');
    const id = automatico?.id ?? '';

    expect(
      (
        await entorno.peticion('PATCH', `${BASE}/indicadores/${id}`, jefatura, {
          version: automatico?.version,
          meta: 95,
          nombre: 'Cumplimiento del plan',
        })
      ).estado,
    ).toBe(204);
    const editado = (await leerConfiguracion()).indicadores.find(
      (indicador) => indicador.id === id,
    );
    expect(editado).toMatchObject({
      meta: 95,
      nombre: 'Cumplimiento del plan',
      version: (automatico?.version ?? 0) + 1,
    });

    const operador = await entorno.peticion('PATCH', `${BASE}/indicadores/${id}`, jefatura, {
      version: editado?.version,
      operador: '<=',
    });
    expect(operador.cuerpo.error.campos).toMatchObject({ operador: 'NO_EDITABLE' });

    const eliminar = await entorno.peticion('DELETE', `${BASE}/indicadores/${id}`, jefatura);
    expect(eliminar.estado).toBe(409);
  });

  it('crea indicadores manuales con clave personalizada y permite eliminarlos', async () => {
    const primero = await entorno.peticion('POST', `${BASE}/indicadores`, jefatura, {
      nombre: 'Capacitación del equipo',
      operador: '>=',
      meta: 80,
    });
    const segundo = await entorno.peticion('POST', `${BASE}/indicadores`, jefatura, {
      nombre: 'Satisfacción de auditados',
      operador: '>=',
      meta: 70,
      criterio: 'Encuesta',
    });
    expect(primero.estado).toBe(201);
    const indicadores = (await leerConfiguracion()).indicadores.filter(
      (indicador) => indicador.tipo === 'manual',
    );
    expect(indicadores.map((indicador) => indicador.clave)).toEqual(
      expect.arrayContaining(['personalizado_1', 'personalizado_2']),
    );

    const idSegundo = (segundo.cuerpo.datos as { id: string }).id;
    expect(
      (await entorno.peticion('DELETE', `${BASE}/indicadores/${idSegundo}`, jefatura)).estado,
    ).toBe(204);
    // La numeración no reutiliza el número de uno eliminado en medio de la serie.
    const tercero = await entorno.peticion('POST', `${BASE}/indicadores`, jefatura, {
      nombre: 'Tercer indicador manual',
      operador: '<=',
      meta: 10,
    });
    const todos = (await leerConfiguracion()).indicadores;
    expect(
      todos.find((indicador) => indicador.id === (tercero.cuerpo.datos as { id: string }).id)
        ?.clave,
    ).toBe('personalizado_2');
  });
});

describe('aprobación y plazos (RF-95)', () => {
  it('cambia plazos y patrones con control de versión y registra solo lo que cambió', async () => {
    const antes = (await leerConfiguracion()).aprobacion;
    const respuesta = await entorno.peticion('PATCH', `${BASE}/aprobacion`, jefatura, {
      version: antes.version,
      organoAprobador: 'Comité de Auditoría',
      plazoDiasAlto: 60,
      nivelesCoberturaObligatoria: 3,
      fechaLimiteEnvio: '29/02',
      patronCodigoInformeInf: 'AI-{aaaa}-{n}',
    });
    expect(respuesta.estado).toBe(204);
    const despues = (await leerConfiguracion()).aprobacion;
    expect(despues).toMatchObject({
      organoAprobador: 'Comité de Auditoría',
      plazoDiasAlto: 60,
      nivelesCoberturaObligatoria: 3,
      fechaLimiteEnvio: '29/02',
      patronCodigoInformeInf: 'AI-{aaaa}-{n}',
      version: antes.version + 1,
      plazoDiasMedio: antes.plazoDiasMedio,
    });

    const registro = await ultimaBitacora('configuracion_auditoria');
    expect(registro.antes).toEqual({
      organoAprobador: antes.organoAprobador,
      plazoDiasAlto: antes.plazoDiasAlto,
      nivelesCoberturaObligatoria: antes.nivelesCoberturaObligatoria,
      fechaLimiteEnvio: antes.fechaLimiteEnvio,
      patronCodigoInformeInf: antes.patronCodigoInformeInf,
    });

    const conflicto = await entorno.peticion('PATCH', `${BASE}/aprobacion`, jefatura, {
      version: antes.version,
      plazoDiasBajo: 400,
    });
    expect(codigo(conflicto.cuerpo)).toBe('CONFLICTO_VERSION');
  });

  it('valida la fecha, los patrones y los plazos', async () => {
    const version = (await leerConfiguracion()).aprobacion.version;
    const enviar = (cambios: object) =>
      entorno.peticion('PATCH', `${BASE}/aprobacion`, jefatura, { version, ...cambios });

    expect((await enviar({ fechaLimiteEnvio: '31/04' })).cuerpo.error.campos).toMatchObject({
      fechaLimiteEnvio: 'INVALIDO',
    });
    expect((await enviar({ fechaLimiteEnvio: '2026-12-15' })).estado).toBe(400);
    expect(
      (await enviar({ patronCodigoInformeInt: 'INT-{aaaa}' })).cuerpo.error.campos,
    ).toMatchObject({ patronCodigoInformeInt: 'INVALIDO' });
    expect((await enviar({ patronCodigoInformeInt: 'INT-{mes}-{n}' })).estado).toBe(400);
    expect((await enviar({ plazoDiasAlto: 0 })).estado).toBe(400);
    expect((await enviar({ nivelesCoberturaObligatoria: 0 })).estado).toBe(400);
    // Dos tipos de informe no pueden compartir el patrón: generarían códigos repetidos.
    const repetido = await enviar({ patronCodigoInformeInt: 'AI-{aaaa}-{n}' });
    expect(repetido.cuerpo.error.campos).toMatchObject({
      patronCodigoInformeInt: 'PATRON_REPETIDO',
    });
  });

  it('permite dejar la fecha límite vacía', async () => {
    const version = (await leerConfiguracion()).aprobacion.version;
    const respuesta = await entorno.peticion('PATCH', `${BASE}/aprobacion`, jefatura, {
      version,
      fechaLimiteEnvio: '',
    });
    expect(respuesta.estado).toBe(204);
    expect((await leerConfiguracion()).aprobacion.fechaLimiteEnvio).toBeNull();
  });
});

describe('roles (RF-96, CA-13.3)', () => {
  const rolDe = async (clave: string) =>
    (await leerConfiguracion()).roles.find((rol) => rol.clave === clave);

  it('lista los seis roles base con cuántas personas los usan', async () => {
    const roles = (await leerConfiguracion()).roles;
    expect(
      roles
        .filter((rol) => !rol.personalizado)
        .map((rol) => rol.clave)
        .sort(),
    ).toEqual([
      'administrador',
      'auditado',
      'auditor',
      'gerencia',
      'jefatura_auditoria',
      'organo_aprobador',
    ]);
    expect((await rolDe('auditor'))?.usuarios).toBeGreaterThan(0);
  });

  it('renombrar un rol cambia el texto de la sesión y no sus permisos', async () => {
    const organo = await entorno.ingresar('mcastillo');
    const antes = (await entorno.peticion('GET', '/api/v1/autenticacion/sesion', organo)).cuerpo
      .datos as { rol: string; nombreRol: string; permisos: string[] };
    const rol = await rolDe(antes.rol);
    if (!rol) throw new Error('Falta el rol de la persona');
    const respuesta = await entorno.peticion('PATCH', `${BASE}/roles/${rol.clave}`, jefatura, {
      nombre: 'Comité de Auditoría',
      descripcion: 'Aprueba el PAAR',
      version: rol.version,
    });
    expect(respuesta.estado).toBe(204);
    const despues = (await entorno.peticion('GET', '/api/v1/autenticacion/sesion', organo)).cuerpo
      .datos as { nombreRol: string; permisos: string[] };
    expect(despues.nombreRol).toBe('Comité de Auditoría');
    expect(despues.permisos).toEqual(antes.permisos);
    const registro = await ultimaBitacora('roles', rol.clave);
    expect(registro.despues).toMatchObject({ nombre: 'Comité de Auditoría' });
  });

  it('exige la versión y rechaza dos roles con el mismo nombre', async () => {
    const rol = await rolDe('gerencia');
    if (!rol) throw new Error('Falta gerencia');
    const viejo = await entorno.peticion('PATCH', `${BASE}/roles/gerencia`, jefatura, {
      nombre: 'Dirección General',
      version: rol.version + 5,
    });
    expect(viejo.estado).toBe(409);
    const repetido = await entorno.peticion('PATCH', `${BASE}/roles/gerencia`, jefatura, {
      nombre: 'comité de auditoría',
      version: rol.version,
    });
    expect(repetido.estado).toBe(409);
    expect(
      (
        await entorno.peticion('PATCH', `${BASE}/roles/no_existe`, jefatura, {
          nombre: 'Otro',
          version: 1,
        })
      ).estado,
    ).toBe(404);
  });

  it('crea un rol con los permisos de un rol base y lo elimina si nadie lo usa', async () => {
    const creado = await entorno.peticion('POST', `${BASE}/roles`, jefatura, {
      nombre: 'Auditor junior',
      descripcion: 'Apoya a los auditores',
      claveRolBase: 'auditor',
    });
    expect(creado.estado).toBe(201);
    const clave = (creado.cuerpo.datos as { clave: string }).clave;
    expect(clave).toMatch(/^personalizado_\d+$/);
    expect(await rolDe(clave)).toMatchObject({
      claveBase: 'auditor',
      personalizado: true,
      usuarios: 0,
    });
    expect((await entorno.peticion('DELETE', `${BASE}/roles/${clave}`, jefatura)).estado).toBe(204);
    expect(await rolDe(clave)).toBeUndefined();
  });

  it('no se crea un rol a partir del Administrador ni se elimina un rol base o uno en uso', async () => {
    const admin = await entorno.peticion('POST', `${BASE}/roles`, jefatura, {
      nombre: 'Súper',
      claveRolBase: 'administrador',
    });
    expect(admin.estado).toBe(400);
    const base = await entorno.peticion('DELETE', `${BASE}/roles/auditor`, jefatura);
    expect(codigo(base.cuerpo)).toBe('ROL_BASE_NO_ELIMINABLE');

    const creado = await entorno.peticion('POST', `${BASE}/roles`, jefatura, {
      nombre: 'Auditor externo',
      claveRolBase: 'auditor',
    });
    const clave = (creado.cuerpo.datos as { clave: string }).clave;
    const rol = await entorno.baseDatos.prisma.rol.findUniqueOrThrow({ where: { clave } });
    const persona = await entorno.baseDatos.prisma.usuario.create({
      data: {
        nombreUsuario: 'externo1',
        nombreCompleto: 'Persona Externa',
        rolUsuario: { create: { rolId: rol.id } },
      },
    });
    const enUso = await entorno.peticion('DELETE', `${BASE}/roles/${clave}`, jefatura);
    expect(enUso.estado).toBe(422);
    expect(codigo(enUso.cuerpo)).toBe('ROL_EN_USO');
    await entorno.baseDatos.prisma.rolUsuario.delete({ where: { usuarioId: persona.id } });
    await entorno.baseDatos.prisma.usuario.delete({ where: { id: persona.id } });
    expect((await entorno.peticion('DELETE', `${BASE}/roles/${clave}`, jefatura)).estado).toBe(204);
  });

  it('solo la Jefatura de Auditoría administra los roles', async () => {
    const auditor = await entorno.ingresar('amolina');
    expect(
      (
        await entorno.peticion('POST', `${BASE}/roles`, auditor, {
          nombre: 'X1',
          claveRolBase: 'auditor',
        })
      ).estado,
    ).toBe(403);
    expect(
      (
        await entorno.peticion('POST', `${BASE}/roles`, nuevaConexion(), {
          nombre: 'X1',
          claveRolBase: 'auditor',
        })
      ).estado,
    ).toBe(401);
  });
});

describe('integridad', () => {
  it('todos los cambios dejaron la cadena de la bitácora íntegra', async () => {
    const [verificacion] = await entorno.baseDatos.prisma.$queryRaw<
      { valida: boolean }[]
    >`SELECT valida FROM bitacora_verificar()`;
    expect(verificacion?.valida).toBe(true);
  });
});
