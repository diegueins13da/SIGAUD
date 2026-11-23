import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  Download,
  Eye,
  FileCheck2,
  FileSearch,
  FileUp,
  LogIn,
  Pencil,
  Play,
  Plus,
  PlugZap,
  RotateCw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  SkipForward,
  Trash2,
  Undo2,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Children, type ReactNode } from 'react';

/**
 * El ícono que acompaña a un botón según lo que dice su texto («Guardar», «Cancelar», «Enviar»…), para que la acción se
 * reconozca de un vistazo en toda la aplicación sin tener que elegir un ícono en cada pantalla. El orden importa: gana la
 * primera regla que coincide con el principio del texto, sin tildes ni mayúsculas.
 */
const REGLAS: readonly (readonly [RegExp, LucideIcon])[] = [
  [/^ya los guarde/, Check],
  [/^guardar/, Save],
  [/^(cancelar|cerrar|descartar)/, X],
  [/^(reintentar|volver a intentar|recalcular|actualizar)/, RotateCw],
  [/^(volver|elegir otro|anterior)/, ArrowLeft],
  [/^(continuar|siguiente)/, ArrowRight],
  [/^(analizar|ver que traeria|buscar)/, FileSearch],
  [
    /^(aprobar|aceptar|confirmar|validar|certificar|mantener|tomar conocimiento|dar acuse|entendido|conocer|registrar el acta)/,
    Check,
  ],
  [/^(devolver|revertir|retirar|reabrir)/, Undo2],
  [/^rechazar/, XCircle],
  [/^(eliminar|quitar|borrar)/, Trash2],
  [/^enviar/, Send],
  [/^(editar|modificar|cambiar)/, Pencil],
  [/^(agregar|crear|nuevo|nueva|solicitar|registrar|anadir)/, Plus],
  [/^emitir/, FileCheck2],
  [/^iniciar/, Play],
  [/^omitir/, SkipForward],
  [/^probar/, PlugZap],
  [/^(revisar|ver )/, Eye],
  [/^(descargar|exportar)/, Download],
  [/^importar/, FileUp],
  [/^ingresar/, LogIn],
  [/^(verificar|activar)/, ShieldCheck],
  [/^marcar/, CheckCheck],
  [/^configurar/, Settings],
];

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

/** El ícono de una acción por su texto, o `undefined` si no se reconoce (el botón queda solo con texto). */
export function iconoDeAccionPorTexto(texto: string): LucideIcon | undefined {
  const limpio = normalizar(texto);
  return REGLAS.find(([patron]) => patron.test(limpio))?.[1];
}

/** El texto de un botón, si es solo texto; si lleva otros elementos, no se adivina. */
export function textoDeHijos(hijos: ReactNode): string | undefined {
  const partes = Children.toArray(hijos);
  if (partes.length === 0 || !partes.every((p) => typeof p === 'string' || typeof p === 'number')) {
    return undefined;
  }
  return partes.join('');
}

/** El ícono automático de un botón con ese contenido. */
export function iconoAutomatico(hijos: ReactNode): ReactNode {
  const texto = textoDeHijos(hijos);
  if (texto === undefined) return undefined;
  const Icono = iconoDeAccionPorTexto(texto);
  return Icono ? <Icono size={16} aria-hidden="true" /> : undefined;
}
