import { Module } from '@nestjs/common';
import { BandejaControlador } from './bandeja.controlador.js';
import { BandejaServicio } from './bandeja.servicio.js';

/** Bandeja «Por aprobar» (RF-72): lo que espera una acción de cada persona. */
@Module({ controllers: [BandejaControlador], providers: [BandejaServicio] })
export class BandejaModulo {}
