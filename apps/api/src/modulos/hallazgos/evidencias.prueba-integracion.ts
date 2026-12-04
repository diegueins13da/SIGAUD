/* eslint-disable security/detect-non-literal-fs-filename -- la prueba inspecciona una carpeta temporal propia */
import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  cuerpoMultipart,
  iniciarEntornoHttp,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { conFirmaValida } from '../../soporte-pruebas/archivos.js';

const BASE = '/api/v1/hallazgos';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let raiz: string;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let area: Conexion;
let otraArea: Conexion;
let admin: Conexion;
let cargoDelArea: string;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;
const sha256 = (contenido: Buffer | string) => createHash('sha256').update(contenido).digest('hex');

interface Preparado {
  id: string;
  codigo: string;
  informeCodigo: string;
}

/** Hallazgo de un informe emitido, con el plan ya aprobado: el área puede registrar avance y evidencias. */
async function hallazgoEnCurso(): Promise<Preparado> {
  const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
    asunto: 'Informe para probar las evidencias',
    origen: 'INT',
  });
  const informeId = (informe.cuerpo.datos as { id: string; codigo: string }).id;
  const informeCodigo = (informe.cuerpo.datos as { codigo: string }).codigo;
  const hallazgo = await entorno.peticion('POST', BASE, auditor, {
    informeId,
    titulo: 'Conciliaciones sin revisar',
    condicion: 'Tres meses sin revisión',
    riesgo: 'medio',
    cargoId: cargoDelArea,
    entregable: 'Conciliaciones firmadas',
  });
  const datosHallazgo = hallazgo.cuerpo.datos as { id: string; codigo: string };
  await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
  const emitido = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeId}/emitir`,
    jefatura,
    {},
  );
  expect(emitido.estado, JSON.stringify(emitido.cuerpo)).toBe(204);
  await entorno.peticion('POST', `${BASE}/${datosHallazgo.id}/respuesta`, area, {
    postura: 'acepta',
    accion: 'Revisar cada mes',
    ejecutor: 'Contador General',
    fechaPropuesta: '2027-05-01',
  });
  const aprobado = await entorno.peticion(
    'POST',
    `${BASE}/${datosHallazgo.id}/plan-accion/aprobar`,
    auditor,
  );
  expect(aprobado.estado, JSON.stringify(aprobado.cuerpo)).toBe(204);
  return { id: datosHallazgo.id, codigo: datosHallazgo.codigo, informeCodigo };
}

const subir = (id: string, conexion: Conexion, nombreArchivo: string, contenido: Buffer | string) =>
  entorno.peticionCruda(
    'POST',
    `${BASE}/${id}/evidencias`,
    conexion,
    cuerpoMultipart([
      { campo: 'archivo', nombreArchivo, contenido: conFirmaValida(nombreArchivo, contenido) },
    ]),
  );

interface CuerpoSubida {
  datos: { evidencias: { id: string; version: number; sha256: string | null }[] };
  error: { codigo: string };
}
const cuerpoDe = (respuesta: { cuerpo: Buffer }): CuerpoSubida =>
  JSON.parse(respuesta.cuerpo.toString()) as CuerpoSubida;

const accion = (id: string, ruta: string, conexion: Conexion) =>
  entorno.peticion('POST', `${BASE}/${id}/${ruta}`, conexion, {});

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    estado: string;
    porcentajeAvance: number;
    entregable: {
      estado: string;
      evidencias: {
        id: string;
        nombre: string;
        version: number;
        sha256: string | null;
        tipo: string;
        url: string | null;
        archivoId: string | null;
        tamanoBytes: number;
      }[];
    };
    acciones: {
      gestionarEvidencias: boolean;
      enviarEvidencias: boolean;
      retirarEnvio: boolean;
    };
    eventos: { tipo: string }[];
  };
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  raiz = mkdtempSync(path.join(tmpdir(), 'sigaud-nas-evidencias-'));
  await prisma().configuracionSistema.upsert({
    where: { clave: 'almacenamiento' },
    create: { clave: 'almacenamiento', valor: { raiz } },
    update: { valor: { raiz } },
  });
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  area = await entorno.ingresar('crios');
  admin = await entorno.ingresar('admin');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  cargoDelArea = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;
  const otro = await prisma().usuario.findFirstOrThrow({
    where: { rolUsuario: { rol: { clave: 'auditado' } }, nombreUsuario: { not: 'crios' } },
  });
  otraArea = await entorno.ingresar(otro.nombreUsuario);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
  rmSync(raiz, { recursive: true, force: true });
});

describe('avance (RF-45)', () => {
  const avance = (id: string, conexion: Conexion, porcentajeAvance: unknown) =>
    entorno.peticion('PATCH', `${BASE}/${id}/avance`, conexion, { porcentajeAvance });

  it('el área registra su avance y queda el rastro', async () => {
    const { id } = await hallazgoEnCurso();
    expect((await avance(id, area, 40)).estado).toBe(204);
    const despues = await detalle(id);
    expect(despues.porcentajeAvance).toBe(40);
    expect(despues.eventos.at(-1)).toMatchObject({ tipo: 'avance_actualizado' });
    // El mismo valor no deja otro renglón.
    const eventos = despues.eventos.length;
    await avance(id, area, 40);
    expect((await detalle(id)).eventos).toHaveLength(eventos);
  });

  it('valida el porcentaje y quién lo registra', async () => {
    const { id } = await hallazgoEnCurso();
    for (const invalido of [-1, 101, 40.5, '40', null]) {
      expect((await avance(id, area, invalido)).estado, String(invalido)).toBe(400);
    }
    expect((await avance(id, otraArea, 10)).estado).toBe(404);
    for (const conexion of [auditor, jefatura, gerencia, admin]) {
      expect((await avance(id, conexion, 10)).estado).toBe(403);
    }
  });

  it('solo con el plan aprobado y el hallazgo en curso', async () => {
    const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Otro',
      origen: 'INT',
    });
    const informeId = (informe.cuerpo.datos as { id: string }).id;
    const hallazgo = await entorno.peticion('POST', BASE, auditor, {
      informeId,
      titulo: 'Sin plan',
      condicion: 'x',
      riesgo: 'bajo',
      cargoId: cargoDelArea,
      entregable: 'x',
    });
    const id = (hallazgo.cuerpo.datos as { id: string }).id;
    await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
      realizadaEl: '2027-03-09',
      numeroActa: 'A',
      asistentes: '',
      respuestaEscrita: true,
    });
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/emitir`, jefatura, {});
    const rechazo = await avance(id, area, 10);
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });
});

