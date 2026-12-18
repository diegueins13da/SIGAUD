import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  ClaveRolBase,
  EntradaCuentaInstalacion,
  EntradaOpcionalInstalacion,
  EntradaOrganizacionInstalacion,
} from '@sigaud/shared';
import type { CifradoServicio } from '../../comun/cifrado.js';
import { ErrorAplicacion, ErrorDeConflicto, ErrorDeNegocio } from '../../comun/errores.js';
import { cargarConfiguracionPorDefecto } from '../../prisma/configuracion-por-defecto.js';
import type { ContrasenasServicio } from '../autenticacion/contrasenas.servicio.js';
import { valorConfiguracionSmtp } from './opcional-instalacion.js';

/** Quien figura como autor en la bitácora de las acciones del asistente. */
const NOMBRE_ACTOR_ASISTENTE = 'Asistente de instalación';
const TIEMPO_MAXIMO_TRANSACCION_MS = 60_000;

async function registrarEnBitacora(
  cliente: Prisma.TransactionClient,
  accion: string,
  entidad: string,
  entidadId: string,
  despues: Prisma.InputJsonValue,
  ip: string | undefined,
): Promise<void> {
  await cliente.bitacora.create({
    data: {
      accion,
      entidad,
      entidadId,
      despues,
      nombreActor: NOMBRE_ACTOR_ASISTENTE,
      ...(ip !== undefined ? { ip } : {}),
    },
  });
}

/**
 * Paso 5: crea (o actualiza, si se repite el paso) la cooperativa y carga la configuración por
 * defecto: roles, escala 5×5, niveles, indicadores, reglas de alerta y autenticación (04 §7). Todo
 * es editable después desde Configuración; la carga solo ocurre una vez.
 */
