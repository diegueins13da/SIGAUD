import { zodResolver } from '@hookform/resolvers/zod';
import { esquemaCodigoDobleFactor, esquemaIngreso, type EntradaIngreso } from '@sigaud/shared';
import { Boton, CampoTexto } from '@sigaud/ui';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import { LogIn } from 'lucide-react';
import { ErrorApi } from '../api/cliente';
import { mensajeDeError, t } from '../i18n/textos';
import { useProveedores } from './proveedores';
import { useSesion, type InscripcionDobleFactor } from './sesion';

/** Al aparecer cada paso, el foco va a su primer campo para que se pueda seguir con el teclado. */
function useEnfocarPrimerCampo() {
  const referencia = useRef<HTMLFormElement>(null);
  useEffect(() => {
    referencia.current?.querySelector('input')?.focus();
  }, []);
  return referencia;
}

type Etapa = 'credenciales' | 'verificar' | 'inscribir' | 'recuperacion';

const MOTIVOS_ENTRA = [
  'entra_cancelado',
  'entra_invalido',
  'entra_no_disponible',
  'entra_sin_cuenta',
];

/**
 * Página a la que volver tras ingresar: la que pidió antes de la pantalla de ingreso. Solo se acepta una
 * ruta interna (empieza con «/» y no con «//»), para no redirigir a otro sitio.
 */
function destinoTrasIngresar(estadoUbicacion: unknown): string {
  const desde = (estadoUbicacion as { desde?: unknown } | null)?.desde;
  if (typeof desde !== 'string' || !desde.startsWith('/') || desde.startsWith('//')) return '/';
  return desde.startsWith('/ingreso') ? '/' : desde;
}

function textoDeError(error: unknown): string {
  return error instanceof ErrorApi ? mensajeDeError(error.codigo) : mensajeDeError('ERROR_INTERNO');
}

