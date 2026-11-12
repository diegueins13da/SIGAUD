import { describe, expect, it } from 'vitest';
import {
  nombreBaseDeEvidencia,
  nombreEnDisco,
  puedeCargarseEvidencia,
  puedeEnviarseEvidencias,
  puedeQuitarseEvidencia,
  puedeRegistrarseAvance,
  puedeRetirarseEnvio,
  siguienteVersion,
} from './evidencia.js';

const enCurso = { estadoHallazgo: 'en_curso', estadoEntregable: 'en_preparacion' } as const;

describe('puedeRegistrarseAvance', () => {
  it('solo con el hallazgo en curso', () => {
    expect(puedeRegistrarseAvance('en_curso')).toEqual({ permitido: true });
    for (const estado of [
      'esperando_respuesta',
      'plan_por_aprobar_auditor',
      'completado',
    ] as const) {
      expect(puedeRegistrarseAvance(estado).permitido, estado).toBe(false);
    }
  });
});

describe('cargar y quitar evidencias', () => {
  it('se cargan mientras el entregable se prepara o le fue devuelto', () => {
    expect(puedeCargarseEvidencia(enCurso)).toEqual({ permitido: true });
    expect(
      puedeCargarseEvidencia({ estadoHallazgo: 'en_curso', estadoEntregable: 'devuelto' }),
    ).toEqual({ permitido: true });
  });

  it('con el entregable aprobado se bloquean (CA-06.3)', () => {
    expect(
      puedeQuitarseEvidencia({ estadoHallazgo: 'completado', estadoEntregable: 'aprobado' }),
    ).toEqual({ permitido: false, rechazo: { codigo: 'EVIDENCIA_BLOQUEADA' } });
  });

  it('en revisión no se tocan', () => {
    for (const estadoEntregable of ['enviado', 'pendiente_jefatura'] as const) {
      expect(
        puedeCargarseEvidencia({
          estadoHallazgo: 'evidencia_por_validar_auditor',
          estadoEntregable,
        }).permitido,
        estadoEntregable,
      ).toBe(false);
    }
  });

  it('sin plan aprobado todavía no hay nada que cargar', () => {
    expect(
      puedeCargarseEvidencia({
        estadoHallazgo: 'plan_por_aprobar_auditor',
        estadoEntregable: 'en_preparacion',
      }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoHallazgo: 'plan_por_aprobar_auditor' },
    });
  });
});

describe('puedeEnviarseEvidencias', () => {
  it('envía con al menos una evidencia', () => {
    expect(puedeEnviarseEvidencias({ ...enCurso, cantidadEvidencias: 2 })).toEqual({
      permitido: true,
    });
  });

  it('sin evidencias responde EVIDENCIA_REQUERIDA', () => {
    expect(puedeEnviarseEvidencias({ ...enCurso, cantidadEvidencias: 0 })).toEqual({
      permitido: false,
      rechazo: { codigo: 'EVIDENCIA_REQUERIDA' },
    });
  });

  it('no se envía dos veces', () => {
    expect(
      puedeEnviarseEvidencias({
        estadoHallazgo: 'evidencia_por_validar_auditor',
        estadoEntregable: 'enviado',
        cantidadEvidencias: 1,
      }).permitido,
    ).toBe(false);
  });
});

describe('puedeRetirarseEnvio', () => {
  it('mientras el auditor no revise', () => {
    expect(
      puedeRetirarseEnvio({
        estadoHallazgo: 'evidencia_por_validar_auditor',
        estadoEntregable: 'enviado',
      }),
    ).toEqual({ permitido: true });
  });

  it('no si ya pasó al 2.º nivel o ya está aprobado', () => {
    expect(
      puedeRetirarseEnvio({
        estadoHallazgo: 'evidencia_por_aprobar_jefatura',
        estadoEntregable: 'pendiente_jefatura',
      }).permitido,
    ).toBe(false);
    expect(puedeRetirarseEnvio(enCurso).permitido).toBe(false);
  });
});

describe('versiones (RF-46)', () => {
  it('compara el nombre sin importar mayúsculas ni espacios sobrantes', () => {
    expect(nombreBaseDeEvidencia('  Política.PDF ')).toBe('política.pdf');
  });

  it('la primera es la versión 1 y cada repetida suma una', () => {
    const existentes = [
      { nombreBase: 'politica.pdf', version: 1 },
      { nombreBase: 'politica.pdf', version: 2 },
      { nombreBase: 'acta.pdf', version: 1 },
    ];
    expect(siguienteVersion('nueva.pdf', existentes)).toBe(1);
    expect(siguienteVersion('politica.pdf', existentes)).toBe(3);
    expect(siguienteVersion('acta.pdf', existentes)).toBe(2);
  });

  it('el archivo en disco lleva la versión desde la 2.ª', () => {
    expect(nombreEnDisco('politica.pdf', 1)).toBe('politica.pdf');
    expect(nombreEnDisco('politica.pdf', 2)).toBe('politica_v2.pdf');
    expect(nombreEnDisco('sin-extension', 3)).toBe('sin-extension_v3');
    expect(nombreEnDisco('.oculto', 2)).toBe('.oculto_v2');
  });
});