export async function guardarOrganizacion(
  cliente: PrismaClient,
  entrada: EntradaOrganizacionInstalacion,
  ip: string | undefined,
): Promise<void> {
  await cliente.$transaction(
    async (tx) => {
      const datos = {
        nombre: entrada.nombre,
        nombreCorto: entrada.nombreCorto ?? null,
        ruc: entrada.ruc ?? null,
        ciudad: entrada.ciudad ?? null,
        segmento: entrada.segmento ?? null,
        siglaEnteControl: entrada.siglaEnteControl,
        nombreEnteControl: entrada.nombreEnteControl ?? null,
      };
      await tx.organizacion.upsert({
        where: { id: 1 },
        create: { id: 1, ...datos },
        update: datos,
      });

      // Los roles base y la configuración por defecto se cargan una vez; el rol Usuario puede venir de la migración (ADR-099).
      if ((await tx.configuracionAuditoria.count()) === 0) {
        await cargarConfiguracionPorDefecto(tx, { zonaHoraria: entrada.zonaHoraria });
      } else {
        await tx.configuracionSistema.upsert({
          where: { clave: 'zona_horaria' },
          create: { clave: 'zona_horaria', valor: entrada.zonaHoraria },
          update: { valor: entrada.zonaHoraria },
        });
      }
      await registrarEnBitacora(
        tx,
        'instalacion.organizacion_configurada',
        'organizacion',
        '1',
        { nombre: entrada.nombre, siglaEnteControl: entrada.siglaEnteControl },
        ip,
      );
    },
    { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
  );
}

/**
 * Pasos 6 y 7: crea la cuenta del Administrador o de la Jefatura de Auditoría con la contraseña que
 * eligió quien instala. Si el paso se repite, actualiza la cuenta que el asistente ya había creado.
 * Una misma persona no puede tener los dos roles (UN_ROL_POR_PERSONA, 02 §3). Devuelve el id.
 */
export async function guardarCuenta(
  cliente: PrismaClient,
  contrasenas: ContrasenasServicio,
  claveRol: Extract<ClaveRolBase, 'administrador' | 'jefatura_auditoria'>,
  entrada: EntradaCuentaInstalacion,
  idPrevio: string | undefined,
  ip: string | undefined,
): Promise<string> {
  contrasenas.validarPolitica(entrada.contrasena, {
    nombreUsuario: entrada.nombreUsuario,
    nombreCompleto: entrada.nombreCompleto,
  });
  const hashContrasena = await contrasenas.cifrar(entrada.contrasena);

  return cliente.$transaction(
    async (tx) => {
      const rol = await tx.rol.findUnique({ where: { clave: claveRol } });
      if (!rol) {
        throw new ErrorAplicacion(
          'INSTALACION_INCOMPLETA',
          'Faltan los roles base: complete antes el paso de la cooperativa',
        );
      }
      const datos = {
        nombreUsuario: entrada.nombreUsuario,
        nombreCompleto: entrada.nombreCompleto,
        correo: entrada.correo,
        hashContrasena,
        // Quien administra el sistema debe configurar el doble factor en su primer ingreso (10 §3.4).
        requiereDobleFactor: claveRol === 'administrador',
      };

      const existente = await tx.usuario.findUnique({
        where: { nombreUsuario: entrada.nombreUsuario },
        include: { rolUsuario: true },
      });
      let usuarioId: string;
      if (existente) {
        if (existente.rolUsuario && existente.rolUsuario.rolId !== rol.id) {
          throw new ErrorDeNegocio(
            'UN_ROL_POR_PERSONA',
            'Ese usuario ya tiene otro rol en la instalación',
          );
        }
        // Solo se reutiliza la cuenta que creó este asistente y nadie ha usado todavía.
        if (existente.id !== idPrevio && existente.ultimoIngresoEn !== null) {
          throw new ErrorDeConflicto('DUPLICADO', 'Ya existe un usuario con ese nombre');
        }
        await tx.usuario.update({ where: { id: existente.id }, data: datos });
        usuarioId = existente.id;
      } else if (idPrevio !== undefined) {
        // La persona cambió el nombre de usuario al repetir el paso.
        await tx.usuario.update({ where: { id: idPrevio }, data: datos });
        usuarioId = idPrevio;
      } else {
        usuarioId = (await tx.usuario.create({ data: datos })).id;
      }
      await tx.rolUsuario.upsert({
        where: { usuarioId },
        create: { usuarioId, rolId: rol.id },
        update: {},
      });

      if (claveRol === 'jefatura_auditoria') {
        // La Jefatura figura en el equipo de auditoría para poder elaborar y aprobar el PAAR.
        await tx.integranteEquipoAuditoria.upsert({
          where: { codigo: 'AI' },
          create: {
            codigo: 'AI',
            nombre: entrada.nombreCompleto,
            puesto: 'Jefatura de Auditoría Interna',
            usuarioId,
          },
          update: { nombre: entrada.nombreCompleto, usuarioId },
        });
      }

      await registrarEnBitacora(
        tx,
        claveRol === 'administrador'
          ? 'instalacion.administrador_creado'
          : 'instalacion.jefatura_creada',
        'usuarios',
        usuarioId,
        { nombreUsuario: entrada.nombreUsuario, correo: entrada.correo },
        ip,
      );
      return usuarioId;
    },
    { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
  );
}

/** Último paso: guarda el correo y el NAS probados en el paso opcional y deja constancia de que terminó. */
export async function guardarOpcionalYFinalizar(
  cliente: PrismaClient,
  opcional: EntradaOpcionalInstalacion | undefined,
  cifrado: CifradoServicio,
  urlPublica: string,
  ip: string | undefined,
): Promise<void> {
  await cliente.$transaction(async (tx) => {
    if (opcional?.smtp) {
      const valor = valorConfiguracionSmtp(opcional.smtp, cifrado);
      await tx.configuracionSistema.upsert({
        where: { clave: 'smtp' },
        create: { clave: 'smtp', valor, cifrado: true },
        update: { valor, cifrado: true },
      });
    }
    if (opcional?.nas) {
      const valor = { raiz: opcional.nas.raiz };
      await tx.configuracionSistema.upsert({
        where: { clave: 'almacenamiento' },
        create: { clave: 'almacenamiento', valor },
        update: { valor },
      });
    }
    await registrarEnBitacora(
      tx,
      'instalacion.finalizada',
      'organizacion',
      '1',
      {
        urlPublica,
        correoConfigurado: opcional?.smtp !== undefined,
        almacenamientoConfigurado: opcional?.nas !== undefined,
      },
      ip,
    );
  });
}
