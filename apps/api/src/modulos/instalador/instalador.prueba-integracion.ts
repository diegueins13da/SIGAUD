/* eslint-disable security/detect-non-literal-fs-filename, security/detect-unsafe-regex -- la prueba trabaja con carpetas temporales propias y valida formatos con expresiones fijas */
import 'reflect-metadata';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { EntradaConexionBaseDatos, EventoProgreso } from '@sigaud/shared';
import pg from 'pg';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CifradoServicio } from '../../comun/cifrado.js';
import { cargarConfiguracion, resolverConfiguracion } from '../../configuracion/configuracion.js';
import { crearAplicacion } from '../../crear-aplicacion.js';
import type { CuerpoRespuesta } from '../../soporte-pruebas/entorno-http.js';
import { aplicarMigraciones, localizarDirectorioMigraciones } from './aplicador-migraciones.js';
import { ControlReinicio } from './control-reinicio.js';
import { EstadoInstalacion } from './estado-instalacion.js';
import { CONTEXTO_CIFRADO_SMTP, valorConfiguracionSmtp } from './opcional-instalacion.js';
import { comprobarRequisitos } from './requisitos.js';
import { generarToken } from './token-instalacion.servicio.js';

const { Client } = pg;

const URL_PUBLICA = 'https://auditoria.coac.test';
const CONTRASENA_ADMINISTRADOR = 'Cuenta-de-Prueba-Segura-2027';
const CONTRASENA_JEFATURA = 'Otra-Clave-Larga-Y-Segura-2027';
const rutaPrismaCli = fileURLToPath(
  new URL('../../../../../node_modules/prisma/build/index.js', import.meta.url),
);
const rutaRaizApi = fileURLToPath(new URL('../../..', import.meta.url));

const sufijo = randomBytes(5).toString('hex');
const conexion: EntradaConexionBaseDatos = {
  servidor: '127.0.0.1',
  puerto: 5433,
  baseDatos: `sigaud_inst_${sufijo}`,
  usuario: 'sigaud',
  contrasena: '',
  ssl: 'no',
};
const nombreRolPropietario = `sigaud_prop_${sufijo}`;
const nombreRolAplicacion = `sigaud_apl_${sufijo}`;

interface Respuesta {
  estado: number;
  cuerpo: CuerpoRespuesta;
}