describe('evidencias con huella y versiones (RF-46, CA-06.2)', () => {
  it('guarda el archivo en 03_Evidencias con su SHA-256 y cada repetido es una versión nueva', async () => {
    const hallazgo = await hallazgoEnCurso();
    const v1 = Buffer.from('%PDF-1.4 Política de tesorería, primera versión');
    const v2 = Buffer.from('%PDF-1.4 Política de tesorería, segunda versión');
    const primera = await subir(hallazgo.id, area, 'politica.pdf', v1);
    expect(primera.estado).toBe(201);
    expect(cuerpoDe(primera).datos.evidencias).toEqual([
      { id: expect.any(String) as string, version: 1, sha256: sha256(v1) },
    ]);
    const segunda = await subir(hallazgo.id, area, 'politica.pdf', v2);
    expect(cuerpoDe(segunda).datos.evidencias[0]?.version).toBe(2);
    // Sin importar mayúsculas, sigue siendo el mismo documento.
    const tercera = await subir(hallazgo.id, area, 'POLITICA.PDF', 'tercera');
    expect(cuerpoDe(tercera).datos.evidencias[0]?.version).toBe(3);

    const listado = (await detalle(hallazgo.id)).entregable.evidencias;
    expect(listado.map((e) => [e.nombre, e.version])).toEqual([
      ['politica.pdf', 1],
      ['politica.pdf', 2],
      ['POLITICA.PDF', 3],
    ]);
    expect(listado.find((e) => e.version === 1)).toMatchObject({
      sha256: sha256(v1),
      tamanoBytes: v1.length,
      tipo: 'nas',
    });

    const carpeta = path.join(
      raiz,
      // El año de la carpeta es el del reloj de la prueba, que también va en el código del informe.
      /\d{4}/.exec(hallazgo.informeCodigo)?.[0] ?? '',
      hallazgo.informeCodigo,
      '03_Evidencias',
      hallazgo.codigo,
    );
    expect(readdirSync(carpeta).sort()).toEqual(
      ['POLITICA_v3.PDF', 'politica.pdf', 'politica_v2.pdf'].sort(),
    );
    expect(readFileSync(path.join(carpeta, 'politica.pdf'))).toEqual(v1);
    expect(readFileSync(path.join(carpeta, 'politica_v2.pdf'))).toEqual(v2);
  });

  it('una versión quitada no se reutiliza', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'acta.pdf', 'uno');
    await subir(hallazgo.id, area, 'acta.pdf', 'dos');
    const [, segunda] = (await detalle(hallazgo.id)).entregable.evidencias;
    expect(
      (await entorno.peticion('DELETE', `/api/v1/evidencias/${segunda?.id ?? ''}`, area)).estado,
    ).toBe(204);
    const nueva = await subir(hallazgo.id, area, 'acta.pdf', 'tres');
    expect(cuerpoDe(nueva).datos.evidencias[0]?.version).toBe(3);
    expect((await detalle(hallazgo.id)).entregable.evidencias.map((e) => e.version)).toEqual([
      1, 3,
    ]);
  });

  it('rechaza el tipo no permitido sin dejar nada, y a quien no es del área', async () => {
    const hallazgo = await hallazgoEnCurso();
    const exe = await subir(hallazgo.id, area, 'virus.exe', 'MZ');
    expect([exe.estado, cuerpoDe(exe).error.codigo]).toEqual([422, 'TIPO_ARCHIVO_NO_PERMITIDO']);
    expect((await detalle(hallazgo.id)).entregable.evidencias).toEqual([]);
    expect((await subir(hallazgo.id, otraArea, 'a.pdf', 'x')).estado).toBe(404);
    for (const conexion of [auditor, jefatura, gerencia, admin]) {
      expect((await subir(hallazgo.id, conexion, 'a.pdf', 'x')).estado).toBe(403);
    }
  });

  it('registra un enlace de SharePoint y valida el dominio', async () => {
    const hallazgo = await hallazgoEnCurso();
    const valido = await entorno.peticion('POST', `${BASE}/${hallazgo.id}/evidencias`, area, {
      nombre: 'Matriz de conciliación',
      url: 'https://horizonte.sharepoint.com/sites/tesoreria/matriz.xlsx',
    });
    expect(valido.estado).toBe(201);
    const ajeno = await entorno.peticion('POST', `${BASE}/${hallazgo.id}/evidencias`, area, {
      nombre: 'Externo',
      url: 'https://sitio-externo.example.com/matriz.xlsx',
    });
    expect([ajeno.estado, codigo(ajeno.cuerpo)]).toEqual([422, 'DOMINIO_URL_NO_PERMITIDO']);
    expect((await detalle(hallazgo.id)).entregable.evidencias).toMatchObject([
      { tipo: 'sharepoint', version: 1, sha256: null, archivoId: null },
    ]);
  });
});

