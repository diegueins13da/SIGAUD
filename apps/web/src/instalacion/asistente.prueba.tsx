import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  errorApi,
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  type RespuestaFalsa,
} from '../soporte-pruebas/entorno';
import { pasoParaRetomar } from './PaginaInstalacion';

// Las esperas entre reintentos no deben alargar las pruebas.
vi.mock('./api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  // Una espera corta de verdad: si fuera inmediata, el reintento del flujo ocuparía el hilo sin dejar correr la prueba.
  esperar: () => new Promise<void>((resolver) => setTimeout(resolver, 5)),
}));

const SESION = 'GET /api/v1/autenticacion/sesion';
const ESTADO = 'GET /instalacion/estado';
const TOKEN = 'ABCD-EFGH-JKMN-PQRS';

const sinSesion = errorApi(401, 'NO_AUTENTICADO');
const estadoLibre = (pasosCompletos: string[] = []): RespuestaFalsa => ({
  cuerpo: { datos: { bloqueado: false, pasosCompletos } },
});
const datos = (valor: unknown): RespuestaFalsa => ({ cuerpo: { datos: valor } });

const REQUISITOS = [
  { clave: 'node', estado: 'ok', detalle: 'Node.js 24.0.0' },
  { clave: 'espacio_disco', estado: 'advertencia', detalle: '12 GB libres; se recomiendan 20 GB' },
];

/** Evento SSE como lo envía el servicio. */
const evento = (mensaje: string, porcentaje: number, extra: object = {}): string =>
  `data: ${JSON.stringify({ mensaje, porcentaje, terminado: false, ...extra })}\n\n`;

beforeEach(() => {
  sessionStorage.clear();
});
afterEach(() => {
  sessionStorage.clear();
  reiniciarEntorno();
});

async function validarToken(): Promise<void> {
  await userEvent.type(await screen.findByLabelText('Token de instalación'), TOKEN);
  await userEvent.click(screen.getByRole('button', { name: 'Validar token' }));
}

describe('pasoParaRetomar', () => {
  it('lleva al primer paso que el servidor aún no completó', () => {
    expect(pasoParaRetomar([])).toBe('requisitos');
    expect(pasoParaRetomar(['base_datos'])).toBe('cooperativa');
    expect(pasoParaRetomar(['base_datos', 'organizacion'])).toBe('administrador');
    expect(pasoParaRetomar(['base_datos', 'organizacion', 'administrador'])).toBe('jefatura');
    expect(pasoParaRetomar(['base_datos', 'organizacion', 'administrador', 'jefatura'])).toBe(
      'opcional',
    );
  });
});

describe('acceso al asistente', () => {
  it('si la instalación ya terminó, ofrece ir al ingreso', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: datos({ bloqueado: true, pasosCompletos: [] }),
    });
    renderizarAplicacion('/instalacion');
    expect(
      await screen.findByRole('heading', { name: 'SIGAUD ya está instalado' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al ingreso' })).toHaveAttribute('href', '/ingreso');
  });

  it('en modo normal el asistente no existe (404) y se trata como ya instalado', async () => {
    instalarServidorFalso({ [SESION]: sinSesion, [ESTADO]: errorApi(404, 'NO_ENCONTRADO') });
    renderizarAplicacion('/instalacion');
    expect(
      await screen.findByRole('heading', { name: 'SIGAUD ya está instalado' }),
    ).toBeInTheDocument();
  });

  it('rechaza un token incorrecto con un mensaje claro', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': errorApi(401, 'TOKEN_INSTALACION_INVALIDO'),
    });
    renderizarAplicacion('/instalacion');
    await validarToken();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El token de instalación no es correcto',
    );
    expect(screen.getByRole('heading', { name: 'Bienvenida' })).toBeInTheDocument();
  });

  it('envía el token en la cabecera X-Token-Instalacion', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
    });
    renderizarAplicacion('/instalacion');
    await validarToken();
    await screen.findByRole('heading', { name: 'Requisitos del servidor' });
    const llamada = llamadas.find((candidata) => candidata.clave === 'GET /instalacion/requisitos');
    expect(llamada?.cabeceras['X-Token-Instalacion']).toBe(TOKEN);
  });

  it('con un token recordado y la base lista retoma en el paso de la cooperativa', async () => {
    sessionStorage.setItem('sigaud.token-instalacion', TOKEN);
    instalarServidorFalso({ [SESION]: sinSesion, [ESTADO]: estadoLibre(['base_datos']) });
    renderizarAplicacion('/instalacion');
    expect(await screen.findByRole('heading', { name: 'Su cooperativa' })).toBeInTheDocument();
  });
});

