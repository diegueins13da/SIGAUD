import { Global, Module } from '@nestjs/common';
import { BitacoraServicio } from './bitacora.servicio.js';

@Global()
@Module({ providers: [BitacoraServicio], exports: [BitacoraServicio] })
export class BitacoraModulo {}