/** Pantalla de ingreso (RF-01): usuario y contraseña y, si el rol lo exige, el segundo factor (08 §1). */
export function PaginaIngreso() {
  const { estado, sesionExpirada, ingresar, inscribirDobleFactor, completarIngreso } = useSesion();
  const [etapaElegida, setEtapa] = useState<Etapa>('credenciales');
  const [ingresando, setIngresando] = useState(false);
  const [inscripcion, setInscripcion] = useState<InscripcionDobleFactor | undefined>(undefined);
  const [codigosRecuperacion, setCodigosRecuperacion] = useState<string[]>([]);
  const [errorGeneral, setErrorGeneral] = useState<string | undefined>(undefined);
  const proveedores = useProveedores();
  const [parametros] = useSearchParams();
  const ubicacion = useLocation();
  const errorDeUrl = parametros.get('error');
  const avisoEntra =
    errorDeUrl !== null && MOTIVOS_ENTRA.includes(errorDeUrl)
      ? errorDeUrl.replace('entra_', '')
      : undefined;

  // Al recargar la página con la contraseña ya aceptada, la sesión parcial pide directamente el código.
  const etapa: Etapa =
    etapaElegida === 'credenciales' && estado === 'parcial' && !ingresando
      ? 'verificar'
      : etapaElegida;

  // Con la sesión completa y sin códigos pendientes de guardar, se entra a la aplicación.
  if (estado === 'activa' && etapa !== 'recuperacion') {
    return <Navigate to={destinoTrasIngresar(ubicacion.state)} replace />;
  }

  return (
    <main className="ingreso">
      <section className="ingreso__panel" aria-labelledby="ingreso-titulo">
        <h1 id="ingreso-titulo" className="ingreso__marca">
          {t('ingreso.titulo')}
        </h1>
        <p className="ingreso__subtitulo">{t('ingreso.subtitulo')}</p>

        {sesionExpirada && etapa === 'credenciales' ? (
          <p className="ingreso__aviso" role="status">
            {t('ingreso.sesionTerminada')}
          </p>
        ) : null}

        {etapa === 'credenciales' && avisoEntra ? (
          <p className="ingreso__error" role="alert">
            {t(`ingreso.entra.${avisoEntra}`)}
          </p>
        ) : null}

        {etapa === 'credenciales' && (proveedores?.local !== false || proveedores.ldap) ? (
          <FormularioCredenciales
            error={errorGeneral}
            alEnviar={async (entrada) => {
              setErrorGeneral(undefined);
              setIngresando(true);
              try {
                const resultado = await ingresar(entrada);
                if (resultado.requiereInscripcion) {
                  setInscripcion(await inscribirDobleFactor());
                  setEtapa('inscribir');
                } else if (resultado.requiereDobleFactor) {
                  setEtapa('verificar');
                }
              } catch (error) {
                setErrorGeneral(textoDeError(error));
              } finally {
                setIngresando(false);
              }
            }}
          />
        ) : null}

        {etapa === 'credenciales' && proveedores?.entra ? (
          <div className="ingreso__externo">
            {proveedores.local || proveedores.ldap ? (
              <p className="ingreso__separador">{t('ingreso.entra.o')}</p>
            ) : null}
            <a className="sg-boton sg-boton--secundario" href="/api/v1/autenticacion/entra/inicio">
              <LogIn size={16} aria-hidden="true" /> {t('ingreso.entra.boton')}
            </a>
          </div>
        ) : null}

        {etapa === 'verificar' ? (
          <FormularioVerificacion
            alConfigurar={async () => {
              setInscripcion(await inscribirDobleFactor());
              setEtapa('inscribir');
            }}
          />
        ) : null}

        {etapa === 'inscribir' && inscripcion ? (
          <FormularioInscripcion
            inscripcion={inscripcion}
            alActivar={(codigos) => {
              setCodigosRecuperacion(codigos);
              setEtapa('recuperacion');
            }}
          />
        ) : null}

        {etapa === 'recuperacion' ? (
          <section aria-labelledby="recuperacion-titulo">
            <h2 id="recuperacion-titulo">{t('ingreso.recuperacion.titulo')}</h2>
            <p>{t('ingreso.recuperacion.descripcion')}</p>
            <ul className="ingreso__codigos">
              {codigosRecuperacion.map((codigo) => (
                <li key={codigo}>
                  <code>{codigo}</code>
                </li>
              ))}
            </ul>
            <Boton
              onClick={() => {
                void completarIngreso().then(() => {
                  setEtapa('credenciales');
                });
              }}
            >
              {t('ingreso.recuperacion.listo')}
            </Boton>
          </section>
        ) : null}
      </section>
    </main>
  );
}

function FormularioCredenciales({
  error,
  alEnviar,
}: {
  error: string | undefined;
  alEnviar: (entrada: EntradaIngreso) => Promise<void>;
}) {
  const enfocar = useEnfocarPrimerCampo();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EntradaIngreso>({ resolver: zodResolver(esquemaIngreso) });

  return (
    <form
      ref={enfocar}
      className="ingreso__formulario"
      noValidate
      onSubmit={(evento) => void handleSubmit(alEnviar)(evento)}
    >
      <CampoTexto
        etiqueta={t('ingreso.usuario')}
        ayuda={t('ingreso.usuarioAyuda')}
        autoComplete="username"
        error={errors.nombreUsuario ? t('ingreso.campoObligatorio') : undefined}
        {...register('nombreUsuario')}
      />
      <CampoTexto
        etiqueta={t('ingreso.contrasena')}
        type="password"
        autoComplete="current-password"
        error={errors.contrasena ? t('ingreso.campoObligatorio') : undefined}
        {...register('contrasena')}
      />
      {error ? (
        <p className="ingreso__error" role="alert">
          {error}
        </p>
      ) : null}
      <Boton type="submit" cargando={isSubmitting}>
        {t('ingreso.ingresar')}
      </Boton>
      <p className="ingreso__ayuda">
        <Link to="/olvido-contrasena">{t('contrasena.olvido.enlace')}</Link>
      </p>
    </form>
  );
}