describe('requisitos', () => {
  it('muestra cada requisito con su estado; una advertencia no bloquea', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
    });
    renderizarAplicacion('/instalacion');
    await validarToken();
    expect(await screen.findByText('Versión de Node.js')).toBeInTheDocument();
    expect(screen.getByText('Advertencia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });

  it('un requisito con error impide continuar', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos([
        { clave: 'escritura_datos', estado: 'error', detalle: 'No se puede escribir' },
      ]),
    });
    renderizarAplicacion('/instalacion');
    await validarToken();
    expect(await screen.findByRole('alert')).toHaveTextContent('Hay requisitos con error');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });
});

describe('base de datos', () => {
  const PROBAR = 'POST /instalacion/base-datos/probar';
  const APLICAR = 'POST /instalacion/base-datos/aplicar';

  async function irABaseDatos(): Promise<void> {
    renderizarAplicacion('/instalacion');
    await validarToken();
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
    await screen.findByRole('heading', { name: 'Base de datos PostgreSQL' });
  }

  const conexionCorrecta = datos({
    conectado: true,
    mensaje: 'Conexión correcta',
    version: '18.4',
    versionSoportada: true,
    puedeCrearRoles: true,
    puedeCrearBaseDatos: true,
    existeBaseDatos: false,
    tieneTablas: false,
    advertencias: ['RELOJ_DESFASADO'],
  });

  it('no permite instalar sin haber probado la conexión', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
    });
    await irABaseDatos();
    expect(screen.getByRole('button', { name: 'Instalar la base de datos' })).toBeDisabled();
  });

  it('prueba la conexión, muestra lo que encontró y envía los datos al instalar', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
      [PROBAR]: conexionCorrecta,
      [APLICAR]: { estado: 202, cuerpo: { datos: { iniciado: true } } },
      'GET /instalacion/progreso': { texto: evento('Iniciando', 0), tipo: 'text/event-stream' },
    });
    await irABaseDatos();
    await userEvent.clear(screen.getByLabelText('Contraseña de PostgreSQL'));
    await userEvent.type(screen.getByLabelText('Contraseña de PostgreSQL'), 'secreta');
    await userEvent.click(screen.getByRole('button', { name: 'Probar conexión' }));

    const resultado = await screen.findByRole('status');
    expect(resultado).toHaveTextContent('Conexión correcta');
    expect(resultado).toHaveTextContent('PostgreSQL 18.4');
    expect(resultado).toHaveTextContent('La base no existe y se creará.');
    expect(resultado).toHaveTextContent('difiere en más de un minuto');
    expect(screen.getByRole('checkbox', { name: /Crear los roles/ })).toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'Instalar la base de datos' }));
    expect(
      await screen.findByRole('heading', { name: 'Instalando la base de datos' }),
    ).toBeInTheDocument();

    const aplicar = llamadas.find((llamada) => llamada.clave === APLICAR);
    expect(aplicar?.cuerpo).toEqual({
      conexion: {
        servidor: 'localhost',
        puerto: 5432,
        baseDatos: 'sigaud',
        usuario: 'postgres',
        contrasena: 'secreta',
        ssl: 'no',
      },
      crearRoles: true,
    });
  });

  it('informa un fallo de conexión sin permitir instalar', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
      [PROBAR]: datos({ conectado: false, mensaje: 'connection refused', advertencias: [] }),
    });
    await irABaseDatos();
    await userEvent.click(screen.getByRole('button', { name: 'Probar conexión' }));
    expect(await screen.findByText('No se pudo conectar: connection refused')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Instalar la base de datos' })).toBeDisabled();
  });

  it('sin permiso para crear roles no ofrece esa opción', async () => {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
      [PROBAR]: datos({
        conectado: true,
        mensaje: 'Conexión correcta',
        versionSoportada: true,
        puedeCrearRoles: false,
        existeBaseDatos: true,
        advertencias: [],
      }),
    });
    await irABaseDatos();
    await userEvent.click(screen.getByRole('button', { name: 'Probar conexión' }));
    expect(await screen.findByText(/no puede crear roles/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Crear los roles/ })).not.toBeInTheDocument();
  });

  it('valida los datos antes de llamar a la API', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
    });
    await irABaseDatos();
    await userEvent.clear(screen.getByLabelText('Nombre de la base'));
    await userEvent.type(screen.getByLabelText('Nombre de la base'), 'Nombre Con Espacios');
    await userEvent.click(screen.getByRole('button', { name: 'Probar conexión' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(llamadas.some((llamada) => llamada.clave === PROBAR)).toBe(false);
  });
});

