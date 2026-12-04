/* eslint-disable security/detect-non-literal-fs-filename -- la prueba inspecciona una carpeta temporal propia */
import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  esquemaRespuestaDetalleInforme,
  type RespuestaDetalleInforme,
  type RespuestaPapelTrabajo,
} from '@sigaud/shared';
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

const BASE = '/api/v1/informes';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let raiz: string;
let auditor: Conexion;
let otroAuditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let auditado: Conexion;
let admin: Conexion;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

async function configurarAlmacenamiento(valor: object): Promise<void> {
  await prisma().configuracionSistema.upsert({
    where: { clave: 'almacenamiento' },
    create: { clave: 'almacenamiento', valor },
    update: { valor },
  });
}

async function crear(conexion: Conexion, cuerpo: object = {}) {
  return entorno.peticion('POST', BASE, conexion, {
    asunto: 'Revisión de la gestión de cartera',
    origen: 'INF',
    ...cuerpo,
  });
}

async function crearId(conexion: Conexion, cuerpo: object = {}): Promise<string> {
  const { estado, cuerpo: respuesta } = await crear(conexion, cuerpo);
  expect(estado, JSON.stringify(respuesta)).toBe(201);
  return (respuesta.datos as { id: string }).id;
}

async function detalle(id: string, conexion: Conexion = auditor): Promise<RespuestaDetalleInforme> {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return esquemaRespuestaDetalleInforme.parse(cuerpo.datos);
}

const accion = (id: string, nombre: string, conexion: Conexion, cuerpo?: object) =>
  entorno.peticion('POST', `${BASE}/${id}/${nombre}`, conexion, cuerpo ?? {});

const subir = (id: string, conexion: Conexion, nombreArchivo: string, contenido: Buffer | string) =>
  entorno.peticionCruda(
    'POST',
    `${BASE}/${id}/papeles-trabajo`,
    conexion,
    cuerpoMultipart([
      { campo: 'archivo', nombreArchivo, contenido: conFirmaValida(nombreArchivo, contenido) },
    ]),
  );

const reunion = (id: string, conexion: Conexion) =>
  entorno.peticion('PUT', `${BASE}/${id}/reunion-cierre`, conexion, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-2027-014',
    asistentes: 'Gerencia, Auditoría',
    respuestaEscrita: true,
  });

async function papelesDe(
  id: string,
  conexion: Conexion = auditor,
): Promise<RespuestaPapelTrabajo[]> {
  return (await detalle(id, conexion)).papelesTrabajo;
}

const sha256 = (contenido: Buffer | string) => createHash('sha256').update(contenido).digest('hex');

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  raiz = mkdtempSync(path.join(tmpdir(), 'sigaud-nas-'));
  await configurarAlmacenamiento({ raiz });
  auditor = await entorno.ingresar('amolina');
  otroAuditor = await entorno.ingresar('rparedes');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  auditado = await entorno.ingresar('crios');
  admin = await entorno.ingresar('admin');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
  rmSync(raiz, { recursive: true, force: true });
});

