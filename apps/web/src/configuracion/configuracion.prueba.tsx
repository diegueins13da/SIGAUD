import type { RespuestaConfiguracionAuditoria } from '@sigaud/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  errorApi,
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
  type RespuestaFalsa,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const CONFIGURACION = 'GET /api/v1/configuracion/auditoria';
const BASE = '/api/v1/configuracion';

const puntos = (n: number) =>
  Array.from({ length: n }, (_, indice) => ({
    valor: indice + 1,
    nombre: `Punto ${String(indice + 1)}`,
    criterio: `Criterio ${String(indice + 1)}`,
  }));

function configuracionBase(): RespuestaConfiguracionAuditoria {
  return {
    organizacion: {
      nombre: 'COAC Horizonte Andino Ltda.',
      nombreCorto: 'Horizonte Andino',
      ruc: '1790000000001',
      ciudad: 'Riobamba',
      segmento: '2',
      siglaEnteControl: 'SEPS',
      nombreEnteControl: 'Superintendencia de Economía Popular y Solidaria',
      referenciaActivos: 'USD 58,4 millones',
      referenciaCartera: null,
      referenciaMorosidad: null,
      referenciaSocios: null,
      referenciaAgencias: null,
      tieneLogo: false,
    },
    roles: [
      {
        clave: 'auditor',
        nombre: 'Auditor',
        descripcion: '',
        claveBase: 'auditor',
        personalizado: false,
        usuarios: 3,
        version: 1,
      },
      {
        clave: 'jefatura_auditoria',
        nombre: 'Jefatura de Auditoría',
        descripcion: '',
        claveBase: 'jefatura_auditoria',
        personalizado: false,
        usuarios: 1,
        version: 1,
      },
      {
        clave: 'personalizado_1',
        nombre: 'Auditor junior',
        descripcion: 'Apoya a los auditores',
        claveBase: 'auditor',
        personalizado: true,
        usuarios: 0,
        version: 1,
      },
      {
        clave: 'personalizado_2',
        nombre: 'Auditor externo',
        descripcion: '',
        claveBase: 'auditor',
        personalizado: true,
        usuarios: 2,
        version: 1,
      },
    ],
    equipo: [
      {
        id: 'i-ja',
        codigo: 'JA',
        nombre: 'Paola Vega',
        puesto: 'Jefa de Auditoría',
        especialidad: '',
        usuarioId: null,
        activo: true,
        version: 1,
        conHoras: true,
      },
      {
        id: 'i-a3',
        codigo: 'A3',
        nombre: 'Tercer Auditor',
        puesto: '',
        especialidad: '',
        usuarioId: null,
        activo: true,
        version: 3,
        conHoras: false,
      },
    ],
    escala: { tamano: 5, impacto: puntos(5), probabilidad: puntos(5) },
    niveles: [
      { id: 1, nombre: 'Bajo', desdePuntaje: 1, color: 'verde', frecuenciaAuditoria: '' },
      { id: 2, nombre: 'Medio', desdePuntaje: 5, color: 'amarillo', frecuenciaAuditoria: '' },
      { id: 3, nombre: 'Alto', desdePuntaje: 10, color: 'naranja', frecuenciaAuditoria: '' },
      { id: 4, nombre: 'Crítico', desdePuntaje: 16, color: 'rojo', frecuenciaAuditoria: '' },
    ],
    actividadesNormativas: [
      {
        id: 'n1',
        nombre: 'Informe anual de cumplimiento',
        periodicidad: 'Anual',
        horasSugeridas: 40,
        integranteResponsableId: 'i-ja',
        activa: true,
        version: 1,
      },
    ],
    indicadores: [
      {
        id: 'ind1',
        clave: 'cumplimiento',
        nombre: 'Cumplimiento del PAAR',
        criterio: 'Trabajos terminados / planificados',
        operador: '>=',
        meta: 90,
        tipo: 'automatico',
        activo: true,
        version: 1,
      },
      {
        id: 'ind2',
        clave: 'personalizado_1',
        nombre: 'Capacitación',
        criterio: '',
        operador: '>=',
        meta: 80,
        tipo: 'manual',
        activo: true,
        version: 1,
      },
    ],
    aprobacion: {
      organoAprobador: 'Consejo de Vigilancia',
      firmaElabora: 'Jefe de Auditoría Interna',
      firmaAprueba: null,
      fechaLimiteEnvio: '15/12',
      plazoDiasAlto: 90,
      plazoDiasMedio: 180,
      plazoDiasBajo: 365,
      diasPorVencer: 15,
      diasVerificacionPosterior: 180,
      nivelesCoberturaObligatoria: 2,
      patronCodigoInformeInf: 'INF{aaaa}-{n}',
      patronCodigoInformeInt: 'INT{aaaa}-{n}',
      aniosRetencion: 10,
      version: 4,
    },
  };
}