describe('enviar a revisión y retirar (RF-45)', () => {
  it('sin evidencias no se envía; con ellas, el hallazgo pasa al auditor y no se toca', async () => {
    const hallazgo = await hallazgoEnCurso();
    const vacio = await accion(hallazgo.id, 'evidencias/enviar', area);
    expect([vacio.estado, codigo(vacio.cuerpo)]).toEqual([422, 'EVIDENCIA_REQUERIDA']);

    await subir(hallazgo.id, area, 'conciliacion.pdf', 'contenido');
    const antes = await detalle(hallazgo.id, area);
    expect(antes.acciones).toMatchObject({
      gestionarEvidencias: true,
      enviarEvidencias: true,
      retirarEnvio: false,
    });
    expect((await accion(hallazgo.id, 'evidencias/enviar', area)).estado).toBe(204);
    const enviado = await detalle(hallazgo.id, area);
    expect(enviado).toMatchObject({
      estado: 'evidencia_por_validar_auditor',
      entregable: { estado: 'enviado' },
      acciones: { gestionarEvidencias: false, retirarEnvio: true },
    });

    // En revisión no se sube, no se quita y no se envía de nuevo.
    expect((await subir(hallazgo.id, area, 'otra.pdf', 'x')).estado).toBe(409);
    const quitar = await entorno.peticion(
      'DELETE',
      `/api/v1/evidencias/${enviado.entregable.evidencias[0]?.id ?? ''}`,
      area,
    );
    expect([quitar.estado, codigo(quitar.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
    expect((await accion(hallazgo.id, 'evidencias/enviar', area)).estado).toBe(409);
    expect((await detalle(hallazgo.id)).eventos.map((e) => e.tipo).slice(-2)).toEqual([
      'evidencia_subida',
      'evidencias_enviadas',
    ]);
  });

  it('se retira el envío mientras nadie lo revise y se puede seguir preparando', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'conciliacion.pdf', 'contenido');
    await accion(hallazgo.id, 'evidencias/enviar', area);
    expect((await accion(hallazgo.id, 'evidencias/retirar', otraArea)).estado).toBe(404);
    expect((await accion(hallazgo.id, 'evidencias/retirar', auditor)).estado).toBe(403);
    expect((await accion(hallazgo.id, 'evidencias/retirar', area)).estado).toBe(204);
    expect(await detalle(hallazgo.id)).toMatchObject({
      estado: 'en_curso',
      entregable: { estado: 'en_preparacion' },
    });
    expect((await accion(hallazgo.id, 'evidencias/retirar', area)).estado).toBe(409);
    expect((await subir(hallazgo.id, area, 'otra.pdf', 'x')).estado).toBe(201);
  });

  it('con el entregable aprobado las evidencias se bloquean (CA-06.3)', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'conciliacion.pdf', 'contenido');
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    await prisma().entregableHallazgo.update({
      where: { hallazgoId: hallazgo.id },
      data: { estado: 'aprobado' },
    });
    const rechazo = await entorno.peticion(
      'DELETE',
      `/api/v1/evidencias/${evidencia?.id ?? ''}`,
      area,
    );
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([422, 'EVIDENCIA_BLOQUEADA']);
    expect((await subir(hallazgo.id, area, 'otra.pdf', 'x')).estado).toBe(422);
  });
});