describe('registro del informe (RF-30)', () => {
  it('genera el código con el patrón del origen, crea las carpetas y deja al auditor como dueño', async () => {
    const id = await crearId(auditor);
    const informe = await detalle(id);
    expect(informe).toMatchObject({
      codigo: 'INF2027-1',
      estado: 'borrador',
      origen: 'INF',
      dueno: { nombre: expect.any(String) as string },
      carpetaNas: '2027/INF2027-1',
    });
    for (const carpeta of ['01_Informe firmado', '02_Papeles de trabajo', '03_Evidencias']) {
      expect(existsSync(path.join(raiz, '2027', 'INF2027-1', carpeta)), carpeta).toBe(true);
    }
    expect(informe.acciones).toMatchObject({
      editar: true,
      eliminar: true,
      enviarRevision: true,
      emitir: false,
    });
  });

  it('numera por separado cada origen y cada año', async () => {
    const segundo = await detalle(await crearId(auditor));
    const interno = await detalle(await crearId(otroAuditor, { origen: 'INT' }));
    expect(segundo.codigo).toBe('INF2027-2');
    expect(interno.codigo).toBe('INT2027-1');
  });

  it('acepta un código escrito a mano y rechaza repetirlo', async () => {
    expect((await crear(auditor, { codigo: 'INF-ESPECIAL-1' })).estado).toBe(201);
    const repetido = await crear(auditor, { codigo: 'INF-ESPECIAL-1' });
    expect(repetido.estado).toBe(400);
    expect(repetido.cuerpo.error.campos).toMatchObject({ codigo: 'DUPLICADO' });
  });

  it('rechaza una actividad que no existe y datos incompletos', async () => {
    const inexistente = await crear(auditor, {
      actividadId: '00000000-0000-4000-8000-000000000001',
    });
    expect(inexistente.cuerpo.error.campos).toMatchObject({ actividadId: 'NO_EXISTE' });
    expect((await crear(auditor, { asunto: '' })).estado).toBe(400);
    expect((await crear(auditor, { origen: 'XYZ' })).estado).toBe(400);
  });

  it('solo el dueño edita el borrador (Q-10); los demás roles no pueden registrar', async () => {
    const id = await crearId(auditor);
    const informe = await detalle(id);
    const cambiar = (conexion: Conexion) =>
      entorno.peticion('PATCH', `${BASE}/${id}`, conexion, {
        asunto: 'Asunto corregido',
        version: informe.version,
      });
    const ajeno = await cambiar(otroAuditor);
    expect([ajeno.estado, codigo(ajeno.cuerpo)]).toEqual([403, 'PROHIBIDO']);
    expect((await cambiar(jefatura)).estado).toBe(403);
    expect((await cambiar(auditor)).estado).toBe(204);
    expect((await detalle(id)).asunto).toBe('Asunto corregido');
    expect((await crear(gerencia)).estado).toBe(403);
    expect((await crear(admin)).estado).toBe(403);
  });

  it('la edición con una versión vieja responde CONFLICTO_VERSION', async () => {
    const id = await crearId(auditor);
    const { version } = await detalle(id);
    const enviar = () =>
      entorno.peticion('PATCH', `${BASE}/${id}`, auditor, { asunto: 'Nuevo asunto', version });
    expect((await enviar()).estado).toBe(204);
    const segunda = await enviar();
    expect([segunda.estado, codigo(segunda.cuerpo)]).toEqual([409, 'CONFLICTO_VERSION']);
  });

  it('eliminar un borrador exige el motivo, lo elimina con sus hallazgos y lo registra', async () => {
    const id = await crearId(auditor);
    const cargo = await prisma().cargo.findFirstOrThrow();
    const hallazgo = await prisma().hallazgo.create({
      data: {
        codigo: `H-PRUEBA-${id.slice(0, 6)}`,
        informeId: id,
        origen: 'INF',
        titulo: 'Hallazgo de prueba',
        riesgo: 'medio',
        cargoId: cargo.id,
        nombreLevantadoPor: 'Andrés Molina',
      },
    });
    const sinMotivo = await entorno.peticion('DELETE', `${BASE}/${id}`, auditor, {});
    expect(sinMotivo.estado).toBe(400);
    const ajeno = await entorno.peticion('DELETE', `${BASE}/${id}`, otroAuditor, { motivo: 'x' });
    expect(ajeno.estado).toBe(403);
    const eliminado = await entorno.peticion('DELETE', `${BASE}/${id}`, auditor, {
      motivo: 'Se registró por error',
    });
    expect(eliminado.estado).toBe(204);
    expect((await entorno.peticion('GET', `${BASE}/${id}`, auditor)).estado).toBe(404);
    expect(
      (await prisma().hallazgo.findUniqueOrThrow({ where: { id: hallazgo.id } })).eliminadoEn,
    ).not.toBeNull();
    const rastro = await prisma().bitacora.findFirst({
      where: { accion: 'informe.eliminado', entidadId: id },
    });
    expect(rastro?.despues).toMatchObject({ motivo: 'Se registró por error' });
  });
});