/** Servidor de pruebas cuya configuración responde con lo último guardado (para ver las recargas). */
function servidor(
  rutas: Record<string, RespuestaFalsa | ((cuerpo: unknown) => RespuestaFalsa)> = {},
) {
  const estado = { configuracion: configuracionBase() };
  const fake = instalarServidorFalso({
    [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
    [CONFIGURACION]: () => ({ cuerpo: { datos: estado.configuracion } }),
    ...rutas,
  });
  return { ...fake, estado };
}

async function abrir(pestana?: string): Promise<void> {
  renderizarAplicacion('/configuracion');
  await screen.findByRole('tab', { name: 'Cooperativa' });
  if (pestana) await userEvent.click(screen.getByRole('tab', { name: pestana }));
}

const llamadasA = (llamadas: { clave: string; cuerpo: unknown }[], clave: string) =>
  llamadas.filter((llamada) => llamada.clave === clave);

describe('acceso', () => {
  it('quien no es de la Jefatura ve «sin acceso» y la API no se consulta', async () => {
    const { llamadas } = instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/configuracion');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'No tiene acceso a esta sección' }),
    ).toBeInTheDocument();
    expect(llamadas.some((llamada) => llamada.clave === CONFIGURACION)).toBe(false);
  });

  it('muestra las seis secciones de la configuración', async () => {
    servidor();
    await abrir();
    expect(screen.getAllByRole('tab').map((pestana) => pestana.textContent)).toEqual([
      'Cooperativa',
      'Equipo',
      'Metodología de riesgo',
      'Normativas e indicadores',
      'Aprobación y plazos',
      'Roles',
    ]);
  });

  it('si no se puede cargar ofrece reintentar', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [CONFIGURACION]: errorApi(500, 'ERROR_INTERNO'),
    });
    renderizarAplicacion('/configuracion');
    expect(await screen.findByText('No se pudo cargar la configuración.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});

describe('cooperativa', () => {
  it('guarda al salir del campo, solo si cambió, y avisa «Guardado»', async () => {
    const { llamadas } = servidor({ [`PATCH ${BASE}/organizacion`]: { estado: 204 } });
    await abrir();
    const ciudad = screen.getByLabelText('Ciudad');
    expect(ciudad).toHaveValue('Riobamba');

    // Entrar y salir sin cambiar nada no llama a la API.
    await userEvent.click(ciudad);
    await userEvent.tab();
    expect(llamadasA(llamadas, `PATCH ${BASE}/organizacion`)).toHaveLength(0);

    await userEvent.clear(ciudad);
    await userEvent.type(ciudad, 'Ambato');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/organizacion`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/organizacion`)[0]?.cuerpo).toEqual({
      ciudad: 'Ambato',
    });
    expect(await screen.findByText('Guardado')).toBeInTheDocument();
  });

  it('si el servidor rechaza el valor lo explica y vuelve al valor anterior', async () => {
    servidor({
      [`PATCH ${BASE}/organizacion`]: {
        estado: 400,
        cuerpo: {
          error: { codigo: 'ERROR_VALIDACION', mensaje: 'x', campos: { ruc: 'FORMATO_INVALIDO' } },
        },
      },
    });
    await abrir();
    const ruc = screen.getByLabelText('RUC');
    await userEvent.clear(ruc);
    await userEvent.type(ruc, '123');
    await userEvent.tab();
    expect(await screen.findByText(/El formato de «RUC» no es válido/)).toBeInTheDocument();
    expect(ruc).toHaveValue('1790000000001');
  });

  it('muestra «sin logo» y permite elegir un archivo de imagen', async () => {
    const { llamadas } = servidor({ [`POST ${BASE}/organizacion/logo`]: { estado: 204 } });
    await abrir();
    expect(screen.getByText('Todavía no hay un logo.')).toBeInTheDocument();
    const archivo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', {
      type: 'image/png',
    });
    await userEvent.upload(screen.getByLabelText('Subir logo', { selector: 'input' }), archivo);
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/organizacion/logo`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/organizacion/logo`)[0]?.cuerpo).toMatchObject({
      nombreArchivo: 'logo.png',
      tipoMime: 'image/png',
      contenidoBase64: 'iVBORw==',
    });
  });

  it('rechaza en el navegador un archivo que no es una imagen permitida', async () => {
    const { llamadas } = servidor();
    await abrir();
    const texto = new File(['hola'], 'nota.txt', { type: 'text/plain' });
    await userEvent.upload(screen.getByLabelText('Subir logo', { selector: 'input' }), texto, {
      applyAccept: false,
    });
    expect(await screen.findByText(/no es una imagen PNG, JPG o SVG válida/)).toBeInTheDocument();
    expect(llamadas.some((llamada) => llamada.clave.includes('/logo'))).toBe(false);
  });
});

