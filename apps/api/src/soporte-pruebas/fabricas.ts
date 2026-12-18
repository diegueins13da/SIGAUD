import type { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';

/** Fábricas mínimas para las pruebas. No comparten estado entre pruebas (09 §2). */
const sufijoUnico = (): string => randomBytes(4).toString('hex');

export async function crearUsuario(
  prisma: PrismaClient,
  opciones: { nombreCompleto?: string } = {},
) {
  const sufijo = sufijoUnico();
  return prisma.usuario.create({
    data: {
      nombreUsuario: `usuario_${sufijo}`,
      nombreCompleto: opciones.nombreCompleto ?? `Persona ${sufijo}`,
    },
  });
}

export async function crearCargo(prisma: PrismaClient) {
  return prisma.cargo.create({ data: { area: `Área ${sufijoUnico()}`, denominacion: 'Jefatura' } });
}

export async function crearInforme(
  prisma: PrismaClient,
  opciones: { origen?: 'INF' | 'INT'; estado?: string } = {},
) {
  return prisma.informeAuditoria.create({
    data: {
      codigo: `INF-${sufijoUnico()}`,
      asunto: 'Informe de prueba',
      origen: opciones.origen ?? 'INF',
      estado: opciones.estado ?? 'borrador',
    },
  });
}

export async function crearHallazgo(
  prisma: PrismaClient,
  opciones: { informeId?: string; cargoId?: string; origen?: 'INF' | 'INT' } = {},
) {
  const informeId = opciones.informeId ?? (await crearInforme(prisma)).id;
  const cargoId = opciones.cargoId ?? (await crearCargo(prisma)).id;
  return prisma.hallazgo.create({
    data: {
      codigo: `H-${sufijoUnico()}`,
      informeId,
      origen: opciones.origen ?? 'INF',
      titulo: 'Hallazgo de prueba',
      riesgo: 'alto',
      cargoId,
      nombreLevantadoPor: 'Auditor de prueba',
    },
  });
}

export async function crearEntregable(
  prisma: PrismaClient,
  hallazgoId: string,
  estado = 'en_preparacion',
) {
  return prisma.entregableHallazgo.create({
    data: { hallazgoId, descripcion: 'Entregable de prueba', estado },
  });
}

/** Un área de la demostración: a ella pertenecen las personas que crean las pruebas (ADR-099). */
export async function areaDePrueba(prisma: PrismaClient): Promise<string> {
  const area = await prisma.cargo.findFirstOrThrow({
    where: { eliminadoEn: null },
    orderBy: { area: 'asc' },
    select: { id: true },
  });
  return area.id;
}
