import { Global, Module } from '@nestjs/common';
import { TrabajosServicio } from './trabajos.servicio.js';

@Global()
@Module({ providers: [TrabajosServicio], exports: [TrabajosServicio] })
export class TrabajosModulo {}
