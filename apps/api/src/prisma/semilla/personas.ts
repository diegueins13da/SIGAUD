import { hash } from '@node-rs/argon2';
import { CLAVES_ROL_BASE, type ClaveRolBase } from '@sigaud/shared';
import { correoDemo, fecha, sumarDias, type ContextoSemilla } from './contexto.js';
import type { CodigoEquipo } from './datos-plan-2027.js';

/** Contraseña de todas las cuentas de demostración. Nunca se usa fuera de la semilla. */
export const CONTRASENA_DEMO = 'demo';

const ROLES_BASE: Record<ClaveRolBase, { nombre: string; descripcion: string }> = {
  auditor: {
    nombre: 'Auditor',
    descripcion: 'Integrante del equipo de auditoría bajo la Jefatura',
  },
  jefatura_auditoria: {
    nombre: 'Auditoría Interna (Jefatura)',
    descripcion: 'Aprueba el PAAR, emite informes y administra la configuración de auditoría',
  },
  auditado: {
    nombre: 'Auditado',
    descripcion: 'Titular de un cargo que responde los hallazgos',
  },
  gerencia: {
    nombre: 'Gerencia General',
    descripcion: 'Consulta, aprueba riesgos asumidos y reprogramaciones de tercer nivel',
  },
  organo_aprobador: {
    nombre: 'Consejo de Vigilancia',
    descripcion: 'Órgano aprobador: toma conocimiento de riesgos asumidos e informes trimestrales',
  },
  administrador: {
    nombre: 'Administrador',
    descripcion:
      'Administra usuarios, correo, almacenamiento y autenticación; sin acceso a auditoría',
  },
};

interface UsuarioDemo {
  readonly nombreUsuario: string;
  readonly nombreCompleto: string;
  readonly rol: ClaveRolBase;
  /** Código del integrante del equipo de auditoría que representa, si lo es. */
  readonly codigoEquipo?: CodigoEquipo;
}

const USUARIOS_DEMO: readonly UsuarioDemo[] = [
  { nombreUsuario: 'admin', nombreCompleto: 'Marcelo Andrade', rol: 'administrador' },
  {
    nombreUsuario: 'pvega',
    nombreCompleto: 'Paola Vega',
    rol: 'jefatura_auditoria',
    codigoEquipo: 'JA',
  },
  { nombreUsuario: 'rparedes', nombreCompleto: 'Rosa Paredes', rol: 'auditor', codigoEquipo: 'A1' },
  {
    nombreUsuario: 'mcastillo',
    nombreCompleto: 'Mauricio Castillo',
    rol: 'auditor',
    codigoEquipo: 'A2',
  },
  { nombreUsuario: 'amolina', nombreCompleto: 'Andrés Molina', rol: 'auditor', codigoEquipo: 'AI' },
  { nombreUsuario: 'crios', nombreCompleto: 'Carolina Ríos', rol: 'auditado' },
  { nombreUsuario: 'enavarrete', nombreCompleto: 'Esteban Navarrete', rol: 'auditado' },
  { nombreUsuario: 'gortiz', nombreCompleto: 'Gabriela Ortiz', rol: 'auditado' },
  { nombreUsuario: 'psalazar', nombreCompleto: 'Patricio Salazar', rol: 'auditado' },
  { nombreUsuario: 'vchavez', nombreCompleto: 'Verónica Chávez', rol: 'auditado' },
  { nombreUsuario: 'fyanez', nombreCompleto: 'Fernando Yánez', rol: 'auditado' },
  { nombreUsuario: 'gerencia', nombreCompleto: 'Héctor Benítez', rol: 'gerencia' },
  { nombreUsuario: 'consejo', nombreCompleto: 'Lucía Maldonado', rol: 'organo_aprobador' },
];

const EQUIPO: Record<CodigoEquipo, { nombre: string; puesto: string; especialidad: string }> = {
  JA: {
    nombre: 'Paola Vega',
    puesto: 'Jefa de Auditoría Interna',
    especialidad: 'Gobierno y riesgos',
  },
  A1: { nombre: 'Rosa Paredes', puesto: 'Auditora 1', especialidad: 'Crédito y finanzas' },
  A2: {
    nombre: 'Mauricio Castillo',
    puesto: 'Auditor 2',
    especialidad: 'Operaciones y cumplimiento',
  },
  AI: {
    nombre: 'Andrés Molina',
    puesto: 'Auditor informático',
    especialidad: 'Tecnología y ciberseguridad',
  },
};

interface CargoDemo {
  readonly area: string;
  readonly denominacion: string;
  readonly titular: { nombre: string; correo: string; usuario?: string };
}