describe('instalación de la base de datos', () => {
  async function irAlAvance(progreso: RespuestaFalsa): Promise<void> {
    instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(),
      'GET /instalacion/requisitos': datos(REQUISITOS),
      'POST /instalacion/base-datos/probar': datos({
        conectado: true,
        mensaje: 'ok',
        versionSoportada: true,
        puedeCrearRoles: true,
        advertencias: [],
      }),
      'POST /instalacion/base-datos/aplicar': {
        estado: 202,
        cuerpo: { datos: { iniciado: true } },
      },
      'GET /instalacion/progreso': progreso,
    });
    renderizarAplicacion('/instalacion');
    await validarToken();
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Probar conexión' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Instalar la base de datos' }));
  }

  it('muestra el avance y habilita continuar cuando termina', async () => {
    await irAlAvance({
      texto:
        evento('Aplicando migraciones', 45) +
        evento('Base de datos lista (3 migraciones aplicadas)', 100, { terminado: true }),
      tipo: 'text/event-stream',
    });
    expect(await screen.findByText(/La base de datos está lista/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Avance de la instalación' })).toHaveValue(100);
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: 'Su cooperativa' })).toBeInTheDocument();
  });

  it('si falla explica el motivo y permite volver a los datos de la base', async () => {
    await irAlAvance({
      texto: evento('La preparación de la base de datos falló', 40, {
        terminado: true,
        error: 'permission denied',
        codigoError: 'BASE_DATOS_EN_USO',
      }),
      tipo: 'text/event-stream',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'ya la usa una instalación de SIGAUD',
    );
    expect(screen.getByText('permission denied')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver a los datos de la base' }));
    expect(
      await screen.findByRole('heading', { name: 'Base de datos PostgreSQL' }),
    ).toBeInTheDocument();
  });
});