describe('equipo', () => {
  it('agrega a una persona de la lista: nombre, cargo y área vienen de la cuenta', async () => {
    const { llamadas } = servidor({
      [`POST ${BASE}/integrantes`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
      [`GET ${BASE}/personas-directorio`]: {
        cuerpo: {
          datos: [
            {
              id: 'u-ad',
              nombreCompleto: 'Abel Pacari',
              correo: 'abel@coac.test',
              origen: 'ldap',
              cargo: 'Jefe Administrativo',
              departamento: 'Administrativo',
            },
          ],
        },
      },
    });
    await abrir('Equipo');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar integrante' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo integrante' });
    expect(within(modal).queryByRole('tab')).not.toBeInTheDocument();
    await userEvent.selectOptions(await within(modal).findByLabelText('Persona'), 'u-ad');
    expect(within(modal).getByLabelText('Nombre')).toHaveValue('Abel Pacari');
    expect(within(modal).getByLabelText('Cargo')).toHaveValue('Jefe Administrativo');
    expect(within(modal).getByLabelText('Área')).toHaveValue('Administrativo');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/integrantes`)).toHaveLength(1);
    });
    const cuerpo = llamadasA(llamadas, `POST ${BASE}/integrantes`)[0]?.cuerpo;
    expect(cuerpo).toMatchObject({ usuarioId: 'u-ad', nombre: 'Abel Pacari' });
    expect(cuerpo).not.toHaveProperty('codigo');
  });

  it('si la persona no está en la lista, «Nuevo usuario» abre el alta de usuario local', async () => {
    servidor({
      [`GET ${BASE}/personas-directorio`]: { cuerpo: { datos: [] } },
    });
    await abrir('Equipo');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar integrante' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo integrante' });
    expect(
      within(modal).getByText('No hay personas disponibles. Cree un usuario nuevo.'),
    ).toBeInTheDocument();
    await userEvent.click(within(modal).getByRole('button', { name: 'Nuevo usuario' }));
    expect(await screen.findByRole('dialog', { name: 'Nueva persona' })).toBeInTheDocument();
  });

  it('no deja quitar a quien tiene horas: explica por qué y no llama a la API (CA-13.2)', async () => {
    const { llamadas } = servidor();
    await abrir('Equipo');
    await userEvent.click(screen.getByRole('button', { name: 'Quitar Paola Vega' }));
    const dialogo = await screen.findByRole('alertdialog', {
      name: 'No se puede quitar a Paola Vega',
    });
    expect(dialogo).toHaveTextContent('Tiene horas asignadas');
    expect(within(dialogo).getAllByRole('button')).toHaveLength(1);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Entendido' }));
    expect(llamadas.some((llamada) => llamada.clave.startsWith('DELETE'))).toBe(false);
  });

  it('quita a quien no tiene horas tras confirmar', async () => {
    const { llamadas } = servidor({ [`DELETE ${BASE}/integrantes/i-a3`]: { estado: 204 } });
    await abrir('Equipo');
    await userEvent.click(screen.getByRole('button', { name: 'Quitar Tercer Auditor' }));
    const dialogo = await screen.findByRole('alertdialog', { name: 'Quitar a Tercer Auditor' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Quitar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `DELETE ${BASE}/integrantes/i-a3`)).toHaveLength(1);
    });
  });

  it('desactivar envía la versión vigente', async () => {
    const { llamadas } = servidor({ [`PATCH ${BASE}/integrantes/i-a3`]: { estado: 204 } });
    await abrir('Equipo');
    await userEvent.click(screen.getByRole('button', { name: 'Desactivar Tercer Auditor' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/integrantes/i-a3`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/integrantes/i-a3`)[0]?.cuerpo).toEqual({
      version: 3,
      activo: false,
    });
  });
});

describe('metodología de riesgo', () => {
  it('dibuja el mapa de calor 5 × 5 con los niveles vigentes', async () => {
    servidor();
    await abrir('Metodología de riesgo');
    const mapa = screen.getByRole('table', {
      name: 'Mapa de calor de la escala de 5 × 5 con los niveles que está definiendo',
    });
    expect(within(mapa).getAllByRole('cell')).toHaveLength(25);
    expect(screen.getByTitle('Impacto 5 × probabilidad 5 = 25')).toHaveTextContent('Crítico');
    expect(screen.getByTitle('Impacto 1 × probabilidad 1 = 1')).toHaveTextContent('Bajo');
    expect(screen.getByRole('button', { name: 'Guardar metodología' })).toBeDisabled();
  });

  it('avisa de umbrales repetidos o fuera de rango y no deja guardar (CA-13.1)', async () => {
    servidor();
    await abrir('Metodología de riesgo');
    const desde = screen.getByLabelText('Desde (puntaje) 3');
    await userEvent.clear(desde);
    await userEvent.type(desde, '5');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Dos niveles tienen el mismo puntaje de inicio.',
    );
    expect(screen.getByRole('button', { name: 'Guardar metodología' })).toBeDisabled();

    await userEvent.clear(desde);
    await userEvent.type(desde, '30');
    expect(await screen.findByRole('alert')).toHaveTextContent('entre 1 y el máximo de la escala');
  });

  it('cambiar el tamaño pide confirmación y reduce el mapa a 3 × 3', async () => {
    const { llamadas } = servidor({
      [`PUT ${BASE}/escala-riesgo`]: { cuerpo: { datos: { unidadesAjustadas: 2 } } },
    });
    await abrir('Metodología de riesgo');
    await userEvent.selectOptions(screen.getByLabelText('Tamaño de la escala'), '3');
    const dialogo = await screen.findByRole('alertdialog', {
      name: 'Cambiar el tamaño de la escala',
    });
    expect(dialogo).toHaveTextContent('Pasar de 5 × 5 a 3 × 3');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cambiar tamaño' }));

    expect(await screen.findByRole('table', { name: /escala de 3 × 3/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Impacto: Nombre 4')).not.toBeInTheDocument();
    // Los umbrales 10 y 16 ya no caben en una escala de 9 puntos: hay que corregirlos antes de guardar.
    expect(await screen.findByRole('alert')).toHaveTextContent('entre 1 y el máximo');
    expect(screen.getByRole('button', { name: 'Guardar metodología' })).toBeDisabled();

    await userEvent.clear(screen.getByLabelText('Desde (puntaje) 3'));
    await userEvent.type(screen.getByLabelText('Desde (puntaje) 3'), '6');
    await userEvent.clear(screen.getByLabelText('Desde (puntaje) 4'));
    await userEvent.type(screen.getByLabelText('Desde (puntaje) 4'), '8');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar metodología' }));

    await waitFor(() => {
      expect(llamadasA(llamadas, `PUT ${BASE}/escala-riesgo`)).toHaveLength(1);
    });
    const cuerpo = llamadasA(llamadas, `PUT ${BASE}/escala-riesgo`)[0]?.cuerpo as {
      tamano: number;
      impacto: unknown[];
      niveles: { desdePuntaje: number }[];
    };
    expect(cuerpo.tamano).toBe(3);
    expect(cuerpo.impacto).toHaveLength(3);
    expect(cuerpo.niveles.map((nivel) => nivel.desdePuntaje)).toEqual([1, 5, 6, 8]);
    expect(await screen.findByText(/Se ajustaron 2 puntajes/)).toBeInTheDocument();
  });

  it('cancelar el cambio de tamaño deja la escala como estaba', async () => {
    servidor();
    await abrir('Metodología de riesgo');
    await userEvent.selectOptions(screen.getByLabelText('Tamaño de la escala'), '4');
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('table', { name: /escala de 5 × 5/ })).toBeInTheDocument();
  });

  it('permite descartar los cambios no guardados', async () => {
    servidor();
    await abrir('Metodología de riesgo');
    const nombre = screen.getByLabelText('Nombre 1');
    await userEvent.clear(nombre);
    await userEvent.type(nombre, 'Mínimo');
    expect(screen.getByRole('button', { name: 'Guardar metodología' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }));
    expect(screen.getByLabelText('Nombre 1')).toHaveValue('Bajo');
  });
});

describe('normativas e indicadores', () => {
  it('agrega una actividad normativa con su responsable', async () => {
    const { llamadas } = servidor({
      [`POST ${BASE}/actividades-normativas`]: { estado: 201, cuerpo: { datos: { id: 'n2' } } },
    });
    await abrir('Normativas e indicadores');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar actividad' }));
    const modal = await screen.findByRole('dialog', { name: 'Nueva actividad normativa' });
    await userEvent.type(within(modal).getByLabelText('Actividad'), 'Plan de continuidad');
    await userEvent.type(
      within(modal).getByLabelText('Periodicidad', { exact: false }),
      'Semestral',
    );
    await userEvent.clear(within(modal).getByLabelText('Horas sugeridas'));
    await userEvent.type(within(modal).getByLabelText('Horas sugeridas'), '24');
    await userEvent.selectOptions(within(modal).getByLabelText('Responsable'), 'i-ja');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/actividades-normativas`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/actividades-normativas`)[0]?.cuerpo).toEqual({
      nombre: 'Plan de continuidad',
      periodicidad: 'Semestral',
      horasSugeridas: 24,
      integranteResponsableId: 'i-ja',
    });
  });

  it('un indicador automático no se elimina y su operador es fijo', async () => {
    const { llamadas } = servidor({ [`PATCH ${BASE}/indicadores/ind1`]: { estado: 204 } });
    await abrir('Normativas e indicadores');
    expect(
      screen.queryByRole('button', { name: /^Eliminar Cumplimiento del PAAR/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar Capacitación' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Editar Cumplimiento del PAAR' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar indicador' });
    expect(within(modal).getByLabelText('Se cumple cuando el resultado es')).toBeDisabled();
    await userEvent.clear(within(modal).getByLabelText('Meta'));
    await userEvent.type(within(modal).getByLabelText('Meta'), '95');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/indicadores/ind1`)).toHaveLength(1);
    });
    const cuerpo = llamadasA(llamadas, `PATCH ${BASE}/indicadores/ind1`)[0]?.cuerpo as Record<
      string,
      unknown
    >;
    expect(cuerpo).toMatchObject({ version: 1, meta: 95 });
    expect(cuerpo).not.toHaveProperty('operador');
  });
});

