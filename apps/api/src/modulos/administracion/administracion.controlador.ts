import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import {
  esquemaActualizarReglaAlerta,
  esquemaActualizarUsuario,
  esquemaAlmacenamientoAdministracion,
  esquemaGuardarAutenticacion,
  esquemaProbarLdap,
  esquemaCrearUsuario,
  esquemaIdentificador,
  esquemaBajaUsuario,
  esquemaProbarAlmacenamiento,
  esquemaProbarSmtp,
  esquemaSmtpAdministracion,
  type EntradaGuardarAutenticacion,
  type EntradaProbarLdap,
  type EntradaActualizarReglaAlerta,
  type EntradaActualizarUsuario,
  type EntradaAlmacenamientoAdministracion,
  type EntradaCrearUsuario,
  type EntradaBajaUsuario,
  type EntradaProbarSmtp,
  type EntradaSmtpAdministracion,
} from '@sigaud/shared';
import { z } from 'zod';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso, RequiereReautenticacion } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { ConfiguracionSistemaAdminServicio } from './configuracion-sistema-admin.servicio.js';
import { ReglasAlertaAdminServicio } from './reglas-alerta-admin.servicio.js';
import { SincronizacionDirectorioServicio } from './sincronizacion-directorio.servicio.js';
import { UsuariosAdminServicio } from './usuarios-admin.servicio.js';

const identificador = () => new TuberiaZod(esquemaIdentificador, '(identificador)');
const claveDeRegla = () => new TuberiaZod(z.string().regex(/^[a-z_]{3,60}$/));

/** Usuarios y roles (RF-100, SoD-1). Las acciones que cambian el acceso de otra persona piden reautenticación. */
@Controller('administracion')
export class AdministracionUsuariosControlador {
  constructor(
    private readonly usuarios: UsuariosAdminServicio,
    private readonly sincronizacion: SincronizacionDirectorioServicio,
  ) {}

  @RequierePermiso('responsables.administrar')
  @Get('usuarios')
  async listar() {
    return { datos: await this.usuarios.listar() };
  }

  /** Botón «Sincronizar desde AD»: trae ahora las personas del directorio, sin esperar al intervalo. */
  @RequierePermiso('sistema.administrar')
  @Post('usuarios/sincronizar-directorio')
  @HttpCode(200)
  async sincronizarDirectorio(@ActorActual() actor: Actor) {
    return { datos: await this.sincronizacion.sincronizar(actor) };
  }

  @RequierePermiso('responsables.administrar')
  @Get('roles')
  async roles() {
    return { datos: await this.usuarios.roles() };
  }