function useFormularioCodigo(alEnviar: (codigo: string) => Promise<void>) {
  const [error, setError] = useState<string | undefined>(undefined);
  const formulario = useForm<{ codigo: string }>({
    resolver: zodResolver(esquemaCodigoDobleFactor),
  });
  const enviar = formulario.handleSubmit(async ({ codigo }) => {
    setError(undefined);
    try {
      await alEnviar(codigo);
    } catch (fallo) {
      setError(textoDeError(fallo));
    }
  });
  return { formulario, error, enviar };
}

function FormularioVerificacion({ alConfigurar }: { alConfigurar: () => Promise<void> }) {
  const enfocar = useEnfocarPrimerCampo();
  const { verificarDobleFactor } = useSesion();
  const { formulario, error, enviar } = useFormularioCodigo(verificarDobleFactor);
  const {
    register,
    formState: { errors, isSubmitting },
  } = formulario;
  return (
    <form
      ref={enfocar}
      className="ingreso__formulario"
      noValidate
      onSubmit={(evento) => void enviar(evento)}
    >
      <h2>{t('ingreso.verificacion.titulo')}</h2>
      <p>{t('ingreso.verificacion.descripcion')}</p>
      <CampoTexto
        etiqueta={t('ingreso.verificacion.codigo')}
        autoComplete="one-time-code"
        inputMode="numeric"
        error={errors.codigo ? t('ingreso.campoObligatorio') : undefined}
        {...register('codigo')}
      />
      {error ? (
        <p className="ingreso__error" role="alert">
          {error}
        </p>
      ) : null}
      <Boton type="submit" cargando={isSubmitting}>
        {t('ingreso.verificacion.verificar')}
      </Boton>
      <Boton
        variante="secundario"
        onClick={() => {
          void alConfigurar();
        }}
      >
        {t('ingreso.verificacion.configurar')}
      </Boton>
    </form>
  );
}

function FormularioInscripcion({
  inscripcion,
  alActivar,
}: {
  inscripcion: InscripcionDobleFactor;
  alActivar: (codigosRecuperacion: string[]) => void;
}) {
  const enfocar = useEnfocarPrimerCampo();
  const { confirmarDobleFactor } = useSesion();
  const [imagenQr, setImagenQr] = useState<string | undefined>(undefined);
  const { formulario, error, enviar } = useFormularioCodigo(async (codigo) => {
    alActivar(await confirmarDobleFactor(codigo));
  });
  const {
    register,
    formState: { errors, isSubmitting },
  } = formulario;

  useEffect(() => {
    let vigente = true;
    void QRCode.toDataURL(inscripcion.uriOtpauth, { margin: 1, width: 192 }).then((url) => {
      if (vigente) setImagenQr(url);
    });
    return () => {
      vigente = false;
    };
  }, [inscripcion.uriOtpauth]);

  return (
    <form
      ref={enfocar}
      className="ingreso__formulario"
      noValidate
      onSubmit={(evento) => void enviar(evento)}
    >
      <h2>{t('ingreso.inscripcion.titulo')}</h2>
      <p>{t('ingreso.inscripcion.descripcion')}</p>
      {imagenQr ? (
        <img
          className="ingreso__qr"
          src={imagenQr}
          alt={t('ingreso.inscripcion.qr')}
          width={192}
          height={192}
        />
      ) : null}
      <p>
        {t('ingreso.inscripcion.secreto')} <code>{inscripcion.secreto}</code>
      </p>
      <CampoTexto
        etiqueta={t('ingreso.verificacion.codigo')}
        autoComplete="one-time-code"
        inputMode="numeric"
        error={errors.codigo ? t('ingreso.campoObligatorio') : undefined}
        {...register('codigo')}
      />
      {error ? (
        <p className="ingreso__error" role="alert">
          {error}
        </p>
      ) : null}
      <Boton type="submit" cargando={isSubmitting}>
        {t('ingreso.inscripcion.activar')}
      </Boton>
    </form>
  );
}