describe('aprobación y plazos', () => {
  it('guarda un plazo con la versión vigente al salir del campo', async () => {
    const { llamadas } = servidor({ [`PATCH ${BASE}/aprobacion`]: { estado: 204 } });
    await abrir('Aprobación y plazos');
    const plazo = screen.getByLabelText('Plazo máximo, riesgo alto (días)');
    expect(plazo).toHaveValue(90);
    await userEvent.clear(plazo);
    await userEvent.type(plazo, '60');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/aprobacion`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/aprobacion`)[0]?.cuerpo).toEqual({
      version: 4,
      plazoDiasAlto: 60,
    });
  });

  it('si otra persona cambió antes, avisa del conflicto y vuelve al valor vigente', async () => {
    servidor({ [`PATCH ${BASE}/aprobacion`]: errorApi(409, 'CONFLICTO_VERSION') });
    await abrir('Aprobación y plazos');
    const organo = screen.getByLabelText('Órgano aprobador');
    await userEvent.clear(organo);
    await userEvent.type(organo, 'Comité de Auditoría');
    await userEvent.tab();
    expect(await screen.findByText(/Otra persona modificó este dato/)).toBeInTheDocument();
    expect(organo).toHaveValue('Consejo de Vigilancia');
  });

  it('permite cambiar cuántos niveles de riesgo son de programación obligatoria (ADR-028)', async () => {
    const { llamadas } = servidor({ [`PATCH ${BASE}/aprobacion`]: { estado: 204 } });
    await abrir('Aprobación y plazos');
    const campo = screen.getByLabelText('Niveles de riesgo de programación obligatoria');
    expect(campo).toHaveValue(2);
    expect(campo).toHaveAccessibleDescription(/Si una unidad de esos niveles queda sin trabajo/);
    await userEvent.clear(campo);
    await userEvent.type(campo, '3');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/aprobacion`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/aprobacion`)[0]?.cuerpo).toEqual({
      version: 4,
      nivelesCoberturaObligatoria: 3,
    });
  });

  it('muestra el patrón de código y su ayuda', async () => {
    servidor();
    await abrir('Aprobación y plazos');
    expect(screen.getByLabelText('Patrón del código, Auditoría Informática')).toHaveValue(
      'INF{aaaa}-{n}',
    );
    expect(screen.getAllByText(/Use \{aaaa\} para el año y \{n\} para el número/)).toHaveLength(2);
  });
});

