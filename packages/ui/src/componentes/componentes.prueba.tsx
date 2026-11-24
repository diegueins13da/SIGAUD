import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AvisosProveedor, useAvisos } from './Avisos';
import { Boton } from './Boton';
import { BotonIcono } from './BotonIcono';
import { CabeceraPagina } from './CabeceraPagina';
import { CampoAreaTexto } from './CampoAreaTexto';
import { CampoSeleccion } from './CampoSeleccion';
import { CampoTexto } from './CampoTexto';
import { CasillaVerificacion } from './CasillaVerificacion';
import { Cronograma, type FilaCronograma } from './Cronograma';
import { DialogoConfirmacion } from './DialogoConfirmacion';
import { EstadoVacio } from './EstadoVacio';
import { MapaCalor } from './MapaCalor';
import { Modal } from './Modal';
import { PanelLateral } from './PanelLateral';
import { Pasos } from './Pasos';
import { Pestanas } from './Pestanas';
import { Pildora } from './Pildora';
import { Tabla } from './Tabla';
import { Tarjeta } from './Tarjeta';

describe('Boton', () => {
  it('ejecuta la acción al hacer clic y es de tipo button por defecto', async () => {
    const alHacerClic = vi.fn();
    render(<Boton onClick={alHacerClic}>Guardar</Boton>);
    const boton = screen.getByRole('button', { name: 'Guardar' });
    expect(boton).toHaveAttribute('type', 'button');
    await userEvent.click(boton);
    expect(alHacerClic).toHaveBeenCalledOnce();
  });

  it('se bloquea y se marca ocupado mientras carga', async () => {
    const alHacerClic = vi.fn();
    render(
      <Boton cargando onClick={alHacerClic}>
        Enviar
      </Boton>,
    );
    const boton = screen.getByRole('button', { name: 'Enviar' });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(boton);
    expect(alHacerClic).not.toHaveBeenCalled();
  });
});

describe('BotonIcono', () => {
  it('tiene nombre accesible y muestra la sugerencia con el foco del teclado', async () => {
    render(<BotonIcono etiqueta="Editar" icono={<Pencil />} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Editar' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Editar');
  });
});

describe('Pildora', () => {
  it('muestra el texto del estado, no solo el color', () => {
    render(<Pildora tono="vencido">Vencido</Pildora>);
    expect(screen.getByText('Vencido')).toHaveClass('sg-pildora--vencido');
  });
});

