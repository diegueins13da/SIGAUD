import { describe, expect, it } from 'vitest';
import {
  codigoDeHallazgo,
  puedeCargarseHallazgo,
  puedeModificarseHallazgo,
  siguienteNumeroDeHallazgo,
} from './hallazgo.js';

describe('puedeCargarseHallazgo', () => {
  it('se cargan con el informe en borrador o devuelto', () => {
    expect(puedeCargarseHallazgo('borrador').permitido).toBe(true);
    expect(puedeCargarseHallazgo('devuelto').permitido).toBe(true);
  });

  it('no con el informe en revisión o emitido', () => {
    expect(puedeCargarseHallazgo('en_revision')).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoInforme: 'en_revision' },
    });
    expect(puedeCargarseHallazgo('emitido').permitido).toBe(false);
  });
});

describe('puedeModificarseHallazgo', () => {
  it('antes de la emisión se modifica libremente, sin avisar a nadie', () => {
    for (const estadoInforme of ['borrador', 'devuelto'] as const) {
      expect(
        puedeModificarseHallazgo({ estadoInforme, estadoHallazgo: 'esperando_respuesta' }),
      ).toEqual({ permitido: true, avisarAlResponsable: false });
    }
  });

  it('con el informe emitido, solo si el responsable no registró nada, y se le avisa', () => {
    expect(
      puedeModificarseHallazgo({
        estadoInforme: 'emitido',
        estadoHallazgo: 'esperando_respuesta',
      }),
    ).toEqual({ permitido: true, avisarAlResponsable: true });
  });

  it.each(['plan_por_aprobar_auditor', 'plan_devuelto', 'en_curso', 'completado'] as const)(
    'con el informe emitido y el hallazgo en %s ya no se toca',
    (estadoHallazgo) => {
      expect(puedeModificarseHallazgo({ estadoInforme: 'emitido', estadoHallazgo })).toEqual({
        permitido: false,
        rechazo: { codigo: 'HALLAZGO_CON_ACTIVIDAD', estadoHallazgo },
      });
    },
  );

  it('con el informe en revisión primero hay que retirar el envío', () => {
    expect(
      puedeModificarseHallazgo({
        estadoInforme: 'en_revision',
        estadoHallazgo: 'esperando_respuesta',
      }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoInforme: 'en_revision' },
    });
  });
});

describe('códigos de hallazgo', () => {
  it('une el código del informe con el número', () => {
    expect(codigoDeHallazgo('INF2027-1', 3)).toBe('INF2027-1-3');
  });

  it('el siguiente número es el mayor usado más uno, contando los eliminados', () => {
    expect(siguienteNumeroDeHallazgo('INF2027-1', [])).toBe(1);
    expect(siguienteNumeroDeHallazgo('INF2027-1', ['INF2027-1-1', 'INF2027-1-7'])).toBe(8);
  });

  it('ignora los de otro informe, los de reincidencia y los de otro formato', () => {
    expect(
      siguienteNumeroDeHallazgo('INF2027-1', [
        'INF2027-10-4',
        'INF2027-1-2-R',
        'INF2027-1-especial',
        'INF2027-1-2',
      ]),
    ).toBe(3);
  });
});