  @RequierePermiso('usuarios.crear_local')
  @Post('usuarios')
  async crear(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCrearUsuario)) entrada: EntradaCrearUsuario,
  ) {
    return { datos: { id: await this.usuarios.crear(entrada, actor) } };
  }

  @RequierePermiso('sistema.administrar')
  @Patch('usuarios/:id')
  @HttpCode(204)
  async actualizar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarUsuario)) entrada: EntradaActualizarUsuario,
  ): Promise<void> {
    await this.usuarios.actualizar(id, entrada, actor);
  }

  /** Lo que la persona tiene a su cargo (áreas con hallazgos abiertos, suplencias): lo que hay que resolver antes de la baja. */
  @RequierePermiso('sistema.administrar')
  @Get('usuarios/:id/responsabilidades')
  async responsabilidades(@Param('id', identificador()) id: string) {
    return { datos: await this.usuarios.responsabilidades(id) };
  }

  @RequierePermiso('sistema.administrar')
  @Post('usuarios/:id/deshabilitar')
  @HttpCode(204)
  async deshabilitar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaBajaUsuario)) entrada: EntradaBajaUsuario,
  ): Promise<void> {
    await this.usuarios.deshabilitar(id, entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post('usuarios/:id/habilitar')
  @HttpCode(204)
  async habilitar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.usuarios.habilitar(id, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post('usuarios/:id/cerrar-sesiones')
  @HttpCode(200)
  async cerrarSesiones(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    return { datos: { cerradas: await this.usuarios.cerrarSesiones(id, actor) } };
  }

  @RequierePermiso('sistema.administrar')
  @RequiereReautenticacion()
  @Post('usuarios/:id/restablecer-doble-factor')
  @HttpCode(204)
  async restablecerDobleFactor(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.usuarios.restablecerDobleFactor(id, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post('usuarios/:id/enviar-enlace-contrasena')
  @HttpCode(204)
  async enviarEnlace(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.usuarios.enviarEnlaceDeContrasena(id, actor);
  }

  @RequierePermiso('sistema.administrar')
  @RequiereReautenticacion()
  @Delete('usuarios/:id')
  @HttpCode(204)
  async eliminar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaBajaUsuario)) entrada: EntradaBajaUsuario,
  ): Promise<void> {
    await this.usuarios.eliminar(id, entrada, actor);
  }
}

/** Correo, almacenamiento y autenticación (RF-102 a RF-104), reglas de alerta y estado del sistema. */
@Controller('administracion')
export class AdministracionSistemaControlador {
  constructor(
    private readonly configuracion: ConfiguracionSistemaAdminServicio,
    private readonly reglas: ReglasAlertaAdminServicio,
  ) {}

  // Correo saliente
  @RequierePermiso('sistema.administrar')
  @Get('configuracion/smtp')
  async obtenerSmtp() {
    return { datos: await this.configuracion.obtenerSmtp() };
  }

  @RequierePermiso('sistema.administrar')
  @RequiereReautenticacion()
  @Put('configuracion/smtp')
  @HttpCode(204)
  async guardarSmtp(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaSmtpAdministracion)) entrada: EntradaSmtpAdministracion,
  ): Promise<void> {
    await this.configuracion.guardarSmtp(entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post('configuracion/smtp/probar')
  @HttpCode(200)
  async probarSmtp(@Body(new TuberiaZod(esquemaProbarSmtp)) entrada: EntradaProbarSmtp) {
    return { datos: await this.configuracion.probarSmtp(entrada) };
  }

  // Almacenamiento
  @RequierePermiso('sistema.administrar')
  @Get('configuracion/almacenamiento')
  async obtenerAlmacenamiento() {
    return { datos: await this.configuracion.obtenerAlmacenamiento() };
  }

  @RequierePermiso('sistema.administrar')
  @RequiereReautenticacion()
  @Put('configuracion/almacenamiento')
  @HttpCode(204)
  async guardarAlmacenamiento(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaAlmacenamientoAdministracion))
    entrada: EntradaAlmacenamientoAdministracion,
  ): Promise<void> {
    await this.configuracion.guardarAlmacenamiento(entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post('configuracion/almacenamiento/probar')
  @HttpCode(200)
  probarAlmacenamiento(
    @Body(new TuberiaZod(esquemaProbarAlmacenamiento)) entrada: { raiz: string },
  ) {
    return { datos: this.configuracion.probarAlmacenamiento(entrada.raiz) };
  }

  // Autenticación
  @RequierePermiso('sistema.administrar')
  @Get('configuracion/autenticacion')
  async obtenerAutenticacion() {
    return { datos: await this.configuracion.obtenerAutenticacion() };
  }

  @RequierePermiso('sistema.administrar')
  @RequiereReautenticacion()
  @Put('configuracion/autenticacion')
  @HttpCode(204)
  async guardarAutenticacion(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaGuardarAutenticacion)) entrada: EntradaGuardarAutenticacion,
  ): Promise<void> {
    await this.configuracion.guardarAutenticacion(entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post('configuracion/autenticacion/ldap/probar')
  @HttpCode(200)
  async probarLdap(@Body(new TuberiaZod(esquemaProbarLdap)) entrada: EntradaProbarLdap) {
    return { datos: await this.configuracion.probarLdap(entrada) };
  }

  // Reglas de alerta
  @RequierePermiso('sistema.administrar')
  @Get('reglas-alerta')
  async listarReglas() {
    return { datos: await this.reglas.listar() };
  }

  @RequierePermiso('sistema.administrar')
  @Put('reglas-alerta/:clave')
  @HttpCode(204)
  async actualizarRegla(
    @ActorActual() actor: Actor,
    @Param('clave', claveDeRegla()) clave: string,
    @Body(new TuberiaZod(esquemaActualizarReglaAlerta)) entrada: EntradaActualizarReglaAlerta,
  ): Promise<void> {
    await this.reglas.actualizar(clave, entrada, actor);
  }

  // Estado del sistema
  @RequierePermiso('sistema.administrar')
  @Get('sistema')
  async estado() {
    return { datos: await this.configuracion.estado() };
  }

  @RequierePermiso('sistema.administrar')
  @Post('sistema/correo/reintentar')
  @HttpCode(200)
  async reintentarCorreos(@ActorActual() actor: Actor) {
    return { datos: { reencolados: await this.configuracion.reintentarCorreosFallidos(actor) } };
  }
}