describe('Tarjeta y CabeceraPagina', () => {
  it('la tarjeta se nombra con su título', () => {
    render(<Tarjeta titulo="Hallazgos por estado">contenido</Tarjeta>);
    expect(screen.getByRole('region', { name: 'Hallazgos por estado' })).toBeInTheDocument();
  });

  it('la cabecera tiene el título como encabezado de nivel 1', () => {
    render(
      <CabeceraPagina titulo="Hallazgos" subtitulo="Seguimiento" acciones={<Boton>Nuevo</Boton>} />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Hallazgos' })).toBeInTheDocument();
    expect(screen.getByText('Seguimiento')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo' })).toBeInTheDocument();
  });
});

describe('Tabla', () => {
  const columnas = [
    { clave: 'codigo', titulo: 'Código', celda: (fila: { codigo: string }) => fila.codigo },
    { clave: 'estado', titulo: 'Estado', celda: () => <Pildora>Abierto</Pildora> },
  ];

  it('muestra una fila por registro con las etiquetas para la vista de tarjetas', () => {
    render(
      <Tabla
        descripcion="Lista de hallazgos"
        columnas={columnas}
        filas={[{ codigo: 'HAL-1' }, { codigo: 'HAL-2' }]}
        clave={(fila) => fila.codigo}
      />,
    );
    const tabla = screen.getByRole('table', { name: 'Lista de hallazgos' });
    expect(tabla).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('HAL-1')).toHaveAttribute('data-etiqueta', 'Código');
  });

  it('muestra el estado vacío cuando no hay filas', () => {
    render(
      <Tabla
        descripcion="Lista"
        columnas={columnas}
        filas={[]}
        clave={(fila) => fila.codigo}
        vacio={<EstadoVacio titulo="No tiene nada pendiente ✓" />}
      />,
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('No tiene nada pendiente ✓')).toBeInTheDocument();
  });
});

describe('Modal', () => {
  function Ejemplo({ alCerrar }: { alCerrar: () => void }) {
    return (
      <Modal
        abierto
        alCerrar={alCerrar}
        titulo="Rechazar"
        descripcion="Indique el motivo"
        error="El motivo es obligatorio"
      >
        <p>formulario</p>
      </Modal>
    );
  }

  it('tiene título y descripción accesibles y muestra el error como alerta', () => {
    render(<Ejemplo alCerrar={vi.fn()} />);
    const dialogo = screen.getByRole('dialog', { name: 'Rechazar' });
    expect(dialogo).toHaveAccessibleDescription('Indique el motivo');
    expect(screen.getByRole('alert')).toHaveTextContent('El motivo es obligatorio');
  });

  it('se cierra con Esc', async () => {
    const alCerrar = vi.fn();
    render(<Ejemplo alCerrar={alCerrar} />);
    await userEvent.keyboard('{Escape}');
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it('un clic fuera de la ventana no la cierra: lo escrito no se pierde por un toque por error', () => {
    const alCerrar = vi.fn();
    render(<Ejemplo alCerrar={alCerrar} />);
    const fondo = document.querySelector('.sg-capa');
    expect(fondo).not.toBeNull();
    if (fondo) {
      fireEvent.pointerDown(fondo);
      fireEvent.mouseDown(fondo);
      fireEvent.click(fondo);
    }
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(alCerrar).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Rechazar' })).toBeInTheDocument();
  });
});

describe('DialogoConfirmacion', () => {
  it('pide confirmar y permite cancelar', async () => {
    const alConfirmar = vi.fn();
    const alCerrar = vi.fn();
    render(
      <DialogoConfirmacion
        abierto
        alCerrar={alCerrar}
        alConfirmar={alConfirmar}
        titulo="Eliminar informe"
        descripcion="Se eliminarán también sus 3 papeles de trabajo."
        textoConfirmar="Eliminar"
        peligro
      />,
    );
    expect(
      screen.getByRole('alertdialog', { name: 'Eliminar informe' }),
    ).toHaveAccessibleDescription('Se eliminarán también sus 3 papeles de trabajo.');
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(alConfirmar).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });

  it('un clic fuera de la confirmación no la cierra: se decide con sus botones', () => {
    const alCerrar = vi.fn();
    render(
      <DialogoConfirmacion
        abierto
        alCerrar={alCerrar}
        titulo="Eliminar informe"
        descripcion="Se eliminará."
      />,
    );
    const fondo = document.querySelector('.sg-capa');
    if (fondo) {
      fireEvent.pointerDown(fondo);
      fireEvent.click(fondo);
    }
    fireEvent.pointerDown(document.body);
    expect(alCerrar).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog', { name: 'Eliminar informe' })).toBeInTheDocument();
  });

  it('la variante informativa solo ofrece "Entendido"', () => {
    render(
      <DialogoConfirmacion
        abierto
        alCerrar={vi.fn()}
        titulo="No se puede"
        descripcion="Falta el acta."
        informativo
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Entendido' })).toBeInTheDocument();
  });
});

describe('PanelLateral', () => {
  it('muestra el código, el estado y el botón Volver cuando se abre desde otro panel', async () => {
    const alVolver = vi.fn();
    render(
      <PanelLateral
        abierto
        alCerrar={vi.fn()}
        alVolver={alVolver}
        titulo="Falta de conciliación"
        codigo="HAL-2027-014"
        estado={<Pildora tono="por_vencer">Por vencer</Pildora>}
      >
        detalle
      </PanelLateral>,
    );
    expect(screen.getByRole('dialog', { name: 'Falta de conciliación' })).toBeInTheDocument();
    expect(screen.getByText('HAL-2027-014')).toBeInTheDocument();
    expect(screen.getByText('Por vencer')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }));
    expect(alVolver).toHaveBeenCalledOnce();
  });

  it('un clic fuera del panel no lo cierra: se cierra con su botón «Cerrar»', async () => {
    const alCerrar = vi.fn();
    render(
      <PanelLateral abierto alCerrar={alCerrar} titulo="Detalle">
        contenido
      </PanelLateral>,
    );
    const fondo = document.querySelector('.sg-capa');
    if (fondo) {
      fireEvent.pointerDown(fondo);
      fireEvent.click(fondo);
    }
    expect(alCerrar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(alCerrar).toHaveBeenCalledOnce();
  });
});

describe('Avisos', () => {
  function Disparador() {
    const avisos = useAvisos();
    return (
      <Boton
        onClick={() => {
          avisos.mostrar('Guardado');
        }}
      >
        Guardar
      </Boton>
    );
  }

  it('muestra el aviso con texto y lo anuncia a los lectores de pantalla', async () => {
    render(
      <AvisosProveedor>
        <Disparador />
      </AvisosProveedor>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Guardado')).toBeInTheDocument();
    // Radix repite el texto en una región `aria-live` para anunciarlo.
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Guardado');
    });
  });

  it('useAvisos fuera del proveedor falla con un mensaje claro', () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Disparador />)).toThrow('AvisosProveedor');
    consola.mockRestore();
  });
});

