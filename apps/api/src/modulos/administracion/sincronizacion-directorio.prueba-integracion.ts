import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import {
  TOKEN_CLIENTE_LDAP,
  type ClienteLdap,
  type PersonaDirectorio,
} from '../autenticacion/ldap.servicio.js';

const BASE = '/api/v1/administracion';
const reloj = new RelojPrueba(new Date('2026-12-01T15:00:00Z'));
let entorno: EntornoHttp;
let admin: Conexion;

const configuracion = {
  cuentasLocales: true,
  ldap: {
    habilitado: true,
    url: 'ldaps://dc.coac.test:636',
    starttls: false,
    baseBusqueda: 'DC=coac,DC=test',
    filtroUsuario: '(sAMAccountName={usuario})',
    filtroPersonas: '(&(objectCategory=person)(objectClass=user))',
    minutosSincronizacion: 60,
    cuentaServicioDn: 'CN=sigaud,OU=Servicios,DC=coac,DC=test',
    verificarCertificado: true,
  },
  politicaDobleFactor: 'roles_auditoria_y_administrador',
  inactividadMinutos: 30,
  ldapContrasenaServicio: 'secreto-de-servicio',
};

const persona = (extra: Partial<PersonaDirectorio> & { usuario: string }): PersonaDirectorio => ({
  dn: `CN=${extra.usuario},OU=Personas,DC=coac,DC=test`,
  nombreCompleto: extra.usuario,
  correo: `${extra.usuario}@coac.test`,
  activa: true,
  atributos: { cargo: 'Analista', departamento: 'Auditoría', telefono: null, oficina: null },
  ...extra,
});

const clienteLdap = (): ClienteLdap => entorno.aplicacion.get(TOKEN_CLIENTE_LDAP);

