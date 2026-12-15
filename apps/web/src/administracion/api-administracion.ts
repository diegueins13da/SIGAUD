import type {
  EntradaConfiguracionRespaldos,
  RespuestaConfiguracionRespaldos,
  ResultadoVerificacionRespaldo,
  ResumenRespaldo,
  EntradaGuardarAutenticacion,
  EntradaProbarLdap,
  RespuestaAutenticacion,
  EntradaActualizarReglaAlerta,
  EntradaActualizarUsuario,
  EntradaAlmacenamientoAdministracion,
  EntradaCrearUsuario,
  EntradaProbarSmtp,
  EntradaSmtpAdministracion,
  RespuestaAlmacenamiento,
  RespuestaReglaAlerta,
  RespuestaResponsabilidades,
  RespuestaRolAdministracion,
  RespuestaSistema,
  RespuestaSmtp,
  RespuestaUsuario,
  ResultadoPruebaAdministracion,
  ResultadoSincronizacionDirectorio,
} from '@sigaud/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '../api/cliente';

const BASE = '/api/v1/administracion';

// ───── Usuarios ─────

const CLAVE_USUARIOS = ['administracion', 'usuarios'] as const;

export const useUsuarios = () =>
  useQuery({
    queryKey: CLAVE_USUARIOS,
    queryFn: () => solicitar<RespuestaUsuario[]>('GET', `${BASE}/usuarios`),
  });

export const useRolesAdministracion = () =>
  useQuery({
    queryKey: ['administracion', 'roles'],
    queryFn: () => solicitar<RespuestaRolAdministracion[]>('GET', `${BASE}/roles`),
  });

/** Un cambio sobre los usuarios recarga la lista completa. */
function useCambioUsuarios<Entrada, Salida = unknown>(
  accion: (entrada: Entrada) => Promise<Salida>,
) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSettled: async () => {
      await cliente.invalidateQueries({ queryKey: CLAVE_USUARIOS });
      // Crear una persona con área la deja como titular: los cargos cambian junto con los usuarios.
      await cliente.invalidateQueries({ queryKey: ['administracion', 'cargos'] });
    },
  });
}

export const useCrearUsuario = () =>
  useCambioUsuarios((cuerpo: EntradaCrearUsuario) =>
    solicitar<{ id: string }>('POST', `${BASE}/usuarios`, { cuerpo }),
  );

/** Botón «Sincronizar desde AD»: trae ahora las personas del directorio (sin esperar al intervalo). */
export const useSincronizarDirectorio = () =>
  useCambioUsuarios(() =>
    solicitar<ResultadoSincronizacionDirectorio>('POST', `${BASE}/usuarios/sincronizar-directorio`),
  );

export const useActualizarUsuario = () =>
  useCambioUsuarios(({ id, ...cuerpo }: { id: string } & EntradaActualizarUsuario) =>
    solicitar('PATCH', `${BASE}/usuarios/${id}`, { cuerpo }),
  );

/** Reemplazo de la persona en un área: lo que se elige en la ventana de baja. */
export interface ReemplazoDeArea {
  cargoId: string;
  usuarioId: string;
}

/** Lo que la persona tiene a su cargo hoy (áreas con hallazgos abiertos, suplencias), para resolverlo antes de la baja. */
export const useResponsabilidades = (id: string) =>
  useQuery({
    queryKey: ['administracion', 'usuarios', id, 'responsabilidades'],
    queryFn: () =>
      solicitar<RespuestaResponsabilidades>('GET', `${BASE}/usuarios/${id}/responsabilidades`),
  });

export const useDeshabilitarUsuario = () =>
  useCambioUsuarios(
    ({
      id,
      motivo,
      reemplazos = [],
    }: {
      id: string;
      motivo: string;
      reemplazos?: ReemplazoDeArea[];
    }) =>
      solicitar('POST', `${BASE}/usuarios/${id}/deshabilitar`, { cuerpo: { motivo, reemplazos } }),
  );

export const useHabilitarUsuario = () =>
  useCambioUsuarios((id: string) => solicitar('POST', `${BASE}/usuarios/${id}/habilitar`));

export const useCerrarSesiones = () =>
  useCambioUsuarios((id: string) =>
    solicitar<{ cerradas: number }>('POST', `${BASE}/usuarios/${id}/cerrar-sesiones`),
  );

export const useRestablecerDobleFactor = () =>
  useCambioUsuarios((id: string) =>
    solicitar('POST', `${BASE}/usuarios/${id}/restablecer-doble-factor`),
  );

export const useEnviarEnlaceContrasena = () =>
  useCambioUsuarios((id: string) =>
    solicitar('POST', `${BASE}/usuarios/${id}/enviar-enlace-contrasena`),
  );