describe('papeles de trabajo (RF-32, RF-46)', () => {
  it('guarda el archivo en el NAS con su huella SHA-256 y sin pisar uno del mismo nombre', async () => {
    const id = await crearId(auditor);
    const contenido = Buffer.from('PKPapel de trabajo: conciliación de cartera');
    const primero = await subir(id, auditor, 'conciliacion.xlsx', contenido);
    expect(primero.estado).toBe(201);
    const segundo = await subir(id, auditor, 'conciliacion.xlsx', 'Otra versión del papel');
    expect(segundo.estado).toBe(201);

    const papeles = await papelesDe(id);
    expect(papeles.map((p) => p.nombre)).toEqual(['conciliacion.xlsx', 'conciliacion (2).xlsx']);
    expect(papeles[0]).toMatchObject({
      tipo: 'nas',
      sha256: sha256(contenido),
      tamanoBytes: contenido.length,
      revisado: false,
      subidoPor: expect.any(String) as string,
    });
    const informe = await detalle(id);
    const enDisco = path.join(raiz, informe.carpetaNas ?? '', '02_Papeles de trabajo');
    expect(readdirSync(enDisco).sort()).toEqual(['conciliacion (2).xlsx', 'conciliacion.xlsx']);
    expect(readFileSync(path.join(enDisco, 'conciliacion.xlsx'))).toEqual(contenido);
  });

  it('rechaza un archivo cuyo contenido no es lo que dice su extensión, sin dejar nada en el disco (08 §5)', async () => {
    const id = await crearId(auditor);
    const informe = await detalle(id);
    const carpeta = path.join(raiz, informe.carpetaNas ?? '', '02_Papeles de trabajo');
    const casos: [string, Buffer][] = [
      // Un programa de Windows y un script web renombrados a documentos.
      ['factura.pdf', Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00])],
      ['balance.xlsx', Buffer.from('<html><script>alert(1)</script></html>')],
      ['foto.png', Buffer.from('%PDF-1.4 esto no es una imagen')],
      ['vacio.pdf', Buffer.alloc(0)],
    ];
    for (const [nombre, contenido] of casos) {
      // Se arma el envío a mano: el ayudante `subir` completaría la firma que falta.
      const respuesta = await entorno.peticionCruda(
        'POST',
        `${BASE}/${id}/papeles-trabajo`,
        auditor,
        cuerpoMultipart([{ campo: 'archivo', nombreArchivo: nombre, contenido }]),
      );
      expect(respuesta.estado, nombre).toBe(422);
      expect(
        (JSON.parse(respuesta.cuerpo.toString()) as CuerpoRespuesta).error.codigo,
        nombre,
      ).toBe('CONTENIDO_NO_COINCIDE');
    }
    expect(await papelesDe(id)).toEqual([]);
    expect(readdirSync(carpeta)).toEqual([]);
  });

  it('rechaza un tipo de archivo no permitido sin dejar nada en el disco', async () => {
    const id = await crearId(auditor);
    const rechazado = await subir(id, auditor, 'instalador.exe', 'MZ...');
    expect(rechazado.estado).toBe(422);
    expect((JSON.parse(rechazado.cuerpo.toString()) as CuerpoRespuesta).error.codigo).toBe(
      'TIPO_ARCHIVO_NO_PERMITIDO',
    );
    expect(await papelesDe(id)).toEqual([]);
    const informe = await detalle(id);
    expect(readdirSync(path.join(raiz, informe.carpetaNas ?? '', '02_Papeles de trabajo'))).toEqual(
      [],
    );
  });

  it('rechaza un archivo que supera el tamaño máximo y borra lo que alcanzó a escribir', async () => {
    await configurarAlmacenamiento({ raiz, tamanoMaximoMb: 0.001 });
    try {
      const id = await crearId(auditor);
      const rechazado = await subir(id, auditor, 'grande.pdf', Buffer.alloc(5000, 1));
      expect(rechazado.estado).toBe(422);
      expect((JSON.parse(rechazado.cuerpo.toString()) as CuerpoRespuesta).error.codigo).toBe(
        'ARCHIVO_MUY_GRANDE',
      );
      const informe = await detalle(id);
      expect(
        readdirSync(path.join(raiz, informe.carpetaNas ?? '', '02_Papeles de trabajo')),
      ).toEqual([]);
      expect(await prisma().archivo.count({ where: { nombreOriginal: 'grande.pdf' } })).toBe(0);
    } finally {
      await configurarAlmacenamiento({ raiz });
    }
  });

  it('el nombre del archivo no puede sacarlo de su carpeta', async () => {
    const id = await crearId(auditor);
    expect((await subir(id, auditor, '..\\..\\..\\fuga.pdf', 'contenido')).estado).toBe(201);
    expect((await papelesDe(id)).map((p) => p.nombre)).toEqual(['fuga.pdf']);
    expect(existsSync(path.join(raiz, 'fuga.pdf'))).toBe(false);
  });

  it('sin la carpeta de archivos configurada, avisa en lugar de fallar', async () => {
    await prisma().configuracionSistema.delete({ where: { clave: 'almacenamiento' } });
    try {
      const id = await crearId(auditor);
      expect((await detalle(id)).carpetaNas).toBeNull();
      const respuesta = await subir(id, auditor, 'a.pdf', 'x');
      expect(respuesta.estado).toBe(422);
      expect((JSON.parse(respuesta.cuerpo.toString()) as CuerpoRespuesta).error.codigo).toBe(
        'ALMACENAMIENTO_NO_DISPONIBLE',
      );
    } finally {
      await configurarAlmacenamiento({ raiz });
    }
  });

  it('si el disco falla, la respuesta no revela rutas del servidor (SEC-07)', async () => {
    // La «carpeta raíz» es un archivo: crear carpetas debajo falla con un error del sistema que trae la ruta.
    const bloqueo = path.join(raiz, 'no-es-una-carpeta');
    writeFileSync(bloqueo, 'x');
    const id = await crearId(auditor);
    await configurarAlmacenamiento({ raiz: bloqueo });
    try {
      const respuesta = await subir(id, auditor, 'a.pdf', 'x');
      expect(respuesta.estado).toBe(422);
      const texto = respuesta.cuerpo.toString();
      expect((JSON.parse(texto) as CuerpoRespuesta).error.codigo).toBe(
        'ALMACENAMIENTO_NO_DISPONIBLE',
      );
      expect(texto).not.toContain(raiz);
      expect(texto).not.toContain('ENOTDIR');
      expect(texto).not.toContain('no-es-una-carpeta');
    } finally {
      await configurarAlmacenamiento({ raiz });
    }
  });

  it('registra enlaces de SharePoint y rechaza otros dominios', async () => {
    const id = await crearId(auditor);
    const valido = await entorno.peticion('POST', `${BASE}/${id}/papeles-trabajo`, auditor, {
      nombre: 'Muestra de créditos',
      url: 'https://horizonte.sharepoint.com/sites/auditoria/muestra.xlsx',
    });
    expect(valido.estado).toBe(201);
    const ajeno = await entorno.peticion('POST', `${BASE}/${id}/papeles-trabajo`, auditor, {
      nombre: 'Archivo externo',
      url: 'https://sitio-malicioso.example.com/archivo.xlsx',
    });
    expect([ajeno.estado, codigo(ajeno.cuerpo)]).toEqual([422, 'DOMINIO_URL_NO_PERMITIDO']);
    const inseguro = await entorno.peticion('POST', `${BASE}/${id}/papeles-trabajo`, auditor, {
      nombre: 'Sin cifrado',
      url: 'http://horizonte.sharepoint.com/archivo.xlsx',
    });
    expect(inseguro.estado).toBe(400);
    expect(await papelesDe(id)).toMatchObject([
      { tipo: 'sharepoint', url: 'https://horizonte.sharepoint.com/sites/auditoria/muestra.xlsx' },
    ]);
  });

  it('el dueño o la Jefatura cargan papeles; otro auditor y los demás roles, no', async () => {
    const id = await crearId(auditor);
    expect((await subir(id, otroAuditor, 'a.pdf', 'x')).estado).toBe(403);
    expect((await subir(id, gerencia, 'a.pdf', 'x')).estado).toBe(403);
    expect((await subir(id, jefatura, 'jefatura.pdf', 'x')).estado).toBe(201);
  });

  it('la Jefatura da el visto bueno y un papel revisado no se quita', async () => {
    const id = await crearId(auditor);
    await subir(id, auditor, 'revisable.pdf', 'x');
    await subir(id, auditor, 'quitable.pdf', 'y');
    const [revisable, quitable] = await papelesDe(id);

    const delAuditor = await entorno.peticion(
      'POST',
      `/api/v1/papeles-trabajo/${revisable?.id ?? ''}/revisar`,
      auditor,
    );
    expect(delAuditor.estado).toBe(403);
    expect(
      (
        await entorno.peticion(
          'POST',
          `/api/v1/papeles-trabajo/${revisable?.id ?? ''}/revisar`,
          jefatura,
        )
      ).estado,
    ).toBe(204);

    const quitar = (papel: RespuestaPapelTrabajo | undefined) =>
      entorno.peticion('DELETE', `/api/v1/papeles-trabajo/${papel?.id ?? ''}`, auditor);
    const rechazado = await quitar(revisable);
    expect([rechazado.estado, codigo(rechazado.cuerpo)]).toEqual([422, 'PAPEL_YA_REVISADO']);
    expect((await quitar(quitable)).estado).toBe(204);

    const restantes = await papelesDe(id);
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ nombre: 'revisable.pdf', revisado: true });
  });

  it('nadie da el visto bueno al papel que subió, salvo en los informes de la Jefatura (SoD-5)', async () => {
    const propio = await crearId(jefatura, { origen: 'INT' });
    await subir(propio, jefatura, 'propio.pdf', 'x');
    const [papelPropio] = await papelesDe(propio, jefatura);
    expect(
      (
        await entorno.peticion(
          'POST',
          `/api/v1/papeles-trabajo/${papelPropio?.id ?? ''}/revisar`,
          jefatura,
        )
      ).estado,
    ).toBe(204);

    const ajeno = await crearId(auditor);
    await subir(ajeno, jefatura, 'subido-por-jefatura.pdf', 'x');
    const [papelAjeno] = await papelesDe(ajeno);
    const rechazo = await entorno.peticion(
      'POST',
      `/api/v1/papeles-trabajo/${papelAjeno?.id ?? ''}/revisar`,
      jefatura,
    );
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([403, 'VIOLACION_SEGREGACION']);
  });
});