/** Servidor SMTP mínimo para probar el envío sin depender de un servidor real. */
async function iniciarServidorSmtp(): Promise<{
  puerto: number;
  mensajes: string[];
  cerrar: () => Promise<void>;
}> {
  const mensajes: string[] = [];
  const servidor = net.createServer((socket) => {
    let enDatos = false;
    let pendiente = '';
    let cuerpoActual = '';
    socket.write('220 stub ESMTP\r\n');
    socket.on('data', (trozo) => {
      pendiente += trozo.toString('utf-8');
      const lineas = pendiente.split('\r\n');
      pendiente = lineas.pop() ?? '';
      for (const linea of lineas) {
        if (enDatos) {
          if (linea === '.') {
            enDatos = false;
            mensajes.push(cuerpoActual);
            cuerpoActual = '';
            socket.write('250 recibido\r\n');
          } else {
            cuerpoActual += `${linea}\n`;
          }
          continue;
        }
        const comando = linea.toUpperCase();
        if (comando.startsWith('EHLO') || comando.startsWith('HELO')) {
          socket.write('250-stub\r\n250 8BITMIME\r\n');
        } else if (comando.startsWith('DATA')) {
          enDatos = true;
          socket.write('354 adelante\r\n');
        } else if (comando.startsWith('QUIT')) {
          socket.end('221 adiós\r\n');
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });
  await new Promise<void>((resolver) => servidor.listen(0, '127.0.0.1', resolver));
  const direccion = servidor.address();
  if (direccion === null || typeof direccion === 'string') throw new Error('Sin puerto');
  return {
    puerto: direccion.port,
    mensajes,
    cerrar: () =>
      new Promise<void>((resolver) => {
        servidor.close(() => {
          resolver();
        });
      }),
  };
}

async function esperarProgreso(estado: EstadoInstalacion): Promise<EventoProgreso> {
  for (let intento = 0; intento < 600; intento++) {
    if (estado.ultimoProgreso?.terminado) return estado.ultimoProgreso;
    await new Promise((resolver) => setTimeout(resolver, 100));
  }
  throw new Error('La preparación de la base de datos no terminó a tiempo');
}

describe('Asistente de instalación (T-201)', () => {
  const directorioDatos = mkdtempSync(path.join(tmpdir(), 'sigaud-inst-'));
  const directorioNas = mkdtempSync(path.join(tmpdir(), 'sigaud-nas-'));
  let aplicacion: NestFastifyApplication;
  let aplicacionNormal: NestFastifyApplication | undefined;
  let estado: EstadoInstalacion;
  let token = '';
  let smtp: Awaited<ReturnType<typeof iniciarServidorSmtp>>;

  async function llamar(
    metodo: 'GET' | 'POST',
    url: string,
    cuerpo?: object,
    tokenUsado: string | null = token,
  ): Promise<Respuesta> {
    const respuesta = await aplicacion.inject({
      method: metodo,
      url,
      headers: {
        // El asistente se abre desde la dirección que tenga el servidor; el origen no se restringe.
        origin: 'http://servidor-nuevo:3000',
        ...(tokenUsado === null ? {} : { 'x-token-instalacion': tokenUsado }),
      },
      ...(cuerpo ? { payload: cuerpo } : {}),
    });
    return {
      estado: respuesta.statusCode,
      cuerpo: (respuesta.body ? JSON.parse(respuesta.body) : {}) as CuerpoRespuesta,
    };
  }

  async function conAdministracion<T>(
    accion: (cliente: pg.Client) => Promise<T>,
    baseDatos = 'postgres',
  ) {
    const cliente = new Client({
      host: conexion.servidor,
      port: conexion.puerto,
      user: conexion.usuario,
      database: baseDatos,
    });
    await cliente.connect();
    try {
      return await accion(cliente);
    } finally {
      await cliente.end();
    }
  }

  async function iniciarInstalacion(directorio: string): Promise<NestFastifyApplication> {
    const configuracion = resolverConfiguracion({}, undefined, directorio);
    const nueva = await crearAplicacion(configuracion, pino({ level: 'silent' }));
    await nueva.init();
    await nueva.getHttpAdapter().getInstance().ready();
    return nueva;
  }

  beforeAll(async () => {
    smtp = await iniciarServidorSmtp();
    aplicacion = await iniciarInstalacion(directorioDatos);
    estado = aplicacion.get(EstadoInstalacion, { strict: false });
    token = readFileSync(path.join(directorioDatos, 'instalacion.token'), 'utf-8').trim();
  });

  afterAll(async () => {
    await aplicacionNormal?.close();
    await aplicacion.close();
    await smtp.cerrar();
    await conAdministracion(async (cliente) => {
      await cliente.query(`DROP DATABASE IF EXISTS "${conexion.baseDatos}" WITH (FORCE)`);
      await cliente.query(`DROP ROLE IF EXISTS "${nombreRolAplicacion}"`);
      await cliente.query(`DROP ROLE IF EXISTS "${nombreRolPropietario}"`);
    });
    rmSync(directorioDatos, { recursive: true, force: true });
    rmSync(directorioNas, { recursive: true, force: true });
  });

  describe('acceso al asistente', () => {
    it('el token tiene cuatro grupos de cuatro caracteres sin ambigüedades', () => {
      expect(generarToken()).toMatch(/^([A-HJKMNP-Z2-9]{4}-){3}[A-HJKMNP-Z2-9]{4}$/);
      expect(token).toMatch(/^([A-HJKMNP-Z2-9]{4}-){3}[A-HJKMNP-Z2-9]{4}$/);
    });

    it('el estado se puede consultar sin token', async () => {
      const respuesta = await llamar('GET', '/instalacion/estado', undefined, null);
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos).toMatchObject({ bloqueado: false, pasosCompletos: [] });
    });

    it('sin token o con uno equivocado se rechaza', async () => {
      const sinToken = await llamar('GET', '/instalacion/requisitos', undefined, null);
      expect(sinToken.estado).toBe(401);
      expect(sinToken.cuerpo.error.codigo).toBe('TOKEN_INSTALACION_INVALIDO');

      const equivocado = await llamar(
        'GET',
        '/instalacion/requisitos',
        undefined,
        'AAAA-BBBB-CCCC-DDDD',
      );
      expect(equivocado.estado).toBe(401);
    });

    it('acepta el token en minúsculas y sin guiones', async () => {
      const respuesta = await llamar(
        'GET',
        '/instalacion/requisitos',
        undefined,
        token.toLowerCase().replaceAll('-', ''),
      );
      expect(respuesta.estado).toBe(200);
    });

    it('el resto de la API responde NO_INSTALADO y /salud sigue disponible', async () => {
      const api = await aplicacion.inject({ method: 'GET', url: '/api/v1/hallazgos' });
      expect(api.statusCode).toBe(503);
      expect((JSON.parse(api.body) as CuerpoRespuesta).error.codigo).toBe('NO_INSTALADO');

      const salud = await aplicacion.inject({ method: 'GET', url: '/salud' });
      expect(salud.statusCode).toBe(200);
    });
  });

  describe('requisitos y conexión', () => {
    it('los requisitos del servidor se cumplen', async () => {
      const respuesta = await llamar('GET', '/instalacion/requisitos');
      const requisitos = respuesta.cuerpo.datos as { clave: string; estado: string }[];
      expect(requisitos.map((r) => r.clave)).toEqual(
        expect.arrayContaining([
          'node',
          'escritura_datos',
          'espacio_disco',
          'migraciones',
          'puerto',
          'hora',
        ]),
      );
      expect(requisitos.filter((r) => r.estado === 'error')).toEqual([]);
    });

    it('una versión antigua de Node es un error bloqueante', () => {
      const requisitos = comprobarRequisitos({
        directorioDatos,
        anfitrion: '0.0.0.0',
        puerto: 3000,
        zonaHoraria: 'America/Guayaquil',
        versionNode: '20.11.0',
      });
      expect(requisitos.find((r) => r.clave === 'node')?.estado).toBe('error');
    });

    it('prueba la conexión, detecta los privilegios y que la base aún no existe', async () => {
      const respuesta = await llamar('POST', '/instalacion/base-datos/probar', conexion);
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos).toMatchObject({
        conectado: true,
        versionSoportada: true,
        puedeCrearRoles: true,
        puedeCrearBaseDatos: true,
        existeBaseDatos: false,
        tieneTablas: false,
        advertencias: [],
      });
    });

    it('informa un fallo de conexión sin lanzar un error', async () => {
      const respuesta = await llamar('POST', '/instalacion/base-datos/probar', {
        ...conexion,
        puerto: 1,
      });
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos).toMatchObject({ conectado: false });
    });

    it('los pasos siguientes exigen preparar antes la base de datos', async () => {
      const respuesta = await llamar('POST', '/instalacion/organizacion', {
        nombre: 'COAC Horizonte Andino Ltda.',
        siglaEnteControl: 'SEPS',
      });
      expect(respuesta.estado).toBe(409);
      expect(respuesta.cuerpo.error.codigo).toBe('INSTALACION_INCOMPLETA');
    });
  });

  describe('preparación de la base de datos', () => {
    const entradaAplicar = () => ({
      conexion,
      crearRoles: true,
      nombreRolPropietario,
      nombreRolAplicacion,
    });

    it('crea la base, los roles y aplica las migraciones', async () => {
      const respuesta = await llamar('POST', '/instalacion/base-datos/aplicar', entradaAplicar());
      expect(respuesta.estado).toBe(202);
      const final = await esperarProgreso(estado);
      expect(final.error).toBeUndefined();
      expect(final.porcentaje).toBe(100);
      expect(estado.pasosCompletos.has('base_datos')).toBe(true);
    });

    it('transmite el último avance por SSE', async () => {
      const respuesta = await aplicacion.inject({
        method: 'GET',
        url: '/instalacion/progreso',
        headers: { 'x-token-instalacion': token },
      });
      expect(respuesta.headers['content-type']).toContain('text/event-stream');
      expect(respuesta.body).toContain('"terminado":true');
    });

    it('deja el registro de migraciones compatible con Prisma', async () => {
      const directorio = localizarDirectorioMigraciones();
      if (!directorio) throw new Error('Sin carpeta de migraciones');
      const esperadas = readdirSync(directorio, { withFileTypes: true }).filter((e) =>
        e.isDirectory(),
      );

      await conAdministracion(async (cliente) => {
        const filas = await cliente.query<{ migration_name: string; finished_at: Date | null }>(
          'SELECT migration_name, finished_at FROM "_prisma_migrations"',
        );
        expect(filas.rows).toHaveLength(esperadas.length);
        expect(filas.rows.every((fila) => fila.finished_at !== null)).toBe(true);
      }, conexion.baseDatos);

      const baseDatos = estado.baseDatos;
      if (!baseDatos?.urlPropietario) throw new Error('Sin conexión del propietario');
      const resultado = spawnSync(process.execPath, [rutaPrismaCli, 'migrate', 'status'], {
        cwd: rutaRaizApi,
        env: { ...process.env, URL_BASE_DATOS: baseDatos.urlPropietario },
        encoding: 'utf-8',
      });
      expect(`${resultado.stdout}${resultado.stderr}`).toContain('Database schema is up to date');
      expect(resultado.status).toBe(0);
    });

    it('el rol de aplicación solo puede leer y escribir datos', async () => {
      const baseDatos = estado.baseDatos;
      if (!baseDatos?.urlPropietario) throw new Error('Sin conexiones');
      const aplicacionBd = new Client({ connectionString: baseDatos.urlAplicacion });
      await aplicacionBd.connect();
      try {
        // Se hace dentro de una transacción que se deshace: la bitácora no admite borrar filas y esta no debe quedar.
        await aplicacionBd.query('BEGIN');
        await aplicacionBd.query(`INSERT INTO bitacora (accion) VALUES ('prueba.permisos')`);
        await aplicacionBd.query('ROLLBACK');
        await expect(aplicacionBd.query(`UPDATE bitacora SET accion = 'x'`)).rejects.toThrow(
          /permission denied/,
        );
        await expect(aplicacionBd.query('DELETE FROM bitacora')).rejects.toThrow(
          /permission denied/,
        );
        await expect(aplicacionBd.query('TRUNCATE usuarios')).rejects.toThrow(/permission denied/);
        await expect(aplicacionBd.query('DROP TABLE usuarios')).rejects.toThrow(/must be owner/);
        await expect(aplicacionBd.query('ALTER TABLE usuarios ADD COLUMN x int')).rejects.toThrow(
          /must be owner/,
        );
        await expect(aplicacionBd.query('SELECT * FROM "_prisma_migrations"')).rejects.toThrow(
          /permission denied/,
        );
        await expect(aplicacionBd.query('CREATE TABLE public.intruso (id int)')).rejects.toThrow(
          /permission denied/,
        );
        // pg-boss crea sus tablas con este rol (ADR-021).
        await aplicacionBd.query('CREATE TABLE pgboss.prueba_permisos (id int)');
        await aplicacionBd.query('DROP TABLE pgboss.prueba_permisos');
      } finally {
        await aplicacionBd.end();
      }

      const propietario = new Client({ connectionString: baseDatos.urlPropietario });
      await propietario.connect();
      try {
        await propietario.query('ALTER TABLE usuarios ADD COLUMN prueba_permisos int');
        await propietario.query('ALTER TABLE usuarios DROP COLUMN prueba_permisos');
        // El rol propietario no ejerce de aplicación: no es superusuario.
        const rol = await propietario.query<{ rolsuper: boolean }>(
          'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
        );
        expect(rol.rows[0]?.rolsuper).toBe(false);
      } finally {
        await propietario.end();
      }
    });

    it('repetir la preparación es idempotente y no vuelve a aplicar migraciones', async () => {
      const respuesta = await llamar('POST', '/instalacion/base-datos/aplicar', entradaAplicar());
      expect(respuesta.estado).toBe(202);
      const final = await esperarProgreso(estado);
      expect(final.error).toBeUndefined();
      expect(final.mensaje).toContain('(0 migraciones aplicadas)');
    });

    it('rechaza una migración ya aplicada cuyo contenido cambió', async () => {
      const original = localizarDirectorioMigraciones();
      if (!original) throw new Error('Sin carpeta de migraciones');
      const copia = mkdtempSync(path.join(tmpdir(), 'sigaud-migraciones-'));
      try {
        cpSync(original, copia, { recursive: true });
        const primera = readdirSync(copia).sort()[0];
        if (!primera) throw new Error('Sin migraciones');
        const archivo = path.join(copia, primera, 'migration.sql');
        writeFileSync(archivo, `${readFileSync(archivo, 'utf-8')}\n-- alterada\n`);
        await conAdministracion(async (cliente) => {
          await expect(aplicarMigraciones(cliente, copia)).rejects.toThrow(/su contenido cambió/);
        }, conexion.baseDatos);
      } finally {
        rmSync(copia, { recursive: true, force: true });
      }
    });
  });

  describe('datos de la cooperativa', () => {
    it('crea la cooperativa y la configuración por defecto', async () => {
      const respuesta = await llamar('POST', '/instalacion/organizacion', {
        nombre: 'COAC Horizonte Andino Ltda.',
        nombreCorto: 'Horizonte Andino',
        ruc: '1790000000001',
        ciudad: 'Riobamba',
        segmento: '2',
        siglaEnteControl: 'SEPS',
        nombreEnteControl: 'Superintendencia de Economía Popular y Solidaria',
      });
      expect(respuesta.estado).toBe(200);

      await conAdministracion(async (cliente) => {
        const organizacion = await cliente.query<{ nombre: string; sigla_ente_control: string }>(
          'SELECT nombre, sigla_ente_control FROM organizacion',
        );
        expect(organizacion.rows).toEqual([
          { nombre: 'COAC Horizonte Andino Ltda.', sigla_ente_control: 'SEPS' },
        ]);
        const roles = await cliente.query<{ clave: string }>(
          'SELECT clave FROM roles ORDER BY clave',
        );
        expect(roles.rows.map((r) => r.clave)).toEqual([
          'administrador',
          'auditado',
          'auditor',
          'gerencia',
          'jefatura_auditoria',
          'organo_aprobador',
          'usuario',
        ]);
        const niveles = await cliente.query('SELECT 1 FROM niveles_riesgo');
        expect(niveles.rowCount).toBeGreaterThan(0);
        const autenticacion = await cliente.query<{ valor: { politicaDobleFactor: string } }>(
          `SELECT valor FROM configuracion_sistema WHERE clave = 'autenticacion'`,
        );
        expect(autenticacion.rows[0]?.valor.politicaDobleFactor).toBe(
          'roles_auditoria_y_administrador',
        );
      }, conexion.baseDatos);
    });

    it('repetir el paso actualiza la cooperativa sin duplicar la configuración', async () => {
      const respuesta = await llamar('POST', '/instalacion/organizacion', {
        nombre: 'COAC Horizonte Andino Ltda.',
        nombreCorto: 'Horizonte Andino',
        siglaEnteControl: 'SEPS',
        ciudad: 'Ambato',
      });
      expect(respuesta.estado).toBe(200);
      await conAdministracion(async (cliente) => {
        const organizacion = await cliente.query<{ ciudad: string }>(
          'SELECT ciudad FROM organizacion',
        );
        expect(organizacion.rows).toEqual([{ ciudad: 'Ambato' }]);
        const roles = await cliente.query('SELECT 1 FROM roles');
        expect(roles.rowCount).toBe(7);
      }, conexion.baseDatos);
    });

    it('valida los datos de entrada', async () => {
      const respuesta = await llamar('POST', '/instalacion/organizacion', {
        nombre: 'AB',
        ruc: '123',
        siglaEnteControl: 'SEPS',
      });
      expect(respuesta.estado).toBe(400);
      expect(respuesta.cuerpo.error.campos).toMatchObject({
        nombre: 'VALOR_MUY_BAJO',
        ruc: 'FORMATO_INVALIDO',
      });
    });

    it('crea el Administrador con doble factor obligatorio', async () => {
      const debil = await llamar('POST', '/instalacion/administrador', {
        nombreUsuario: 'admin.coac',
        nombreCompleto: 'Marcelo Andrade',
        correo: 'admin@coac.test',
        contrasena: 'password123456',
      });
      expect(debil.estado).toBe(422);
      expect(debil.cuerpo.error.codigo).toBe('CONTRASENA_DEBIL');

      const respuesta = await llamar('POST', '/instalacion/administrador', {
        nombreUsuario: 'admin.coac',
        nombreCompleto: 'Marcelo Andrade',
        correo: 'admin@coac.test',
        contrasena: CONTRASENA_ADMINISTRADOR,
      });
      expect(respuesta.estado).toBe(200);

      await conAdministracion(async (cliente) => {
        const fila = await cliente.query<{
          requiere_doble_factor: boolean;
          hash_contrasena: string;
          rol: string;
        }>(
          `SELECT u.requiere_doble_factor, u.hash_contrasena, r.clave AS rol
           FROM usuarios u JOIN roles_usuario ru ON ru.usuario_id = u.id JOIN roles r ON r.id = ru.rol_id
           WHERE u.nombre_usuario = 'admin.coac'`,
        );
        expect(fila.rows[0]?.rol).toBe('administrador');
        expect(fila.rows[0]?.requiere_doble_factor).toBe(true);
        expect(fila.rows[0]?.hash_contrasena.startsWith('$argon2id$')).toBe(true);
      }, conexion.baseDatos);
    });

    it('una misma persona no puede ser Administrador y Jefatura', async () => {
      const respuesta = await llamar('POST', '/instalacion/jefatura', {
        nombreUsuario: 'admin.coac',
        nombreCompleto: 'Marcelo Andrade',
        correo: 'admin@coac.test',
        contrasena: CONTRASENA_JEFATURA,
      });
      expect(respuesta.estado).toBe(422);
      expect(respuesta.cuerpo.error.codigo).toBe('UN_ROL_POR_PERSONA');
    });

    it('crea la Jefatura de Auditoría y la agrega al equipo', async () => {
      const respuesta = await llamar('POST', '/instalacion/jefatura', {
        nombreUsuario: 'pvega',
        nombreCompleto: 'Paola Vega',
        correo: 'pvega@coac.test',
        contrasena: CONTRASENA_JEFATURA,
      });
      expect(respuesta.estado).toBe(200);
      await conAdministracion(async (cliente) => {
        const integrante = await cliente.query<{ codigo: string; nombre: string }>(
          `SELECT codigo, nombre FROM integrantes_equipo_auditoria`,
        );
        expect(integrante.rows).toEqual([{ codigo: 'AI', nombre: 'Paola Vega' }]);
      }, conexion.baseDatos);
    });
  });

  describe('correo y almacenamiento (opcional)', () => {
    it('verifica el SMTP y envía el correo de prueba', async () => {
      const respuesta = await llamar('POST', '/instalacion/opcional', {
        smtp: {
          servidor: '127.0.0.1',
          puerto: smtp.puerto,
          tls: false,
          remitente: 'sigaud@coac.test',
          correoPrueba: 'admin@coac.test',
        },
        nas: { raiz: directorioNas },
      });
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos).toMatchObject({ smtp: { ok: true }, nas: { ok: true } });
      expect(smtp.mensajes).toHaveLength(1);
      expect(smtp.mensajes[0]).toContain('SIGAUD: correo de prueba');
      // La prueba de escritura no deja archivos en el NAS.
      expect(readdirSync(directorioNas)).toEqual([]);
    });

    it('informa los fallos sin guardarlos', async () => {
      const respuesta = await llamar('POST', '/instalacion/opcional', {
        smtp: { servidor: '127.0.0.1', puerto: 1, tls: false, remitente: 'sigaud@coac.test' },
        nas: { raiz: path.join(directorioNas, 'no-existe') },
      });
      expect(respuesta.cuerpo.datos).toMatchObject({ smtp: { ok: false }, nas: { ok: false } });
      expect(estado.opcional).toEqual({});

      // Se vuelve a probar con los datos correctos para que se guarden al finalizar.
      await llamar('POST', '/instalacion/opcional', {
        smtp: {
          servidor: '127.0.0.1',
          puerto: smtp.puerto,
          tls: false,
          remitente: 'sigaud@coac.test',
        },
        nas: { raiz: directorioNas },
      });
      expect(estado.opcional?.smtp?.servidor).toBe('127.0.0.1');
    });

    it('la contraseña del correo se guarda cifrada y solo se descifra con su contexto', () => {
      const cifrado = new CifradoServicio(randomBytes(32));
      const valor = valorConfiguracionSmtp(
        {
          servidor: 'smtp.coac.test',
          puerto: 587,
          tls: false,
          usuario: 'sigaud',
          contrasena: 'secreto-smtp',
          remitente: 'sigaud@coac.test',
        },
        cifrado,
      ) as { contrasenaCifrada: string };
      expect(JSON.stringify(valor)).not.toContain('secreto-smtp');
      const cifrada = Buffer.from(valor.contrasenaCifrada, 'base64');
      expect(cifrado.descifrar(cifrada, CONTEXTO_CIFRADO_SMTP).toString('utf-8')).toBe(
        'secreto-smtp',
      );
      expect(() => cifrado.descifrar(cifrada, 'otro-contexto')).toThrow();
    });
  });

  describe('finalización', () => {
    it('escribe la configuración, bloquea el asistente y pide el reinicio', async () => {
      const control = aplicacion.get(ControlReinicio, { strict: false });
      let reinicioSolicitado = false;
      void control.solicitado.then(() => {
        reinicioSolicitado = true;
      });

      const respuesta = await llamar('POST', '/instalacion/finalizar', { urlPublica: URL_PUBLICA });
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos).toMatchObject({ reiniciando: true });

      const archivo = JSON.parse(
        readFileSync(path.join(directorioDatos, 'sigaud.configuracion.json'), 'utf-8'),
      ) as {
        baseDatos: { url: string; urlMigraciones: string };
        claveMaestra: string;
        urlPublica: string;
        cookiesSeguras: boolean;
        zonaHoraria: string;
      };
      expect(archivo.baseDatos.url).toContain(nombreRolAplicacion);
      expect(archivo.baseDatos.urlMigraciones).toContain(nombreRolPropietario);
      expect(Buffer.from(archivo.claveMaestra, 'base64')).toHaveLength(32);
      expect(archivo).toMatchObject({ urlPublica: URL_PUBLICA, cookiesSeguras: true });
      expect(existsSync(path.join(directorioDatos, 'instalacion.bloqueo'))).toBe(true);
      expect(existsSync(path.join(directorioDatos, 'instalacion.token'))).toBe(false);

      await conAdministracion(async (cliente) => {
        const smtpGuardado = await cliente.query<{ cifrado: boolean }>(
          `SELECT cifrado FROM configuracion_sistema WHERE clave = 'smtp'`,
        );
        expect(smtpGuardado.rows[0]?.cifrado).toBe(true);
        const almacenamiento = await cliente.query<{ valor: { raiz: string } }>(
          `SELECT valor FROM configuracion_sistema WHERE clave = 'almacenamiento'`,
        );
        expect(almacenamiento.rows[0]?.valor.raiz).toBe(directorioNas);

        const acciones = await cliente.query<{ accion: string }>(
          `SELECT accion FROM bitacora WHERE accion LIKE 'instalacion.%' ORDER BY id`,
        );
        expect(acciones.rows.map((a) => a.accion)).toEqual([
          'instalacion.organizacion_configurada',
          'instalacion.organizacion_configurada',
          'instalacion.administrador_creado',
          'instalacion.jefatura_creada',
          'instalacion.finalizada',
        ]);
        const cadena = await cliente.query<{ valida: boolean }>(
          'SELECT valida FROM bitacora_verificar()',
        );
        expect(cadena.rows[0]?.valida).toBe(true);
      }, conexion.baseDatos);

      // El reinicio se pide tras una breve espera para que la respuesta llegue a la persona.
      await new Promise((resolver) => setTimeout(resolver, 2_000));
      expect(reinicioSolicitado).toBe(true);
    });

    it('el asistente queda inerte, incluso con el token correcto', async () => {
      const estadoFinal = await llamar('GET', '/instalacion/estado', undefined, null);
      expect(estadoFinal.cuerpo.datos).toMatchObject({ bloqueado: true });

      const intento = await llamar('POST', '/instalacion/organizacion', {
        nombre: 'Otra cooperativa',
        siglaEnteControl: 'SEPS',
      });
      expect(intento.estado).toBe(409);
      expect(intento.cuerpo.error.codigo).toBe('INSTALACION_BLOQUEADA');
    });
  });

  describe('arranque en modo normal con la configuración escrita', () => {
    it('inicia con el rol de aplicación y permite ingresar con las cuentas creadas', async () => {
      const configuracion = cargarConfiguracion({ SIGAUD_DIRECTORIO_DATOS: directorioDatos });
      expect(configuracion.modo).toBe('normal');
      expect(configuracion.urlBaseDatos).toContain(nombreRolAplicacion);

      aplicacionNormal = await crearAplicacion(configuracion, pino({ level: 'silent' }));
      await aplicacionNormal.init();
      await aplicacionNormal.getHttpAdapter().getInstance().ready();

      const ingresar = async (nombreUsuario: string, contrasena: string, ip: string) =>
        aplicacionNormal?.inject({
          method: 'POST',
          url: '/api/v1/autenticacion/ingreso',
          remoteAddress: ip,
          headers: { origin: URL_PUBLICA },
          payload: { nombreUsuario, contrasena },
        });

      const admin = await ingresar('admin.coac', CONTRASENA_ADMINISTRADOR, '10.0.0.1');
      expect(admin?.statusCode).toBe(200);
      // El Administrador debe configurar el doble factor en su primer ingreso (10 §3.4).
      expect((JSON.parse(admin?.body ?? '{}') as CuerpoRespuesta).datos).toMatchObject({
        requiereDobleFactor: true,
        requiereInscripcion: true,
      });

      const jefatura = await ingresar('pvega', CONTRASENA_JEFATURA, '10.0.0.2');
      expect(jefatura?.statusCode).toBe(200);

      const incorrecta = await ingresar('pvega', 'otra-contrasena-cualquiera', '10.0.0.3');
      expect(incorrecta?.statusCode).toBe(401);
    });

    it('el asistente no existe en modo normal', async () => {
      const respuesta = await aplicacionNormal?.inject({
        method: 'GET',
        url: '/instalacion/estado',
      });
      expect(respuesta?.statusCode).toBe(404);
    });

    it('un asistente nuevo se niega a configurar una base que ya está en uso', async () => {
      const directorioNuevo = mkdtempSync(path.join(tmpdir(), 'sigaud-inst2-'));
      const segunda = await iniciarInstalacion(directorioNuevo);
      try {
        const tokenNuevo = readFileSync(
          path.join(directorioNuevo, 'instalacion.token'),
          'utf-8',
        ).trim();
        const estadoNuevo = segunda.get(EstadoInstalacion, { strict: false });
        const respuesta = await segunda.inject({
          method: 'POST',
          url: '/instalacion/base-datos/aplicar',
          headers: { 'x-token-instalacion': tokenNuevo },
          payload: { conexion, crearRoles: false },
        });
        expect(respuesta.statusCode).toBe(202);
        const final = await esperarProgreso(estadoNuevo);
        expect(final.codigoError).toBe('BASE_DATOS_EN_USO');
        expect(estadoNuevo.pasosCompletos.has('base_datos')).toBe(false);
      } finally {
        await segunda.close();
        rmSync(directorioNuevo, { recursive: true, force: true });
      }
    });
  });
});