describe('Pestanas', () => {
  function Ejemplo() {
    const [valor, setValor] = useState('resumen');
    return (
      <Pestanas
        descripcion="Secciones del PAAR"
        valor={valor}
        alCambiar={setValor}
        elementos={[
          { valor: 'resumen', etiqueta: 'Resumen', contenido: 'Contenido del resumen' },
          { valor: 'cronograma', etiqueta: 'Cronograma', contenido: 'Contenido del cronograma' },
        ]}
      />
    );
  }

  it('cambia de pestaña con las flechas del teclado', async () => {
    render(<Ejemplo />);
    expect(screen.getByRole('tablist', { name: 'Secciones del PAAR' })).toBeInTheDocument();
    expect(screen.getByText('Contenido del resumen')).toBeVisible();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Cronograma' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
    expect(screen.getByText('Contenido del cronograma')).toBeVisible();
  });
});

describe('Pasos', () => {
  it('marca el paso actual y anuncia los completados', () => {
    render(
      <Pasos
        descripcion="Estado del PAAR"
        actual={1}
        pasos={[
          { titulo: 'Borrador' },
          { titulo: 'Aprobado', subtitulo: 'Con acta del órgano' },
          { titulo: 'Enviado' },
        ]}
      />,
    );
    const elementos = screen.getAllByRole('listitem');
    expect(elementos).toHaveLength(3);
    expect(elementos[1]).toHaveAttribute('aria-current', 'step');
    expect(elementos[0]).toHaveTextContent('Borrador (completado)');
    expect(elementos[2]).not.toHaveAttribute('aria-current');
  });
});

describe('CampoTexto', () => {
  it('asocia la etiqueta, la ayuda y el error con el campo', () => {
    render(
      <CampoTexto
        etiqueta="Usuario"
        ayuda="El que le entregó el Administrador"
        error="Es obligatorio"
      />,
    );
    const campo = screen.getByLabelText('Usuario');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription('Es obligatorio El que le entregó el Administrador');
    expect(screen.getByRole('alert')).toHaveTextContent('Es obligatorio');
  });
});

describe('CampoSeleccion con grupos y opciones atenuadas', () => {
  it('muestra las sueltas primero, luego cada grupo, y no deja elegir las atenuadas', async () => {
    render(
      <CampoSeleccion
        etiqueta="Área"
        opciones={[
          { valor: '', etiqueta: 'Sin área' },
          { valor: 'a', etiqueta: 'Tesorería', grupo: 'Ya creadas' },
          {
            valor: 'b',
            etiqueta: 'Cartera — titular: Marta',
            grupo: 'Ya creadas',
            deshabilitada: true,
          },
          { valor: 'c', etiqueta: 'Riesgos', grupo: 'Nuevas' },
        ]}
        defaultValue=""
      />,
    );
    const campo = screen.getByLabelText('Área');
    expect(screen.getByRole('group', { name: 'Ya creadas' })).toContainElement(
      screen.getByRole('option', { name: 'Tesorería' }),
    );
    expect(screen.getByRole('group', { name: 'Nuevas' })).toContainElement(
      screen.getByRole('option', { name: 'Riesgos' }),
    );
    expect(screen.getByRole('option', { name: 'Sin área' })).toBeEnabled();
    expect(screen.getByRole('option', { name: 'Cartera — titular: Marta' })).toBeDisabled();
    await userEvent.selectOptions(campo, 'Riesgos');
    expect(campo).toHaveValue('c');
  });
});

describe('CampoSeleccion y CasillaVerificacion', () => {
  it('la lista se elige por su etiqueta y cambia de valor', async () => {
    render(
      <CampoSeleccion
        etiqueta="Conexión cifrada"
        opciones={[
          { valor: 'no', etiqueta: 'No usar SSL' },
          { valor: 'si', etiqueta: 'Usar SSL' },
        ]}
        ayuda="Recomendado en redes externas"
      />,
    );
    const lista = screen.getByLabelText('Conexión cifrada');
    expect(lista).toHaveAccessibleDescription('Recomendado en redes externas');
    await userEvent.selectOptions(lista, 'si');
    expect(lista).toHaveValue('si');
  });

  it('la casilla se marca al pulsar su texto y enlaza su ayuda', async () => {
    render(<CasillaVerificacion etiqueta="Crear los roles" ayuda="Recomendado" />);
    const casilla = screen.getByRole('checkbox', { name: 'Crear los roles' });
    expect(casilla).toHaveAccessibleDescription('Recomendado');
    await userEvent.click(screen.getByText('Crear los roles'));
    expect(casilla).toBeChecked();
  });
});