describe('abrir una evidencia deja el rastro (RF-46)', () => {
  const accesos = (evidenciaId: string) =>
    prisma().accesoEvidencia.findMany({ where: { evidenciaId } });

  it('el área y la auditoría descargan el archivo y cada apertura queda registrada', async () => {
    const hallazgo = await hallazgoEnCurso();
    const contenido = Buffer.from('%PDF-1.4 contenido de la evidencia');
    await subir(hallazgo.id, area, 'Evidencia Final.pdf', contenido);
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    const ruta = `/api/v1/evidencias/${evidencia?.id ?? ''}/abrir`;

    const delArea = await entorno.peticionCruda('GET', ruta, area);
    expect(delArea.estado).toBe(200);
    expect(delArea.cuerpo).toEqual(contenido);
    expect(String(delArea.cabeceras['content-disposition'])).toContain('attachment');
    expect((await entorno.peticionCruda('GET', ruta, jefatura)).estado).toBe(200);
    expect((await entorno.peticionCruda('GET', ruta, gerencia)).estado).toBe(200);

    const registros = await accesos(evidencia?.id ?? '');
    expect(registros).toHaveLength(3);
    const usuarios = await prisma().usuario.findMany({
      where: { id: { in: registros.map((r) => r.usuarioId) } },
      select: { nombreUsuario: true },
    });
    expect(usuarios.map((u) => u.nombreUsuario).sort()).toEqual(['crios', 'gerencia', 'pvega']);

    // El mismo archivo por la ruta de archivos también cuenta como apertura.
    expect(
      (
        await entorno.peticionCruda(
          'GET',
          `/api/v1/archivos/${evidencia?.archivoId ?? ''}`,
          auditor,
        )
      ).estado,
    ).toBe(200);
    expect(await accesos(evidencia?.id ?? '')).toHaveLength(4);
  });

  it('quien no ve el hallazgo no la abre, y no deja rastro', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'privada.pdf', 'x');
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    const ruta = `/api/v1/evidencias/${evidencia?.id ?? ''}/abrir`;
    for (const conexion of [otraArea, admin]) {
      expect((await entorno.peticionCruda('GET', ruta, conexion)).estado).toBe(404);
    }
    expect(await accesos(evidencia?.id ?? '')).toHaveLength(0);
  });

  it('un enlace de SharePoint redirige a su dirección y también deja el rastro', async () => {
    const hallazgo = await hallazgoEnCurso();
    const url = 'https://horizonte.sharepoint.com/sites/tesoreria/matriz.xlsx';
    await entorno.peticion('POST', `${BASE}/${hallazgo.id}/evidencias`, area, {
      nombre: 'Matriz',
      url,
    });
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    const respuesta = await entorno.peticionCruda(
      'GET',
      `/api/v1/evidencias/${evidencia?.id ?? ''}/abrir`,
      auditor,
    );
    expect(respuesta.estado).toBe(302);
    expect(respuesta.cabeceras.location).toBe(url);
    expect(await accesos(evidencia?.id ?? '')).toHaveLength(1);
  });

  it('la ruta de archivos sigue sin entregar evidencias que no corresponden y existe en disco', async () => {
    expect(
      (
        await entorno.peticionCruda(
          'GET',
          '/api/v1/archivos/00000000-0000-4000-8000-000000000009',
          auditor,
        )
      ).estado,
    ).toBe(404);
    expect(existsSync(raiz)).toBe(true);
  });
});

