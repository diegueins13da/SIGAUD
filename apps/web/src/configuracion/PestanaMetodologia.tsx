/* eslint-disable security/detect-object-injection -- las claves son uniones de texto tipadas del propio código, nunca datos externos */
import {
  COLORES_NIVEL_RIESGO,
  TAMANOS_ESCALA,
  nivelDePuntaje,
  puntajeMaximo,
  validarNiveles,
  type ColorNivelRiesgo,
  type RespuestaConfiguracionAuditoria,
} from '@sigaud/shared';
import {
  Boton,
  BotonIcono,
  CampoSeleccion,
  CampoTexto,
  DialogoConfirmacion,
  MapaCalor,
  Tarjeta,
  useAvisos,
} from '@sigaud/ui';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { t } from '../i18n/textos';
import { useGuardarConfiguracion } from './api';

interface Punto {
  valor: number;
  nombre: string;
  criterio: string;
}
interface Nivel {
  nombre: string;
  desdePuntaje: number;
  color: ColorNivelRiesgo;
  frecuenciaAuditoria: string;
}
interface Borrador {
  tamano: number;
  impacto: Punto[];
  probabilidad: Punto[];
  niveles: Nivel[];
}

function borradorDe(
  configuracion: Pick<RespuestaConfiguracionAuditoria, 'escala' | 'niveles'>,
): Borrador {
  return {
    tamano: configuracion.escala.tamano,
    impacto: configuracion.escala.impacto.map((punto) => ({ ...punto })),
    probabilidad: configuracion.escala.probabilidad.map((punto) => ({ ...punto })),
    niveles: configuracion.niveles.map(({ nombre, desdePuntaje, color, frecuenciaAuditoria }) => ({
      nombre,
      desdePuntaje,
      color,
      frecuenciaAuditoria,
    })),
  };
}

/** Deja exactamente los puntos 1…n: recorta los que sobran y agrega los que faltan con un nombre inicial. */
function ajustarPuntos(puntos: readonly Punto[], tamano: number): Punto[] {
  return Array.from({ length: tamano }, (_, indice) => {
    const valor = indice + 1;
    return (
      puntos.find((punto) => punto.valor === valor) ?? {
        valor,
        nombre: t('configuracion.metodologia.punto', { valor }),
        criterio: '',
      }
    );
  });
}

/**
 * Pestaña «Metodología de riesgo» (RF-92, CA-13.1). Trabaja sobre un borrador local y lo guarda de una
 * sola vez: la escala y los niveles dependen el uno del otro (un cambio de tamaño puede invalidar umbrales),
 * así que no tiene sentido guardarlos por separado. La vista previa del mapa usa el borrador.
 */