const CARGOS_DEMO: readonly CargoDemo[] = [
  {
    area: 'Jefatura de TI',
    denominacion: 'Jefe de Tecnología',
    titular: { nombre: 'Carolina Ríos', correo: correoDemo('crios'), usuario: 'crios' },
  },
  {
    area: 'Gerencia de Negocios',
    denominacion: 'Gerente de Negocios',
    titular: {
      nombre: 'Esteban Navarrete',
      correo: correoDemo('enavarrete'),
      usuario: 'enavarrete',
    },
  },
  {
    area: 'Jefatura de Cobranzas',
    denominacion: 'Jefa de Cobranzas',
    titular: { nombre: 'Gabriela Ortiz', correo: correoDemo('gortiz'), usuario: 'gortiz' },
  },
  {
    area: 'Gerencia Financiera',
    denominacion: 'Gerente Financiero',
    titular: { nombre: 'Patricio Salazar', correo: correoDemo('psalazar'), usuario: 'psalazar' },
  },
  {
    area: 'Oficial de Cumplimiento',
    denominacion: 'Oficial de Cumplimiento',
    titular: { nombre: 'Verónica Chávez', correo: correoDemo('vchavez'), usuario: 'vchavez' },
  },
  {
    area: 'Contador General',
    denominacion: 'Contador General',
    titular: { nombre: 'Fernando Yánez', correo: correoDemo('fyanez'), usuario: 'fyanez' },
  },
];

/** Roles, usuarios, equipo de auditoría, cargos con sus titulares y una suplencia vigente. */
export async function sembrarPersonas(contexto: ContextoSemilla): Promise<void> {
  const { prisma, hoy } = contexto;

  const rolesPorClave: Record<string, string> = {};
  for (const clave of CLAVES_ROL_BASE) {
    const rol = await prisma.rol.create({ data: { clave, ...ROLES_BASE[clave] } });
    rolesPorClave[clave] = rol.id;
  }

  // Una sola vez: el hash de argon2id es costoso y todas las cuentas comparten la contraseña.
  const hashContrasena = await hash(CONTRASENA_DEMO, {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  for (const demo of USUARIOS_DEMO) {
    const usuario = await prisma.usuario.create({
      data: {
        nombreUsuario: demo.nombreUsuario,
        nombreCompleto: demo.nombreCompleto,
        correo: correoDemo(demo.nombreUsuario),
        hashContrasena,
      },
    });
    contexto.usuarios[demo.nombreUsuario] = usuario.id;
    const rolId = rolesPorClave[demo.rol];
    if (!rolId) throw new Error(`Rol base no sembrado: ${demo.rol}`);
    await prisma.rolUsuario.create({ data: { usuarioId: usuario.id, rolId } });

    if (demo.codigoEquipo) {
      const integrante = await prisma.integranteEquipoAuditoria.create({
        data: { codigo: demo.codigoEquipo, ...EQUIPO[demo.codigoEquipo], usuarioId: usuario.id },
      });
      contexto.integrantes[demo.codigoEquipo] = integrante.id;
    }
  }

  for (const demo of CARGOS_DEMO) {
    const cargo = await prisma.cargo.create({
      data: {
        area: demo.area,
        denominacion: demo.denominacion,
        aliasCorreo: correoDemo(
          demo.area.toLowerCase().replaceAll(' ', '.').normalize('NFD').replace(/\p{M}/gu, ''),
        ),
        nombreJefe: 'Héctor Benítez',
        correoJefe: correoDemo('gerencia'),
      },
    });
    contexto.cargos[demo.area] = cargo.id;
    const usuarioId = demo.titular.usuario ? contexto.usuarios[demo.titular.usuario] : undefined;
    await prisma.titularCargo.create({
      data: {
        cargoId: cargo.id,
        nombreTitular: demo.titular.nombre,
        correoTitular: demo.titular.correo,
        desde: fecha('2024-01-02'),
        ...(usuarioId ? { usuarioId } : {}),
      },
    });
  }

  // Suplencia vigente: mientras el Gerente Financiero está de vacaciones, sus alertas van al suplente.
  const cargoFinanciero = contexto.cargos['Gerencia Financiera'];
  if (!cargoFinanciero) throw new Error('Cargo financiero no sembrado');
  await prisma.suplencia.create({
    data: {
      cargoId: cargoFinanciero,
      nombre: 'Iván Lema',
      correo: correoDemo('ilema'),
      desde: sumarDias(hoy, -3),
      hasta: sumarDias(hoy, 11),
    },
  });
}