describe('bitácora y accesos del panel de detalle (RF-52)', () => {
  const accesos = async (id: string, conexion: Conexion) => {
    const { estado, cuerpo } = await entorno.peticion(
      'GET',
      `${BASE}/${id}/accesos-evidencias`,
      conexion,
    );
    return {
      estado,
      datos: cuerpo.datos as {
        evidencia: { nombre: string; version: number };
        usuario: string;
        ocurridoEn: string;
      }[],
    };
  };

  it('la bitácora trae el detalle de cada movimiento, solo con valores simples', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'politica.pdf', 'uno');
    const { cuerpo } = await entorno.peticion('GET', `${BASE}/${hallazgo.id}`, auditor);
    const eventos = (
      cuerpo.datos as { eventos: { tipo: string; datos: Record<string, unknown> }[] }
    ).eventos;
    expect(eventos.find((e) => e.tipo === 'evidencia_subida')?.datos).toEqual({
      nombre: 'politica.pdf',
      version: 1,
    });
    for (const evento of eventos) {
      for (const valor of Object.values(evento.datos)) {
        expect(['string', 'number', 'boolean', 'object']).toContain(typeof valor);
        if (typeof valor === 'object') expect(valor).toBeNull();
      }
    }
  });

  it('el equipo de auditoría ve quién abrió cada evidencia, de la más reciente a la más antigua', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'contrato.pdf', 'contenido');
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    const abrir = (conexion: Conexion) =>
      entorno.peticionCruda('GET', `/api/v1/evidencias/${evidencia?.id ?? ''}/abrir`, conexion);
    await abrir(area);
    reloj.avanzarSegundos(30);
    await abrir(jefatura);

    const { estado, datos } = await accesos(hallazgo.id, auditor);
    expect(estado).toBe(200);
    expect(datos.map((a) => a.usuario)).toEqual(['Paola Vega', expect.any(String) as string]);
    expect(datos[0]).toMatchObject({ evidencia: { nombre: 'contrato.pdf', version: 1 } });
    expect(new Date(datos[0]?.ocurridoEn ?? '').getTime()).toBeGreaterThanOrEqual(
      new Date(datos[1]?.ocurridoEn ?? '').getTime(),
    );
    expect((await accesos(hallazgo.id, jefatura)).datos).toHaveLength(2);
  });

  it('el rastro sobrevive a quitar la evidencia', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'borrador.pdf', 'x');
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    await entorno.peticionCruda('GET', `/api/v1/evidencias/${evidencia?.id ?? ''}/abrir`, auditor);
    await entorno.peticion('DELETE', `/api/v1/evidencias/${evidencia?.id ?? ''}`, area);
    expect((await accesos(hallazgo.id, auditor)).datos).toHaveLength(1);
  });

  it('el área y la Gerencia ven una lista vacía, y quien no ve el hallazgo, nada', async () => {
    const hallazgo = await hallazgoEnCurso();
    await subir(hallazgo.id, area, 'a.pdf', 'x');
    const [evidencia] = (await detalle(hallazgo.id)).entregable.evidencias;
    await entorno.peticionCruda('GET', `/api/v1/evidencias/${evidencia?.id ?? ''}/abrir`, auditor);
    for (const conexion of [area, gerencia]) {
      expect(await accesos(hallazgo.id, conexion)).toEqual({ estado: 200, datos: [] });
    }
    expect((await accesos(hallazgo.id, otraArea)).estado).toBe(404);
    expect((await accesos(hallazgo.id, admin)).estado).toBe(403);
  });
});