describe('revisión y emisión controlada (F-04, RF-34, CA-04.1)', () => {
  /** Informe de un Auditor listo para pasar a revisión: un papel y la reunión de cierre pendientes. */
  async function informeEnRevision(): Promise<string> {
    const id = await crearId(auditor);
    await subir(id, auditor, 'papel.pdf', 'contenido');
    expect((await accion(id, 'enviar-revision', auditor)).estado).toBe(204);
    return id;
  }

  it('el informe de un Auditor pasa por revisión y no se emite desde borrador', async () => {
    const id = await crearId(auditor);
    const desdeBorrador = await accion(id, 'emitir', jefatura);
    expect([desdeBorrador.estado, codigo(desdeBorrador.cuerpo)]).toEqual([
      409,
      'TRANSICION_INVALIDA',
    ]);
    expect((await accion(id, 'enviar-revision', auditor)).estado).toBe(204);
    expect((await detalle(id)).estado).toBe('en_revision');
    expect((await accion(id, 'enviar-revision', auditor)).estado).toBe(409);
  });

  it('solo el dueño envía a revisión y solo un Auditor puede (Jefatura no pasa por revisión)', async () => {
    const id = await crearId(auditor);
    expect((await accion(id, 'enviar-revision', otroAuditor)).estado).toBe(403);
    expect((await accion(id, 'enviar-revision', jefatura)).estado).toBe(403);
    const propio = await crearId(jefatura, { origen: 'INT' });
    expect((await accion(propio, 'enviar-revision', jefatura)).estado).toBe(403);
  });

  it('el dueño retira el envío mientras está en revisión', async () => {
    const id = await informeEnRevision();
    expect((await accion(id, 'retirar', otroAuditor)).estado).toBe(403);
    expect((await accion(id, 'retirar', auditor)).estado).toBe(204);
    expect((await detalle(id)).estado).toBe('borrador');
    expect(
      await prisma().mensajeSalida.count({
        where: { asunto: { contains: 'retirado de revisión' } },
      }),
    ).toBeGreaterThanOrEqual(1);
    expect((await accion(id, 'retirar', auditor)).estado).toBe(409);
  });

  it('la Jefatura devuelve con una observación y el auditor corrige y vuelve a enviar', async () => {
    const id = await informeEnRevision();
    expect((await accion(id, 'devolver', jefatura, {})).estado).toBe(400);
    expect((await accion(id, 'devolver', auditor, { nota: 'Falta el acta' })).estado).toBe(403);
    expect((await accion(id, 'devolver', jefatura, { nota: 'Falta el acta' })).estado).toBe(204);
    const devuelto = await detalle(id);
    expect(devuelto).toMatchObject({ estado: 'devuelto', notaDevolucion: 'Falta el acta' });
    expect(devuelto.acciones).toMatchObject({ editar: true, enviarRevision: true });
    // El auditor dueño recibe la observación; quien devolvió no se avisa a sí mismo.
    const aviso = await prisma().mensajeSalida.findFirst({
      where: {
        asunto: { contains: 'devuelto con observaciones' },
        html: { contains: 'Falta el acta' },
      },
      orderBy: { creadoEn: 'desc' },
    });
    expect(aviso?.destinatarios).toHaveLength(1);
    expect(aviso?.destinatarios[0]).toContain('@');
    expect((await accion(id, 'enviar-revision', auditor)).estado).toBe(204);
  });

  it('con papeles sin visto bueno y sin reunión de cierre no se emite y lista lo que falta', async () => {
    const id = await informeEnRevision();
    const rechazo = await accion(id, 'emitir', jefatura);
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([422, 'INFORME_NO_LISTO']);
    expect(rechazo.cuerpo.error.detalles).toEqual({ faltantes: ['papeles', 'reunion_cierre'] });
    expect((await detalle(id)).preparacion).toEqual({
      papelesRevisados: 0,
      papelesTotal: 1,
      reunionCierre: false,
      listo: false,
      faltantes: ['papeles', 'reunion_cierre'],
    });
    expect(
      (await entorno.peticion('GET', `${BASE}/${id}/preparacion`, jefatura)).cuerpo.datos,
    ).toMatchObject({ listo: false });
  });

  it('solo el dueño registra la reunión de cierre y no después de emitir', async () => {
    const id = await informeEnRevision();
    expect((await reunion(id, otroAuditor)).estado).toBe(403);
    expect((await reunion(id, auditor)).estado).toBe(204);
    expect((await detalle(id)).reunionCierre).toEqual({
      realizadaEl: '2027-03-09',
      numeroActa: 'ACTA-2027-014',
      asistentes: 'Gerencia, Auditoría',
      respuestaEscrita: true,
    });
    const invalida = await entorno.peticion('PUT', `${BASE}/${id}/reunion-cierre`, auditor, {
      realizadaEl: 'ayer',
      numeroActa: '',
      respuestaEscrita: true,
    });
    expect(invalida.estado).toBe(400);
  });

  async function informeListo(): Promise<string> {
    const id = await informeEnRevision();
    const [papel] = await papelesDe(id);
    await entorno.peticion('POST', `/api/v1/papeles-trabajo/${papel?.id ?? ''}/revisar`, jefatura);
    await reunion(id, auditor);
    return id;
  }

  it('con todo completo se emite: distribuye a Gerencia y al órgano, y deja el rastro (CA-04.2)', async () => {
    const id = await informeListo();
    const cargo = await prisma().cargo.findFirstOrThrow();
    await prisma().hallazgo.create({
      data: {
        codigo: `H-EMISION-${id.slice(0, 6)}`,
        informeId: id,
        origen: 'INF',
        titulo: 'Hallazgo del informe a emitir',
        riesgo: 'alto',
        cargoId: cargo.id,
        nombreLevantadoPor: 'Andrés Molina',
      },
    });
    expect((await accion(id, 'emitir', auditor)).estado).toBe(403);
    expect((await accion(id, 'emitir', jefatura)).estado).toBe(204);

    const emitido = await detalle(id);
    expect(emitido).toMatchObject({ estado: 'emitido', emitidoEn: expect.any(String) as string });
    expect(emitido.distribuciones.map((d) => d.destinatario).sort()).toEqual([
      'gerencia',
      'organo_aprobador',
    ]);
    expect(await prisma().encuesta.count({ where: { informeId: id, cargoId: cargo.id } })).toBe(1);
    expect(
      await prisma().bitacora.count({ where: { accion: 'informe.emitido', entidadId: id } }),
    ).toBe(1);
    // El expediente se cierra: ya no se editan papeles ni reunión.
    expect((await subir(id, auditor, 'tarde.pdf', 'x')).estado).toBe(409);
    expect((await reunion(id, auditor)).estado).toBe(409);
    expect((await accion(id, 'emitir', jefatura)).estado).toBe(409);
  });

  it('el informe de la Jefatura se emite desde borrador, sin revisión, cumpliendo los mismos requisitos', async () => {
    const id = await crearId(jefatura, { origen: 'INT' });
    const sinListo = await accion(id, 'emitir', jefatura);
    expect([sinListo.estado, codigo(sinListo.cuerpo)]).toEqual([422, 'INFORME_NO_LISTO']);
    await subir(id, jefatura, 'papel-jefatura.pdf', 'x');
    const [papel] = await papelesDe(id, jefatura);
    await entorno.peticion('POST', `/api/v1/papeles-trabajo/${papel?.id ?? ''}/revisar`, jefatura);
    expect((await reunion(id, jefatura)).estado).toBe(204);
    expect((await accion(id, 'emitir', jefatura)).estado).toBe(204);
    expect((await detalle(id, jefatura)).estado).toBe('emitido');
  });

  it('la emisión se revierte si ningún responsable actuó y vuelve a borrador', async () => {
    const id = await informeListo();
    await accion(id, 'emitir', jefatura);
    expect((await accion(id, 'revertir-emision', jefatura, {})).estado).toBe(400);
    expect((await accion(id, 'revertir-emision', auditor, { motivo: 'x' })).estado).toBe(403);
    expect(
      (await accion(id, 'revertir-emision', jefatura, { motivo: 'Faltaba un anexo' })).estado,
    ).toBe(204);
    const revertido = await detalle(id);
    expect(revertido).toMatchObject({ estado: 'borrador', emitidoEn: null, distribuciones: [] });
    // Las áreas, la Gerencia y el órgano aprobador se enteran de que se retiró y por qué.
    const avisos = await prisma().mensajeSalida.findMany({
      where: {
        asunto: { contains: 'se revirtió su emisión' },
        html: { contains: 'Faltaba un anexo' },
      },
    });
    expect(avisos.length).toBeGreaterThanOrEqual(1);
    const rastro = await prisma().bitacora.findFirst({
      where: { accion: 'informe.emision_revertida', entidadId: id },
    });
    expect(rastro?.despues).toMatchObject({ motivo: 'Faltaba un anexo' });
  });

  it('con actividad de un responsable no se revierte la emisión (CA-04.3)', async () => {
    const id = await informeListo();
    await accion(id, 'emitir', jefatura);
    const cargo = await prisma().cargo.findFirstOrThrow();
    await prisma().hallazgo.create({
      data: {
        codigo: `H-ACTIVO-${id.slice(0, 6)}`,
        informeId: id,
        origen: 'INF',
        titulo: 'Hallazgo con plan enviado',
        riesgo: 'medio',
        cargoId: cargo.id,
        nombreLevantadoPor: 'Andrés Molina',
        estado: 'plan_por_aprobar_auditor',
      },
    });
    const rechazo = await accion(id, 'revertir-emision', jefatura, { motivo: 'Intento' });
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([422, 'INFORME_CON_ACTIVIDAD']);
    expect((await detalle(id)).estado).toBe('emitido');
  });
});