describe('roles (RF-96)', () => {
  it('lista los roles base y los creados, y crea uno a partir de un rol base', async () => {
    const { llamadas } = servidor({
      'POST /api/v1/configuracion/roles': {
        estado: 201,
        cuerpo: { datos: { clave: 'personalizado_3' } },
      },
    });
    await abrir('Roles');
    expect(await screen.findByText('Auditor junior')).toBeInTheDocument();
    expect(screen.getAllByText('Como Auditor')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo rol' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre'), 'Auditor de campo');
    await userEvent.selectOptions(within(dialogo).getByLabelText('Con los permisos de'), 'auditor');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadas.some((l) => l.clave === 'POST /api/v1/configuracion/roles')).toBe(true);
    });
    expect(
      llamadas.find((l) => l.clave === 'POST /api/v1/configuracion/roles')?.cuerpo,
    ).toMatchObject({
      nombre: 'Auditor de campo',
      claveRolBase: 'auditor',
    });
  });

  it('renombra un rol enviando la versión y solo deja eliminar los creados', async () => {
    const { llamadas } = servidor({ 'PATCH /api/v1/configuracion/roles/auditor': { estado: 204 } });
    await abrir('Roles');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Auditor' }));
    const dialogo = await screen.findByRole('dialog');
    const nombre = within(dialogo).getByLabelText('Nombre');
    await userEvent.clear(nombre);
    await userEvent.type(nombre, 'Auditor interno');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadas.some((l) => l.clave === 'PATCH /api/v1/configuracion/roles/auditor')).toBe(
        true,
      );
    });
    expect(
      llamadas.find((l) => l.clave === 'PATCH /api/v1/configuracion/roles/auditor')?.cuerpo,
    ).toMatchObject({
      nombre: 'Auditor interno',
      version: 1,
    });
    expect(screen.queryByRole('button', { name: 'Eliminar Auditor' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar Auditor junior' })).toBeInTheDocument();
  });

  it('un rol con personas explica por qué no se elimina', async () => {
    servidor();
    await abrir('Roles');
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Auditor externo' }));
    expect(await screen.findByText(/2 personas tienen este rol/)).toBeInTheDocument();
  });
});
