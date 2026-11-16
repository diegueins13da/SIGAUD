import { Module } from '@nestjs/common';
import { TableroControlador } from './tablero.controlador.js';
import { TableroServicio } from './tablero.servicio.js';

/** Dashboard gerencial (RF-80). */
@Module({ controllers: [TableroControlador], providers: [TableroServicio] })
export class TableroModulo {}