describe('alcance y descarga de archivos (SoD-2, 03 §7)', () => {
  it('el equipo de auditoría descarga el papel con su nombre, su contenido y el rastro', async () => {
    const id = await crearId(auditor);
    const contenido = Buffer.from('%PDF-1.4 contenido del papel');
    await subir(id, auditor, 'Conciliación 2027.pdf', contenido);
    const [papel] = await papelesDe(id);
    const respuesta = await entorno.peticionCruda(
      'GET',
      `/api/v1/archivos/${papel?.archivoId ?? ''}`,
      jefatura,
    );
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cuerpo).toEqual(contenido);
    expect(String(respuesta.cabeceras['content-type'])).toContain('application/pdf');
    expect(String(respuesta.cabeceras['content-disposition'])).toContain('attachment');
    expect(String(respuesta.cabeceras['content-disposition'])).toContain(
      encodeURIComponent('Conciliación 2027.pdf'),
    );
    expect(
      await prisma().bitacora.count({
        where: { accion: 'papel_trabajo.descargado', entidadId: papel?.id ?? '' },
      }),
    ).toBe(1);
  });

  it('Gerencia, el auditado y el Administrador no descargan papeles de trabajo', async () => {
    const id = await crearId(auditor);
    await subir(id, auditor, 'interno.pdf', 'x');
    const [papel] = await papelesDe(id);
    for (const conexion of [gerencia, auditado, admin]) {
      const respuesta = await entorno.peticionCruda(
        'GET',
        `/api/v1/archivos/${papel?.archivoId ?? ''}`,
        conexion,
      );
      expect(respuesta.estado).toBe(404);
    }
    expect(
      (await entorno.peticion('GET', `/api/v1/archivos/${papel?.archivoId ?? ''}`, gerencia))
        .estado,
    ).toBe(404);
  });

  it('Gerencia ve el informe emitido pero no sus papeles; el borrador no lo ve (Q-11)', async () => {
    const id = await crearId(auditor);
    await subir(id, auditor, 'papel.pdf', 'x');
    expect((await entorno.peticion('GET', `${BASE}/${id}`, gerencia)).estado).toBe(404);
    await accion(id, 'enviar-revision', auditor);
    const [papel] = await papelesDe(id);
    await entorno.peticion('POST', `/api/v1/papeles-trabajo/${papel?.id ?? ''}/revisar`, jefatura);
    await reunion(id, auditor);
    await accion(id, 'emitir', jefatura);
    const visto = await detalle(id, gerencia);
    expect(visto.estado).toBe('emitido');
    expect(visto.papelesTrabajo).toEqual([]);
    expect(visto.acciones).toMatchObject({ editar: false, emitir: false, subirPapeles: false });
    expect(
      (await entorno.peticion('GET', `${BASE}/${id}/papeles-trabajo`, gerencia)).cuerpo.datos,
    ).toEqual([]);
  });

  it('un archivo inexistente responde 404 y sin sesión, 401', async () => {
    expect(
      (
        await entorno.peticionCruda(
          'GET',
          '/api/v1/archivos/00000000-0000-4000-8000-000000000002',
          auditor,
        )
      ).estado,
    ).toBe(404);
    expect(
      (
        await entorno.peticionCruda(
          'GET',
          '/api/v1/archivos/00000000-0000-4000-8000-000000000002',
          { cookie: undefined, tokenCsrf: undefined },
        )
      ).estado,
    ).toBe(401);
  });
});

