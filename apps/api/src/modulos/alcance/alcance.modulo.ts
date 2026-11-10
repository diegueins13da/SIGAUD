import { Global, Module } from '@nestjs/common';
import { AlcanceDatosServicio } from './alcance.servicio.js';

@Global()
@Module({ providers: [AlcanceDatosServicio], exports: [AlcanceDatosServicio] })
export class AlcanceModulo {}