describe('MapaCalor', () => {
  it('dibuja n × n celdas con el puntaje y el nombre del nivel, de mayor a menor impacto', () => {
    render(
      <MapaCalor
        descripcion="Mapa de calor de la escala 3×3"
        tamano={3}
        nivelDePuntaje={(puntaje) =>
          puntaje >= 6 ? { nombre: 'Alto', color: 'rojo' } : { nombre: 'Bajo', color: 'verde' }
        }
      />,
    );
    expect(
      screen.getByRole('table', { name: 'Mapa de calor de la escala 3×3' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('cell')).toHaveLength(9);
    // La primera fila es el impacto más alto: 3 × 3 = 9 en la última columna.
    const filas = screen.getAllByRole('row');
    expect(filas[1]).toHaveTextContent('3');
    const esquina = screen.getByTitle('Impacto 3 × probabilidad 3 = 9');
    expect(esquina).toHaveTextContent('9');
    expect(esquina).toHaveTextContent('Alto');
    expect(esquina).toHaveClass('sg-mapa-calor__celda--rojo');
    expect(screen.getByTitle('Impacto 1 × probabilidad 1 = 1')).toHaveTextContent('Bajo');
  });

  it('una celda sin nivel muestra una raya, no un color', () => {
    render(<MapaCalor descripcion="Mapa" tamano={3} nivelDePuntaje={() => undefined} />);
    expect(screen.getAllByText('—')).toHaveLength(9);
  });
});

describe('MapaCalor con códigos de unidades', () => {
  it('escribe los códigos de las unidades dentro de su celda', () => {
    render(
      <MapaCalor
        descripcion="Mapa con unidades"
        tamano={3}
        nivelDePuntaje={() => ({ nombre: 'Medio', color: 'amarillo' })}
        codigosEn={(impacto, probabilidad) =>
          impacto === 3 && probabilidad === 2 ? ['U1', 'U7'] : []
        }
      />,
    );
    expect(screen.getByTitle('Impacto 3 × probabilidad 2 = 6')).toHaveTextContent('U1 U7');
    expect(screen.getByTitle('Impacto 1 × probabilidad 1 = 1')).not.toHaveTextContent('U');
  });
});

describe('CampoAreaTexto', () => {
  it('tiene al menos 3 líneas y enlaza la ayuda y el error', () => {
    render(<CampoAreaTexto etiqueta="Objetivos" ayuda="Uno por línea" error="Demasiado largo" />);
    const campo = screen.getByLabelText('Objetivos');
    expect(campo).toHaveAttribute('rows', '3');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription('Demasiado largo Uno por línea');
  });
});

describe('CampoTexto con la etiqueta oculta', () => {
  it('la etiqueta sigue siendo el nombre accesible aunque no se vea', () => {
    render(<CampoTexto etiqueta="Seguimiento (h) de A1" etiquetaOculta />);
    const campo = screen.getByLabelText('Seguimiento (h) de A1');
    expect(campo).toBeInTheDocument();
    expect(screen.getByText('Seguimiento (h) de A1')).toHaveClass('sg-solo-lectores');
  });
});

describe('Cronograma', () => {
  const MESES = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];
  const filas: FilaCronograma[] = [
    { id: 'a', codigo: 'U1', nombre: 'Crédito', meses: [3, 4], tono: 'rojo', detalle: 'Alto' },
    { id: 'b', codigo: 'N1', nombre: 'Informe SEPS', meses: [] },
  ];
  const propiedades = {
    descripcion: 'Cronograma del plan',
    nombresMeses: MESES,
    filas,
    etiquetaColumnaActividad: 'Actividad',
    etiquetaMes: (fila: FilaCronograma, mes: number, activo: boolean) =>
      `${activo ? 'Desmarcar' : 'Marcar'} ${MESES[mes - 1] ?? ''} en ${fila.codigo}`,
  };

  it('dibuja una fila por actividad y 12 columnas de mes', () => {
    render(<Cronograma {...propiedades} />);
    const tabla = screen.getByRole('table', { name: 'Cronograma del plan' });
    expect(tabla).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(13);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('Alto')).toBeInTheDocument();
  });

  it('en solo lectura no hay botones y los meses marcados se leen en voz alta', () => {
    render(<Cronograma {...propiedades} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Desmarcar Mar en U1')).toBeInTheDocument();
    expect(screen.getByText('Desmarcar Abr en U1')).toBeInTheDocument();
    expect(screen.queryByText(/en N1/)).not.toBeInTheDocument();
  });

  it('editable: cada mes es un botón con aria-pressed y un clic avisa qué se quiere cambiar', async () => {
    const alAlternarMes = vi.fn();
    render(<Cronograma {...propiedades} alAlternarMes={alAlternarMes} />);
    expect(screen.getAllByRole('button')).toHaveLength(24);
    expect(screen.getByRole('button', { name: 'Desmarcar Mar en U1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const junio = screen.getByRole('button', { name: 'Marcar Jun en U1' });
    expect(junio).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(junio);
    expect(alAlternarMes).toHaveBeenCalledWith(filas[0], 6, true);
    await userEvent.click(screen.getByRole('button', { name: 'Desmarcar Mar en U1' }));
    expect(alAlternarMes).toHaveBeenLastCalledWith(filas[0], 3, false);
  });

  it('el nombre de la fila abre la edición cuando se da el manejador', async () => {
    const alAbrirFila = vi.fn();
    render(<Cronograma {...propiedades} alAbrirFila={alAbrirFila} />);
    await userEvent.click(screen.getByRole('button', { name: /U1 Crédito/ }));
    expect(alAbrirFila).toHaveBeenCalledWith(filas[0]);
  });

  it('sin filas muestra el contenido «vacío» en lugar de la tabla', () => {
    render(<Cronograma {...propiedades} filas={[]} vacio={<p>No hay actividades</p>} />);
    expect(screen.getByText('No hay actividades')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('foco al cerrar una ventana (WCAG 2.4.3)', () => {
  function Prueba({ tipo }: { tipo: 'modal' | 'confirmacion' | 'panel' }) {
    const [abierto, setAbierto] = useState(false);
    const cerrar = () => {
      setAbierto(false);
    };
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setAbierto(true);
          }}
        >
          Abrir ventana
        </button>
        {tipo === 'modal' ? (
          <Modal
            abierto={abierto}
            alCerrar={cerrar}
            titulo="Editar"
            pie={<Boton onClick={cerrar}>Cerrar</Boton>}
          >
            Contenido
          </Modal>
        ) : null}
        {tipo === 'confirmacion' ? (
          <DialogoConfirmacion
            abierto={abierto}
            alCerrar={cerrar}
            titulo="¿Seguro?"
            descripcion="Se borra."
            alConfirmar={cerrar}
          />
        ) : null}
        {tipo === 'panel' ? (
          <PanelLateral abierto={abierto} alCerrar={cerrar} titulo="Detalle">
            Contenido
          </PanelLateral>
        ) : null}
      </>
    );
  }

  it.each(['modal', 'confirmacion', 'panel'] as const)(
    'un %s devuelve el foco al botón que lo abrió, también con Escape',
    async (tipo) => {
      render(<Prueba tipo={tipo} />);
      const disparador = screen.getByRole('button', { name: 'Abrir ventana' });
      await userEvent.click(disparador);
      expect(
        await screen.findByRole(tipo === 'confirmacion' ? 'alertdialog' : 'dialog'),
      ).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole(tipo === 'confirmacion' ? 'alertdialog' : 'dialog')).toBeNull();
      });
      expect(disparador).toHaveFocus();
    },
  );

  it('si el botón que abrió la ventana ya no existe, el foco pasa al contenido principal', async () => {
    function Efimero() {
      const [abierto, setAbierto] = useState(false);
      const [visible, setVisible] = useState(true);
      return (
        <>
          <main id="contenido" tabIndex={-1}>
            {visible ? (
              <button
                type="button"
                onClick={() => {
                  setAbierto(true);
                }}
              >
                Abrir ventana
              </button>
            ) : null}
          </main>
          <Modal
            abierto={abierto}
            alCerrar={() => {
              setVisible(false);
              setAbierto(false);
            }}
            titulo="Eliminar"
          >
            Contenido
          </Modal>
        </>
      );
    }
    render(<Efimero />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir ventana' }));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.getByRole('main')).toHaveFocus();
    });
  });
});