async function sincronizar() {
  return entorno.peticion('POST', `${BASE}/usuarios/sincronizar-directorio`, admin);
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  admin = await entorno.ingresar('admin');
  const respuesta = await entorno.peticion(
    'PUT',
    `${BASE}/configuracion/autenticacion`,
    admin,
    configuracion,
  );
  expect(respuesta.estado).toBe(204);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('sincronización con el directorio activo (RF-02)', () => {
  it('crea las personas activas como Auditado pendiente (sin activar, ADR-091), con sus atributos, y no da de alta a las deshabilitadas', async () => {
    vi.spyOn(clienteLdap(), 'listarPersonas').mockResolvedValue([
      persona({ usuario: 'sync.ana', nombreCompleto: 'Ana Sync' }),
      persona({ usuario: 'sync.baja', activa: false }),
    ]);

    const respuesta = await sincronizar();
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cuerpo.datos).toMatchObject({ creadas: 1, desactivadas: 0, conflictos: [] });

    const ana = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'sync.ana' },
      include: { rolUsuario: { include: { rol: true } } },
    });
    expect(ana).toMatchObject({
      origenAutenticacion: 'ldap',
      activo: false,
      nombreCompleto: 'Ana Sync',
      atributosDirectorio: {
        cargo: 'Analista',
        departamento: 'Auditoría',
        telefono: null,
        oficina: null,
      },
    });
    expect(ana.rolUsuario?.rol.clave).toBe('auditado');
    expect(ana.sincronizadoEn).not.toBeNull();
    expect(
      await entorno.baseDatos.prisma.usuario.count({ where: { nombreUsuario: 'sync.baja' } }),
    ).toBe(0);
  });

  it('cada departamento del directorio crea un área apagada para hallazgos y sin titular, sin duplicarla al repetir', async () => {
    vi.spyOn(clienteLdap(), 'listarPersonas').mockResolvedValue([
      persona({
        usuario: 'sync.credito1',
        atributos: {
          cargo: 'Asesor',
          departamento: 'Asesores de crédito',
          telefono: null,
          oficina: null,
        },
      }),
      persona({
        usuario: 'sync.credito2',
        atributos: {
          cargo: 'Asesor',
          departamento: 'Asesores de crédito',
          telefono: null,
          oficina: null,
        },
      }),
    ]);

    await sincronizar();
    await sincronizar();

    const areas = await entorno.baseDatos.prisma.cargo.findMany({
      where: { area: 'Asesores de crédito' },
      include: { titulares: true },
    });
    expect(areas).toHaveLength(1);
    expect(areas[0]).toMatchObject({ usaParaHallazgos: false, origen: 'directorio' });
    expect(areas[0]?.titulares).toHaveLength(0);
  });

  it('actualiza los datos de una cuenta del directorio y la reactiva solo si vuelve a estar activa y tiene área', async () => {
    const cliente = clienteLdap();
    const espia = vi.spyOn(cliente, 'listarPersonas');
    espia.mockResolvedValueOnce([
      persona({
        usuario: 'sync.ana',
        nombreCompleto: 'Ana Sync',
        atributos: {
          cargo: 'Jefa de equipo',
          departamento: 'Auditoría',
          telefono: '022000',
          oficina: null,
        },
      }),
    ]);
    await sincronizar();
    const ana = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'sync.ana' },
    });
    expect(ana.atributosDirectorio).toMatchObject({ cargo: 'Jefa de equipo', telefono: '022000' });
    expect(ana.activo).toBe(false);

    // Sin área, aunque el directorio la tenga activa, no se activa (ADR-091).
    espia.mockResolvedValueOnce([persona({ usuario: 'sync.ana' })]);
    const sinArea = await sincronizar();
    expect(sinArea.cuerpo.datos).toMatchObject({ reactivadas: 0 });
    expect(
      (await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({ where: { id: ana.id } })).activo,
    ).toBe(false);

    // Con un área asignada (titular vigente) se activa.
    const area = await entorno.baseDatos.prisma.cargo.findFirstOrThrow({
      where: { area: 'Auditoría' },
    });
    await entorno.baseDatos.prisma.titularCargo.create({
      data: {
        cargoId: area.id,
        usuarioId: ana.id,
        nombreTitular: 'Ana Sync',
        correoTitular: ana.correo ?? 'ana.sync@coac.test',
        desde: new Date('2026-01-01'),
      },
    });
    espia.mockResolvedValueOnce([persona({ usuario: 'sync.ana' })]);
    const activa = await sincronizar();
    expect(activa.cuerpo.datos).toMatchObject({ reactivadas: 1 });
    expect(
      (await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({ where: { id: ana.id } })).activo,
    ).toBe(true);

    // La deshabilitan en el directorio: se inactiva y se cierran sus sesiones.
    espia.mockResolvedValueOnce([persona({ usuario: 'sync.ana', activa: false })]);
    const baja = await sincronizar();
    expect(baja.cuerpo.datos).toMatchObject({ desactivadas: 1 });
    expect(
      (await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({ where: { id: ana.id } })).activo,
    ).toBe(false);

    // Vuelve a estar activa en el directorio: como tiene área, se reactiva.
    espia.mockResolvedValueOnce([persona({ usuario: 'sync.ana' })]);
    const vuelve = await sincronizar();
    expect(vuelve.cuerpo.datos).toMatchObject({ reactivadas: 1 });
    expect(
      (await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({ where: { id: ana.id } })).activo,
    ).toBe(true);
  });

  it('una cuenta del directorio que ya no aparece en la búsqueda se inactiva', async () => {
    const espia = vi.spyOn(clienteLdap(), 'listarPersonas');
    espia.mockResolvedValueOnce([persona({ usuario: 'sync.ana' })]);
    await entorno.baseDatos.prisma.usuario.create({
      data: {
        nombreUsuario: 'sync.fantasma',
        nombreCompleto: 'Persona Fantasma',
        origenAutenticacion: 'ldap',
        rolUsuario: {
          create: {
            rolId: (
              await entorno.baseDatos.prisma.rol.findUniqueOrThrow({ where: { clave: 'auditado' } })
            ).id,
          },
        },
      },
    });
    const respuesta = await sincronizar();
    expect(respuesta.cuerpo.datos).toMatchObject({ desactivadas: 1 });
    expect(
      (
        await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
          where: { nombreUsuario: 'sync.fantasma' },
        })
      ).activo,
    ).toBe(false);
  });

  it('una cuenta local con el mismo nombre no se toca y queda como conflicto', async () => {
    const rol = await entorno.baseDatos.prisma.rol.findUniqueOrThrow({
      where: { clave: 'auditor' },
    });
    await entorno.baseDatos.prisma.usuario.create({
      data: {
        nombreUsuario: 'sync.local',
        nombreCompleto: 'Cuenta Local',
        correo: 'local@coac.test',
        origenAutenticacion: 'local',
        rolUsuario: { create: { rolId: rol.id } },
      },
    });
    // sync.ana sigue en el directorio: si faltara, se daría de baja (lo prueba el caso de la cuenta ausente).
    vi.spyOn(clienteLdap(), 'listarPersonas').mockResolvedValueOnce([
      persona({ usuario: 'sync.ana' }),
      persona({ usuario: 'sync.local', nombreCompleto: 'Del Directorio' }),
    ]);

    const respuesta = await sincronizar();
    expect(respuesta.cuerpo.datos).toMatchObject({ conflictos: ['sync.local'] });
    const local = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'sync.local' },
    });
    expect(local).toMatchObject({
      origenAutenticacion: 'local',
      nombreCompleto: 'Cuenta Local',
      activo: true,
    });
  });

  it('si el directorio no responde, no da de baja a nadie', async () => {
    await entorno.baseDatos.prisma.usuario.update({
      where: { nombreUsuario: 'sync.ana' },
      data: { activo: true },
    });
    vi.spyOn(clienteLdap(), 'listarPersonas').mockRejectedValueOnce(
      new Error('connect ECONNREFUSED'),
    );
    const respuesta = await sincronizar();
    expect(respuesta.estado).toBe(500);
    expect(
      (
        await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
          where: { nombreUsuario: 'sync.ana' },
        })
      ).activo,
    ).toBe(true);
  });
});
