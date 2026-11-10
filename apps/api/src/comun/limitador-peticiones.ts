import { Injectable } from '@nestjs/common';
import { Reloj } from './reloj.js';

export interface ResultadoLimite {
  readonly permitido: boolean;
  /** Segundos que faltan para que se libere un cupo; 0 si la petición se permitió. */
  readonly reintentarEnSegundos: number;
}

/** Cuántas claves se acumulan antes de limpiar las que ya no tienen peticiones recientes. */
const CLAVES_PARA_LIMPIAR = 5_000;

/**
 * Límite de peticiones por clave en una ventana móvil (08 §6): el ingreso permite 10 por minuto por
 * dirección y por usuario, y la API 300 por minuto por sesión. Vive en la memoria del servicio: SIGAUD
 * corre como una sola instancia por cooperativa, por lo que no necesita un almacén compartido.
 */
@Injectable()
export class LimitadorPeticiones {
  private readonly peticionesPorClave = new Map<string, number[]>();

  constructor(private readonly reloj: Reloj) {}

  /** Registra una petición y dice si cabe dentro del límite. */
  consumir(clave: string, maximo: number, ventanaSegundos: number): ResultadoLimite {
    const ahora = this.reloj.ahora().getTime();
    const inicioVentana = ahora - ventanaSegundos * 1000;
    const recientes = (this.peticionesPorClave.get(clave) ?? []).filter(
      (momento) => momento > inicioVentana,
    );

    if (recientes.length >= maximo) {
      this.peticionesPorClave.set(clave, recientes);
      const masAntigua = recientes[0] ?? ahora;
      return {
        permitido: false,
        reintentarEnSegundos: Math.max(
          1,
          Math.ceil((masAntigua + ventanaSegundos * 1000 - ahora) / 1000),
        ),
      };
    }

    recientes.push(ahora);
    this.peticionesPorClave.set(clave, recientes);
    if (this.peticionesPorClave.size > CLAVES_PARA_LIMPIAR) this.limpiar(inicioVentana);
    return { permitido: true, reintentarEnSegundos: 0 };
  }

  private limpiar(inicioVentana: number): void {
    for (const [clave, momentos] of this.peticionesPorClave) {
      if (momentos.every((momento) => momento <= inicioVentana))
        this.peticionesPorClave.delete(clave);
    }
  }
}
