import type { ItemBandeja } from '@sigaud/shared';

/**
 * A qué pantalla pertenece cada pendiente. «Por aprobar» ya no es una pantalla propia (ADR-056): lo que espera una
 * acción de la persona vive en la pantalla de lo que se decide.
 */
export type SeccionDePendientes = 'paar' | 'informes' | 'hallazgos' | 'trimestral' | 'accesos';

const TIPOS_DEL_PAAR: ReadonlySet<ItemBandeja['tipo']> = new Set([
  'solicitud_cambio_plan',
  'programa_por_aprobar',
]);
const TIPOS_TRIMESTRALES: ReadonlySet<ItemBandeja['tipo']> = new Set([
  'trimestral_por_enviar',
  'trimestral_por_conocer',
]);
const TIPOS_DE_INFORMES: ReadonlySet<ItemBandeja['tipo']> = new Set([
  'informe_por_emitir',
  'informe_devuelto',
  'reunion_cierre_pendiente',
  'acuse_pendiente',
]);

/** Todo lo que no es del plan ni de un informe se decide sobre un hallazgo (o es del área auditada, como la encuesta). */
export function seccionDe(item: ItemBandeja): SeccionDePendientes {
  if (TIPOS_DEL_PAAR.has(item.tipo)) return 'paar';
  if (TIPOS_TRIMESTRALES.has(item.tipo)) return 'trimestral';
  if (item.tipo === 'revision_accesos_pendiente') return 'accesos';
  if (TIPOS_DE_INFORMES.has(item.tipo)) return 'informes';
  return 'hallazgos';
}

export const pendientesDe = (
  items: readonly ItemBandeja[],
  seccion: SeccionDePendientes,
): ItemBandeja[] => items.filter((item) => seccionDe(item) === seccion);

/** La sección que corresponde a una opción del menú, o `undefined` si esa opción no lleva contador. */
export function seccionDelMenu(clave: string): SeccionDePendientes | undefined {
  if (clave === 'paar') return 'paar';
  if (clave === 'informes') return 'informes';
  if (clave === 'trimestral') return 'trimestral';
  if (clave === 'revisionAccesos') return 'accesos';
  if (clave === 'hallazgos' || clave === 'misHallazgos') return 'hallazgos';
  return undefined;
}