describe('cooperativa y cuentas', () => {
  const BASE_LISTA = estadoLibre(['base_datos']);

  function entrar(estado: RespuestaFalsa, rutas: Record<string, RespuestaFalsa>) {
    sessionStorage.setItem('sigaud.token-instalacion', TOKEN);
    const servidor = instalarServidorFalso({ [SESION]: sinSesion, [ESTADO]: estado, ...rutas });
    renderizarAplicacion('/instalacion');
    return servidor;
  }

  it('envía los datos de la cooperativa sin los campos opcionales vacíos', async () => {
    const { llamadas } = entrar(BASE_LISTA, {
      'POST /instalacion/organizacion': datos({ guardado: true }),
    });
    await userEvent.type(
      await screen.findByLabelText('Nombre de la cooperativa'),
      'COAC Horizonte Andino Ltda.',
    );
    await userEvent.type(screen.getByLabelText('Sigla del ente de control'), 'SEPS');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y continuar' }));
    expect(
      await screen.findByRole('heading', { name: 'Administrador del sistema' }),
    ).toBeInTheDocument();
    expect(llamadas.find((llamada) => llamada.clave.endsWith('/organizacion'))?.cuerpo).toEqual({
      nombre: 'COAC Horizonte Andino Ltda.',
      siglaEnteControl: 'SEPS',
      zonaHoraria: 'America/Guayaquil',
    });
  });

  it('valida el RUC de 13 dígitos', async () => {
    entrar(BASE_LISTA, {});
    await userEvent.type(
      await screen.findByLabelText('Nombre de la cooperativa'),
      'COAC Horizonte',
    );
    await userEvent.type(screen.getByLabelText('Sigla del ente de control'), 'SEPS');
    await userEvent.type(screen.getByLabelText('RUC'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('13 dígitos');
  });

  async function llenarCuenta(contrasena: string, confirmacion: string): Promise<void> {
    await userEvent.type(await screen.findByLabelText('Nombre completo'), 'Marcelo Andrade');
    await userEvent.type(screen.getByLabelText('Usuario'), 'admin.coac');
    await userEvent.type(screen.getByLabelText('Correo electrónico'), 'admin@coac.test');
    await userEvent.type(screen.getByLabelText('Contraseña'), contrasena);
    await userEvent.type(screen.getByLabelText('Repita la contraseña'), confirmacion);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar y continuar' }));
  }

  const DOS_PASOS = estadoLibre(['base_datos', 'organizacion']);

  it('exige que las dos contraseñas coincidan', async () => {
    const { llamadas } = entrar(DOS_PASOS, {});
    await llenarCuenta('Cuenta-de-Prueba-Segura-2027', 'otra-distinta');
    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeInTheDocument();
    expect(llamadas.some((llamada) => llamada.clave.endsWith('/administrador'))).toBe(false);
  });

  it('explica por qué se rechaza una contraseña débil', async () => {
    entrar(DOS_PASOS, {
      'POST /instalacion/administrador': {
        estado: 422,
        cuerpo: {
          error: {
            codigo: 'CONTRASENA_DEBIL',
            mensaje: 'débil',
            detalles: { motivos: ['COMUN', 'CONTIENE_DATOS_PERSONALES'] },
          },
        },
      },
    });
    await llenarCuenta('Contrasena-Comun-123', 'Contrasena-Comun-123');
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('no cumple la política de seguridad');
    expect(alerta).toHaveTextContent('contraseña muy común');
    expect(alerta).toHaveTextContent('Contiene su usuario o su nombre');
  });

  it('crea el Administrador y pasa a la Jefatura de Auditoría', async () => {
    const { llamadas } = entrar(DOS_PASOS, {
      'POST /instalacion/administrador': datos({ guardado: true }),
    });
    await llenarCuenta('Cuenta-de-Prueba-Segura-2027', 'Cuenta-de-Prueba-Segura-2027');
    expect(
      await screen.findByRole('heading', { name: 'Jefatura de Auditoría', level: 2 }),
    ).toBeInTheDocument();
    expect(llamadas.find((llamada) => llamada.clave.endsWith('/administrador'))?.cuerpo).toEqual({
      nombreUsuario: 'admin.coac',
      nombreCompleto: 'Marcelo Andrade',
      correo: 'admin@coac.test',
      contrasena: 'Cuenta-de-Prueba-Segura-2027',
    });
  });

  it('el formulario de la Jefatura empieza vacío, sin los datos del Administrador', async () => {
    entrar(DOS_PASOS, { 'POST /instalacion/administrador': datos({ guardado: true }) });
    await llenarCuenta('Cuenta-de-Prueba-Segura-2027', 'Cuenta-de-Prueba-Segura-2027');
    await screen.findByRole('heading', { name: 'Jefatura de Auditoría', level: 2 });
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('');
    expect(screen.getByLabelText('Usuario')).toHaveValue('');
    expect(screen.getByLabelText('Contraseña')).toHaveValue('');
    expect(screen.getByLabelText('Repita la contraseña')).toHaveValue('');
  });

  it('avisa que una misma persona no puede tener los dos roles', async () => {
    entrar(estadoLibre(['base_datos', 'organizacion', 'administrador']), {
      'POST /instalacion/jefatura': errorApi(422, 'UN_ROL_POR_PERSONA'),
    });
    await llenarCuenta('Cuenta-de-Prueba-Segura-2027', 'Cuenta-de-Prueba-Segura-2027');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Una misma persona no puede tener los dos roles',
    );
  });
});

describe('correo y almacenamiento (opcional)', () => {
  const TODO_LISTO = estadoLibre(['base_datos', 'organizacion', 'administrador', 'jefatura']);

  async function entrar(rutas: Record<string, RespuestaFalsa>) {
    sessionStorage.setItem('sigaud.token-instalacion', TOKEN);
    const servidor = instalarServidorFalso({ [SESION]: sinSesion, [ESTADO]: TODO_LISTO, ...rutas });
    renderizarAplicacion('/instalacion');
    await screen.findByRole('heading', { name: 'Correo y archivos (opcional)' });
    return servidor;
  }

  it('omitir envía un cuerpo vacío y sigue', async () => {
    const { llamadas } = await entrar({ 'POST /instalacion/opcional': datos({}) });
    await userEvent.click(screen.getByRole('button', { name: 'Omitir por ahora' }));
    expect(await screen.findByRole('heading', { name: 'Todo listo' })).toBeInTheDocument();
    expect(llamadas.find((llamada) => llamada.clave.endsWith('/opcional'))?.cuerpo).toEqual({});
  });

  it('prueba el almacenamiento y sigue cuando funciona', async () => {
    const { llamadas } = await entrar({
      'POST /instalacion/opcional': datos({ nas: { ok: true, mensaje: 'Se pudo escribir' } }),
    });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Almacenamiento de evidencias' }));
    await userEvent.type(screen.getByLabelText('Ruta de la carpeta'), '/mnt/auditoria');
    await userEvent.click(screen.getByRole('button', { name: 'Probar y continuar' }));
    expect(await screen.findByRole('heading', { name: 'Todo listo' })).toBeInTheDocument();
    expect(llamadas.find((llamada) => llamada.clave.endsWith('/opcional'))?.cuerpo).toEqual({
      nas: { raiz: '/mnt/auditoria' },
    });
  });

  it('si lo probado falla lo muestra y deja corregir o continuar sin guardarlo', async () => {
    await entrar({
      'POST /instalacion/opcional': datos({ nas: { ok: false, mensaje: 'ENOENT' } }),
    });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Almacenamiento de evidencias' }));
    await userEvent.type(screen.getByLabelText('Ruta de la carpeta'), '/no/existe');
    await userEvent.click(screen.getByRole('button', { name: 'Probar y continuar' }));
    expect(await screen.findByText(/No funcionó: ENOENT/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Correo y archivos (opcional)' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: 'Todo listo' })).toBeInTheDocument();
  });

  it('envía el correo con el puerto como número y sin campos vacíos', async () => {
    const { llamadas } = await entrar({
      'POST /instalacion/opcional': datos({ smtp: { ok: true, mensaje: 'Conexión verificada' } }),
    });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Correo saliente (SMTP)' }));
    await userEvent.type(screen.getByLabelText('Servidor SMTP'), 'smtp.coac.test');
    await userEvent.type(screen.getByLabelText('Remitente'), 'SIGAUD <auditoria@coac.test>');
    await userEvent.click(screen.getByRole('button', { name: 'Probar y continuar' }));
    await screen.findByRole('heading', { name: 'Todo listo' });
    expect(llamadas.find((llamada) => llamada.clave.endsWith('/opcional'))?.cuerpo).toEqual({
      smtp: {
        servidor: 'smtp.coac.test',
        puerto: 587,
        tls: false,
        remitente: 'SIGAUD <auditoria@coac.test>',
      },
    });
  });
});

describe('finalización', () => {
  it('pide la dirección pública, finaliza y espera a que el servicio vuelva en modo normal', async () => {
    sessionStorage.setItem('sigaud.token-instalacion', TOKEN);
    let consultas = 0;
    const { llamadas } = instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(['base_datos', 'organizacion', 'administrador', 'jefatura']),
      'POST /instalacion/opcional': datos({}),
      'POST /instalacion/finalizar': datos({ reiniciando: true }),
      'GET /salud': () => {
        consultas += 1;
        return { cuerpo: { estado: 'ok', modo: consultas < 3 ? 'instalacion' : 'normal' } };
      },
    });
    renderizarAplicacion('/instalacion');
    await userEvent.click(await screen.findByRole('button', { name: 'Omitir por ahora' }));

    const campo = await screen.findByLabelText('Dirección de SIGAUD');
    expect(campo).toHaveValue(window.location.origin);
    await userEvent.clear(campo);
    await userEvent.type(campo, 'https://auditoria.coac.test');
    await userEvent.click(screen.getByRole('button', { name: 'Finalizar la instalación' }));

    expect(await screen.findByText(/SIGAUD está listo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al ingreso' })).toHaveAttribute('href', '/ingreso');
    expect(consultas).toBe(3);
    expect(llamadas.find((llamada) => llamada.clave.endsWith('/finalizar'))?.cuerpo).toEqual({
      urlPublica: 'https://auditoria.coac.test',
    });
    // Ya no hace falta recordar el token.
    expect(sessionStorage.getItem('sigaud.token-instalacion')).toBeNull();
  });

  it('rechaza una dirección que no es una URL', async () => {
    sessionStorage.setItem('sigaud.token-instalacion', TOKEN);
    const { llamadas } = instalarServidorFalso({
      [SESION]: sinSesion,
      [ESTADO]: estadoLibre(['base_datos', 'organizacion', 'administrador', 'jefatura']),
      'POST /instalacion/opcional': datos({}),
    });
    renderizarAplicacion('/instalacion');
    await userEvent.click(await screen.findByRole('button', { name: 'Omitir por ahora' }));
    const campo = await screen.findByLabelText('Dirección de SIGAUD');
    await userEvent.clear(campo);
    await userEvent.type(campo, 'no es una url');
    await userEvent.click(screen.getByRole('button', { name: 'Finalizar la instalación' }));
    await waitFor(() => {
      expect(campo).toHaveAttribute('aria-invalid', 'true');
    });
    expect(llamadas.some((llamada) => llamada.clave.endsWith('/finalizar'))).toBe(false);
  });
});
