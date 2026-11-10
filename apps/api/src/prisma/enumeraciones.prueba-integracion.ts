import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as compartido from '@sigaud/shared';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../soporte-pruebas/base-datos.js';

let baseDatos: BaseDatosPrueba;

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
}, 60_000);

afterAll(async () => {
  await baseDatos.eliminar();
});

/** Pares [restricción CHECK de la base de datos, enumeración de packages/shared]. */
const RESTRICCIONES_DE_ENUMERACION: readonly (readonly [string, readonly string[]])[] = [
  ['usuarios_origen_autenticacion', compartido.ORIGENES_AUTENTICACION],
  ['puntos_escala_riesgo_eje', compartido.EJES_ESCALA_RIESGO],
  ['niveles_riesgo_color', compartido.COLORES_NIVEL_RIESGO],
  ['definiciones_indicador_operador', compartido.OPERADORES_INDICADOR],
  ['definiciones_indicador_tipo', compartido.TIPOS_INDICADOR],
  ['reglas_alerta_clave', compartido.CLAVES_REGLA_ALERTA],
  ['detalles_revision_acceso_decision', compartido.DECISIONES_REVISION_ACCESO],
  ['planes_auditoria_estado', compartido.ESTADOS_PLAN],
  ['actividades_plan_tipo', compartido.TIPOS_ACTIVIDAD],
  ['actividades_plan_estado', compartido.ESTADOS_ACTIVIDAD],
  ['solicitudes_cambio_plan_tipo', compartido.TIPOS_SOLICITUD_CAMBIO],
  ['solicitudes_cambio_plan_estado', compartido.ESTADOS_SOLICITUD_CAMBIO],
  ['informes_auditoria_origen', compartido.ORIGENES_INFORME],
  ['informes_auditoria_estado', compartido.ESTADOS_INFORME],
  ['papeles_trabajo_tipo', compartido.TIPOS_ADJUNTO],
  ['evidencias_tipo', compartido.TIPOS_ADJUNTO],
  ['distribuciones_informe_destinatario', compartido.DESTINATARIOS_DISTRIBUCION],
  ['informes_trimestrales_estado', compartido.ESTADOS_INFORME_TRIMESTRAL],
  ['hallazgos_origen', compartido.ORIGENES_INFORME],
  ['hallazgos_riesgo', compartido.RIESGOS_HALLAZGO],
  ['hallazgos_estado', compartido.ESTADOS_HALLAZGO],
  ['entregables_hallazgo_estado', compartido.ESTADOS_ENTREGABLE],
  ['planes_accion_postura', compartido.POSTURAS_AUDITADO],
  ['planes_accion_estado', compartido.ESTADOS_PLAN_ACCION],
  ['riesgos_asumidos_estado', compartido.ESTADOS_RIESGO_ASUMIDO],
  ['reprogramaciones_nivel', compartido.NIVELES_REPROGRAMACION],
  ['reprogramaciones_estado', compartido.ESTADOS_REPROGRAMACION],
  ['verificaciones_posteriores_resultado', compartido.RESULTADOS_VERIFICACION],
  ['archivos_almacenamiento', compartido.ALMACENAMIENTOS_ARCHIVO],
  ['mensajes_salida_estado', compartido.ESTADOS_MENSAJE_SALIDA],
  ['importaciones_tipo', compartido.TIPOS_IMPORTACION],
];

/** Extrae los textos entre comillas de la definición de una restricción CHECK. */
function extraerValores(definicion: string): string[] {
  return [...definicion.matchAll(/'([^']+)'::text/g)].map((coincidencia) => coincidencia[1] ?? '');
}

async function definicionDeRestriccion(nombre: string): Promise<string | undefined> {
  const filas = await baseDatos.prisma.$queryRaw<{ definicion: string }[]>`
    SELECT pg_get_constraintdef(oid) AS definicion FROM pg_constraint WHERE conname = ${nombre}`;
  return filas[0]?.definicion;
}

describe('enumeraciones de packages/shared y CHECK de la base de datos', () => {
  it.each(RESTRICCIONES_DE_ENUMERACION)(
    '%s coincide con la enumeración compartida',
    async (restriccion, valores) => {
      const definicion = await definicionDeRestriccion(restriccion);
      expect(definicion, `la restricción ${restriccion} no existe`).toBeDefined();
      expect([...new Set(extraerValores(definicion ?? ''))].sort()).toEqual([...valores].sort());
    },
  );

  it('las claves de rol base coinciden con el CHECK de roles', async () => {
    const definicion = await definicionDeRestriccion('roles_formato_clave');
    const encontradas = extraerValores(definicion ?? '').filter((valor) => !valor.startsWith('^'));
    expect(encontradas.sort()).toEqual([...compartido.CLAVES_ROL_BASE].sort());
  });
});
