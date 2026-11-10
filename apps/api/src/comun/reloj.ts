/**
 * Fuente de la fecha y hora actuales (07 §3.8). Se inyecta en lugar de llamar a `new Date()` para
 * que las pruebas puedan fijar el tiempo y los vencimientos sean deterministas.
 */
export abstract class Reloj {
  abstract ahora(): Date;
}

export class RelojSistema extends Reloj {
  ahora(): Date {
    return new Date();
  }
}