describe('acuse de recibo y encuesta de satisfacción (RF-35)', () => {
  /** Informe emitido con un hallazgo en el área de la que `crios` es titular. */
  async function informeEmitidoParaElArea(): Promise<{ id: string; cargoId: string }> {
    const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
    const titular = await prisma().titularCargo.findFirstOrThrow({
      where: { usuarioId: usuario.id, hasta: null },
    });
    const id = await crearId(auditor);
    await subir(id, auditor, 'papel.pdf', 'x');
    await accion(id, 'enviar-revision', auditor);
    const [papel] = await papelesDe(id);
    await entorno.peticion('POST', `/api/v1/papeles-trabajo/${papel?.id ?? ''}/revisar`, jefatura);
    await reunion(id, auditor);
    await prisma().hallazgo.create({
      data: {
        codigo: `H-ENC-${id.slice(0, 6)}`,
        informeId: id,
        origen: 'INF',
        titulo: 'Hallazgo del área',
        riesgo: 'medio',
        cargoId: titular.cargoId,
        nombreLevantadoPor: 'Andrés Molina',
      },
    });
    expect((await accion(id, 'emitir', jefatura)).estado).toBe(204);
    return { id, cargoId: titular.cargoId };
  }

  const responder = (encuestaId: string, conexion: Conexion, cuerpo: object) =>
    entorno.peticion('POST', `/api/v1/encuestas/${encuestaId}/responder`, conexion, cuerpo);
  const respuestasValidas = { claridad: 5, utilidad: 4, conducta: 5, comentario: 'Muy clara' };

  it('Gerencia y el órgano aprobador confirman la recepción, cada uno en lo suyo', async () => {
    const { id } = await informeEmitidoParaElArea();
    const antes = await detalle(id, gerencia);
    expect(antes.acciones.darAcuse).toBe(true);

    expect((await accion(id, 'acuse', gerencia)).estado).toBe(204);
    expect((await accion(id, 'acuse', gerencia)).estado).toBe(204); // repetirlo no cambia nada
    const despues = await detalle(id, gerencia);
    expect(despues.acciones.darAcuse).toBe(false);
    const porDestinatario = Object.fromEntries(
      despues.distribuciones.map((d) => [d.destinatario, d.acuseEn]),
    );
    expect(porDestinatario.gerencia).not.toBeNull();
    expect(porDestinatario.organo_aprobador).toBeNull();
    expect(
      await prisma().bitacora.count({ where: { accion: 'informe.acuse_dado', entidadId: id } }),
    ).toBe(1);

    const consejo = await entorno.ingresar('consejo');
    expect((await accion(id, 'acuse', consejo)).estado).toBe(204);
    expect((await detalle(id, consejo)).distribuciones.every((d) => d.acuseEn !== null)).toBe(true);
  });

  it('el acuse no lo dan el equipo de auditoría ni el auditado, ni sobre un informe sin emitir', async () => {
    const { id } = await informeEmitidoParaElArea();
    for (const conexion of [auditor, jefatura, auditado, admin]) {
      expect((await accion(id, 'acuse', conexion)).estado).toBe(403);
    }
    const borrador = await crearId(auditor);
    expect((await accion(borrador, 'acuse', gerencia)).estado).toBe(404);
  });

  it('el auditado ve y responde la encuesta de su área, una sola vez', async () => {
    const { id } = await informeEmitidoParaElArea();
    const lista = await entorno.peticion('GET', `${BASE}/${id}/encuesta`, auditado);
    expect(lista.estado).toBe(200);
    const [encuesta] = lista.cuerpo.datos as { id: string; area: string; respondida: boolean }[];
    expect(encuesta).toMatchObject({ respondida: false, area: expect.any(String) as string });

    expect((await responder(encuesta?.id ?? '', auditado, { claridad: 7 })).estado).toBe(400);
    expect((await responder(encuesta?.id ?? '', auditado, respuestasValidas)).estado).toBe(204);
    const segunda = await responder(encuesta?.id ?? '', auditado, respuestasValidas);
    expect([segunda.estado, codigo(segunda.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
    expect(
      (
        (await entorno.peticion('GET', `${BASE}/${id}/encuesta`, auditado)).cuerpo.datos as {
          respondida: boolean;
        }[]
      )[0]?.respondida,
    ).toBe(true);
  });

  it('nadie más responde la encuesta de otra área, y el equipo de auditoría no la responde', async () => {
    const { id } = await informeEmitidoParaElArea();
    const [encuesta] = (await entorno.peticion('GET', `${BASE}/${id}/encuesta`, auditado)).cuerpo
      .datos as { id: string }[];
    for (const conexion of [auditor, jefatura, gerencia, admin]) {
      expect((await responder(encuesta?.id ?? '', conexion, respuestasValidas)).estado).toBe(403);
    }
    // Otro auditado, de otra área, la ve como si no existiera.
    const otro = await prisma().usuario.findFirst({
      where: { rolUsuario: { rol: { clave: 'auditado' } }, nombreUsuario: { not: 'crios' } },
    });
    if (otro) {
      const conexion = await entorno.ingresar(otro.nombreUsuario);
      expect((await responder(encuesta?.id ?? '', conexion, respuestasValidas)).estado).toBe(404);
    }
  });

  it('el equipo de auditoría ve el resultado agregado y anónimo', async () => {
    const { id } = await informeEmitidoParaElArea();
    const sinResponder = await detalle(id, jefatura);
    expect(sinResponder.encuesta).toEqual({
      total: 1,
      respondidas: 0,
      promedios: null,
      comentarios: [],
    });

    const [encuesta] = (await entorno.peticion('GET', `${BASE}/${id}/encuesta`, auditado)).cuerpo
      .datos as { id: string }[];
    await responder(encuesta?.id ?? '', auditado, respuestasValidas);
    const respondida = await detalle(id, auditor);
    expect(respondida.encuesta).toEqual({
      total: 1,
      respondidas: 1,
      promedios: { claridad: 5, utilidad: 4, conducta: 5 },
      comentarios: ['Muy clara'],
    });
    // Ni Gerencia ni el auditado ven los resultados; la bitácora no guarda calificaciones ni quién respondió.
    expect((await detalle(id, gerencia)).encuesta).toBeNull();
    const rastro = await prisma().bitacora.findFirst({
      where: { accion: 'encuesta.respondida', entidadId: encuesta?.id ?? '' },
    });
    expect(JSON.stringify(rastro?.despues)).not.toContain('Muy clara');
    expect(rastro?.actorId).toBeNull();
  });
});