export function PestanaMetodologia({
  escala,
  niveles,
}: Pick<RespuestaConfiguracionAuditoria, 'escala' | 'niveles'>) {
  const { guardarConAviso, guardando } = useGuardarConfiguracion();
  const avisos = useAvisos();
  const [original, setOriginal] = useState(() => borradorDe({ escala, niveles }));
  const [borrador, setBorrador] = useState(original);
  const [tamanoPendiente, setTamanoPendiente] = useState<number | undefined>(undefined);

  // Si el servidor trae otra metodología (la guardamos nosotros u otra persona), se parte de ella.
  const huellaServidor = JSON.stringify(borradorDe({ escala, niveles }));
  const [huellaVista, setHuellaVista] = useState(huellaServidor);
  if (huellaVista !== huellaServidor) {
    const nuevo = borradorDe({ escala, niveles });
    setHuellaVista(huellaServidor);
    setOriginal(nuevo);
    setBorrador(nuevo);
  }

  const problemas = validarNiveles(borrador.tamano, borrador.niveles);
  const nombresVacios =
    borrador.niveles.some((nivel) => nivel.nombre.trim() === '') ||
    [...borrador.impacto, ...borrador.probabilidad].some((punto) => punto.nombre.trim() === '');
  const hayCambios = JSON.stringify(borrador) !== JSON.stringify(original);
  const maximo = puntajeMaximo(borrador.tamano);

  function cambiarTamano(tamano: number): void {
    setBorrador((anterior) => ({
      ...anterior,
      tamano,
      impacto: ajustarPuntos(anterior.impacto, tamano),
      probabilidad: ajustarPuntos(anterior.probabilidad, tamano),
    }));
  }

  function cambiarPunto(
    eje: 'impacto' | 'probabilidad',
    valor: number,
    cambios: Partial<Punto>,
  ): void {
    setBorrador((anterior) => ({
      ...anterior,
      [eje]: anterior[eje].map((punto) =>
        punto.valor === valor ? { ...punto, ...cambios } : punto,
      ),
    }));
  }

  function cambiarNivel(indice: number, cambios: Partial<Nivel>): void {
    setBorrador((anterior) => ({
      ...anterior,
      niveles: anterior.niveles.map((nivel, posicion) =>
        posicion === indice ? { ...nivel, ...cambios } : nivel,
      ),
    }));
  }

  async function guardar(): Promise<void> {
    const respuesta = await guardarConAviso<{ unidadesAjustadas: number }>({
      metodo: 'PUT',
      ruta: '/escala-riesgo',
      cuerpo: {
        tamano: borrador.tamano,
        impacto: borrador.impacto,
        probabilidad: borrador.probabilidad,
        niveles: borrador.niveles,
      },
    });
    // Si la escala bajó, se explica el efecto sobre los PAAR en borrador.
    if (respuesta && respuesta.unidadesAjustadas > 0) {
      avisos.mostrar(
        t('configuracion.metodologia.guardadoAjustadas', { cantidad: respuesta.unidadesAjustadas }),
      );
    }
  }

  const eje = (clave: 'impacto' | 'probabilidad') => (
    <Tarjeta titulo={t(`configuracion.metodologia.${clave}`)}>
      <div className="configuracion__puntos">
        {borrador[clave].map((punto) => (
          <div key={punto.valor} className="configuracion__punto">
            <strong>{punto.valor}</strong>
            <CampoTexto
              etiqueta={`${t(`configuracion.metodologia.${clave}`)}: ${t('configuracion.metodologia.nombrePunto')} ${String(punto.valor)}`}
              value={punto.nombre}
              maxLength={60}
              onChange={(evento) => {
                cambiarPunto(clave, punto.valor, { nombre: evento.target.value });
              }}
            />
            <CampoTexto
              etiqueta={`${t(`configuracion.metodologia.${clave}`)}: ${t('configuracion.metodologia.criterioPunto')} ${String(punto.valor)}`}
              value={punto.criterio}
              maxLength={400}
              onChange={(evento) => {
                cambiarPunto(clave, punto.valor, { criterio: evento.target.value });
              }}
            />
          </div>
        ))}
      </div>
    </Tarjeta>
  );

  return (
    <div className="configuracion__rejilla">
      <Tarjeta titulo={t('configuracion.metodologia.titulo')}>
        <p className="configuracion__ayuda">{t('configuracion.metodologia.descripcion')}</p>
        <CampoSeleccion
          etiqueta={t('configuracion.metodologia.tamano')}
          ayuda={t('configuracion.metodologia.tamanoAyuda')}
          value={String(borrador.tamano)}
          opciones={TAMANOS_ESCALA.map((n) => ({
            valor: String(n),
            etiqueta: t('configuracion.metodologia.tamanoOpcion', { n }),
          }))}
          onChange={(evento) => {
            // Cambiar el tamaño afecta a los borradores del PAAR: se pide confirmación antes de tocar el borrador local.
            setTamanoPendiente(Number(evento.target.value));
          }}
        />
      </Tarjeta>

      {eje('impacto')}
      {eje('probabilidad')}

      <Tarjeta titulo={t('configuracion.metodologia.niveles')}>
        <p className="configuracion__ayuda">
          {t('configuracion.metodologia.nivelesAyuda', { maximo })}
        </p>
        <div className="configuracion__niveles">
          {borrador.niveles.map((nivel, indice) => (
            <div key={indice} className="configuracion__nivel">
              <CampoTexto
                etiqueta={`${t('configuracion.metodologia.nivelNombre')} ${String(indice + 1)}`}
                value={nivel.nombre}
                maxLength={40}
                onChange={(evento) => {
                  cambiarNivel(indice, { nombre: evento.target.value });
                }}
              />
              <CampoTexto
                etiqueta={`${t('configuracion.metodologia.nivelDesde')} ${String(indice + 1)}`}
                type="number"
                min={1}
                max={maximo}
                value={Number.isNaN(nivel.desdePuntaje) ? '' : String(nivel.desdePuntaje)}
                onChange={(evento) => {
                  cambiarNivel(indice, {
                    desdePuntaje:
                      evento.target.value === '' ? Number.NaN : Number(evento.target.value),
                  });
                }}
              />
              <CampoSeleccion
                etiqueta={`${t('configuracion.metodologia.nivelColor')} ${String(indice + 1)}`}
                value={nivel.color}
                opciones={COLORES_NIVEL_RIESGO.map((color) => ({
                  valor: color,
                  etiqueta: t(`configuracion.metodologia.colores.${color}`),
                }))}
                onChange={(evento) => {
                  cambiarNivel(indice, { color: evento.target.value as ColorNivelRiesgo });
                }}
              />
              <CampoTexto
                etiqueta={`${t('configuracion.metodologia.nivelFrecuencia')} ${String(indice + 1)}`}
                value={nivel.frecuenciaAuditoria}
                maxLength={200}
                onChange={(evento) => {
                  cambiarNivel(indice, { frecuenciaAuditoria: evento.target.value });
                }}
              />
              <BotonIcono
                etiqueta={t('configuracion.metodologia.quitarNivel', {
                  nombre: nivel.nombre || String(indice + 1),
                })}
                icono={<Trash2 />}
                variante="peligro"
                onClick={() => {
                  setBorrador((anterior) => ({
                    ...anterior,
                    niveles: anterior.niveles.filter((_, posicion) => posicion !== indice),
                  }));
                }}
              />
            </div>
          ))}
        </div>
        <Boton
          variante="secundario"
          icono={<Plus size={16} />}
          onClick={() => {
            setBorrador((anterior) => ({
              ...anterior,
              niveles: [
                ...anterior.niveles,
                { nombre: '', desdePuntaje: Number.NaN, color: 'verde', frecuenciaAuditoria: '' },
              ],
            }));
          }}
        >
          {t('configuracion.metodologia.agregarNivel')}
        </Boton>
        {problemas.length > 0 ? (
          <ul className="configuracion__problemas" role="alert">
            {problemas.map((problema) => (
              <li key={problema}>{t(`errores.problemas.${problema}`)}</li>
            ))}
          </ul>
        ) : null}
      </Tarjeta>

      <Tarjeta titulo={t('configuracion.metodologia.vistaPrevia')}>
        <MapaCalor
          descripcion={t('configuracion.metodologia.vistaPreviaDescripcion', {
            n: borrador.tamano,
          })}
          tamano={borrador.tamano}
          etiquetaImpacto={t('configuracion.metodologia.impacto')}
          etiquetaProbabilidad={t('configuracion.metodologia.probabilidad')}
          nivelDePuntaje={(puntaje) => {
            const nivel = nivelDePuntaje(
              borrador.niveles.filter((candidato) => Number.isInteger(candidato.desdePuntaje)),
              puntaje,
            );
            return nivel ? { nombre: nivel.nombre, color: nivel.color } : undefined;
          }}
        />
      </Tarjeta>

      <div className="configuracion__acciones configuracion__acciones--pie">
        {hayCambios ? null : (
          <span className="configuracion__ayuda">{t('configuracion.metodologia.sinCambios')}</span>
        )}
        <Boton
          variante="secundario"
          disabled={!hayCambios}
          onClick={() => {
            setBorrador(original);
          }}
        >
          {t('configuracion.metodologia.descartar')}
        </Boton>
        <Boton
          disabled={!hayCambios || problemas.length > 0 || nombresVacios}
          cargando={guardando}
          onClick={() => {
            void guardar();
          }}
        >
          {t('configuracion.metodologia.guardar')}
        </Boton>
      </div>

      <DialogoConfirmacion
        abierto={tamanoPendiente !== undefined}
        alCerrar={() => {
          setTamanoPendiente(undefined);
        }}
        titulo={t('configuracion.metodologia.confirmarTitulo')}
        descripcion={t('configuracion.metodologia.confirmarDescripcion', {
          antes: borrador.tamano,
          despues: tamanoPendiente ?? borrador.tamano,
        })}
        textoConfirmar={t('configuracion.metodologia.confirmar')}
        textoCancelar={t('comun.cancelar')}
        alConfirmar={() => {
          if (tamanoPendiente !== undefined) cambiarTamano(tamanoPendiente);
          setTamanoPendiente(undefined);
        }}
      />
    </div>
  );
}