export const useEliminarUsuario = () =>
  useCambioUsuarios(
    ({
      id,
      motivo,
      reemplazos = [],
    }: {
      id: string;
      motivo: string;
      reemplazos?: ReemplazoDeArea[];
    }) => solicitar('DELETE', `${BASE}/usuarios/${id}`, { cuerpo: { motivo, reemplazos } }),
  );

// ───── Correo, almacenamiento y autenticación ─────

export const useSmtp = () =>
  useQuery({
    queryKey: ['administracion', 'smtp'],
    queryFn: () => solicitar<RespuestaSmtp>('GET', `${BASE}/configuracion/smtp`),
  });

export function useGuardarSmtp() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaSmtpAdministracion) =>
      solicitar('PUT', `${BASE}/configuracion/smtp`, { cuerpo }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['administracion'] }),
  });
}

export const useProbarSmtp = () =>
  useMutation({
    mutationFn: (cuerpo: EntradaProbarSmtp) =>
      solicitar<ResultadoPruebaAdministracion>('POST', `${BASE}/configuracion/smtp/probar`, {
        cuerpo,
      }),
  });

export const useAlmacenamiento = () =>
  useQuery({
    queryKey: ['administracion', 'almacenamiento'],
    queryFn: () =>
      solicitar<RespuestaAlmacenamiento>('GET', `${BASE}/configuracion/almacenamiento`),
  });

export function useGuardarAlmacenamiento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaAlmacenamientoAdministracion) =>
      solicitar('PUT', `${BASE}/configuracion/almacenamiento`, { cuerpo }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['administracion'] }),
  });
}

export const useProbarAlmacenamiento = () =>
  useMutation({
    mutationFn: (raiz: string) =>
      solicitar<ResultadoPruebaAdministracion>(
        'POST',
        `${BASE}/configuracion/almacenamiento/probar`,
        { cuerpo: { raiz } },
      ),
  });

export const useAutenticacion = () =>
  useQuery({
    queryKey: ['administracion', 'autenticacion'],
    queryFn: () => solicitar<RespuestaAutenticacion>('GET', `${BASE}/configuracion/autenticacion`),
  });

export function useGuardarAutenticacion() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaGuardarAutenticacion) =>
      solicitar('PUT', `${BASE}/configuracion/autenticacion`, { cuerpo }),
    onSettled: async () => {
      await cliente.invalidateQueries({ queryKey: ['administracion'] });
      await cliente.invalidateQueries({ queryKey: ['autenticacion', 'proveedores'] });
    },
  });
}

export const useProbarLdap = () =>
  useMutation({
    mutationFn: (cuerpo: EntradaProbarLdap) =>
      solicitar<ResultadoPruebaAdministracion>(
        'POST',
        `${BASE}/configuracion/autenticacion/ldap/probar`,
        { cuerpo },
      ),
  });

// ───── Reglas de alerta y estado del sistema ─────

export const useReglasAlerta = () =>
  useQuery({
    queryKey: ['administracion', 'reglas-alerta'],
    queryFn: () => solicitar<RespuestaReglaAlerta[]>('GET', `${BASE}/reglas-alerta`),
  });

export function useGuardarReglaAlerta() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ clave, ...cuerpo }: { clave: string } & EntradaActualizarReglaAlerta) =>
      solicitar('PUT', `${BASE}/reglas-alerta/${clave}`, { cuerpo }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['administracion', 'reglas-alerta'] }),
  });
}

export const useEstadoSistema = () =>
  useQuery({
    queryKey: ['administracion', 'sistema'],
    queryFn: () => solicitar<RespuestaSistema>('GET', `${BASE}/sistema`),
  });

export function useReintentarCorreos() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: () =>
      solicitar<{ reencolados: number }>('POST', `${BASE}/sistema/correo/reintentar`),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['administracion', 'sistema'] }),
  });
}

// ───── Respaldos (T-704) ─────

export const useConfiguracionRespaldos = () =>
  useQuery({
    queryKey: ['administracion', 'respaldos', 'configuracion'],
    queryFn: () =>
      solicitar<RespuestaConfiguracionRespaldos>('GET', `${BASE}/configuracion/respaldos`),
  });

export const useRespaldos = () =>
  useQuery({
    queryKey: ['administracion', 'respaldos', 'lista'],
    queryFn: () => solicitar<ResumenRespaldo[]>('GET', `${BASE}/respaldos`),
  });

export function useGuardarConfiguracionRespaldos() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cuerpo: EntradaConfiguracionRespaldos) =>
      solicitar('PUT', `${BASE}/configuracion/respaldos`, { cuerpo }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['administracion', 'respaldos'] }),
  });
}

export function useCrearRespaldo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: () => solicitar<ResumenRespaldo>('POST', `${BASE}/respaldos`),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['administracion', 'respaldos'] }),
  });
}

export const useVerificarRespaldo = () =>
  useMutation({
    mutationFn: (id: string) =>
      solicitar<ResultadoVerificacionRespaldo>('POST', `${BASE}/respaldos/${id}/verificar`),
  });
