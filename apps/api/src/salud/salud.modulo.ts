import { Module } from '@nestjs/common';
import { SaludControlador } from './salud.controlador.js';
import { SaludServicio } from './salud.servicio.js';

@Module({ controllers: [SaludControlador], providers: [SaludServicio] })
export class SaludModulo {}
