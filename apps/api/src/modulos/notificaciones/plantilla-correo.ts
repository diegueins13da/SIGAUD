/**
 * Plantillas de correo (RF-70): sustitución de `{marcadores}` y diseño HTML accesible. Son funciones puras: lo que
 * escribe la cooperativa en el asunto y el cuerpo de cada regla de alerta se rellena con los datos del caso y se
 * escapa antes de entrar al HTML.
 */

export type ValoresPlantilla = Readonly<Record<string, string | number>>;

/** Escapa el texto para que entre en el HTML de un correo sin poder inyectar marcado. */
export function escaparHtml(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Reemplaza cada `{clave}` por su valor. Un marcador sin valor se deja como está, para que un error en la
 * plantilla de la cooperativa se vea en el correo y no desaparezca en silencio.
 */
export function rellenarPlantilla(plantilla: string, valores: ValoresPlantilla): string {
  return plantilla.replaceAll(/\{(\w+)\}/g, (coincidencia, nombre: string) => {
    // El nombre sale del texto de la plantilla, y el valor, del propio código: no hay datos externos como clave.
    // eslint-disable-next-line security/detect-object-injection
    const valor = valores[nombre];
    return valor === undefined ? coincidencia : String(valor);
  });
}

export interface DatosCorreo {
  /** Nombre de la cooperativa: sale en la cabecera y en el pie. */
  readonly organizacion: string;
  /** El asunto del correo, que también es su título. */
  readonly titulo: string;
  /** Cada elemento es un párrafo de texto simple. */
  readonly parrafos: readonly string[];
  /** Botón hacia la pantalla donde se resuelve lo que el correo cuenta. */
  readonly enlace?: { readonly texto: string; readonly url: string };
  readonly pie?: string;
}

const COLOR_TEXTO = '#1f2933';
const COLOR_ENLACE = '#1d4f8a';
const COLOR_SUAVE = '#52606d';

/** Solo se enlazan direcciones `http` o `https`: nunca `javascript:` ni otros esquemas. */
function direccionSegura(url: string): string | undefined {
  try {
    const analizada = new URL(url);
    return analizada.protocol === 'https:' || analizada.protocol === 'http:'
      ? analizada.href
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * El correo en HTML accesible (06 §9): idioma declarado, un título de primer nivel, texto de 16 px con contraste
 * alto, un enlace con texto descriptivo y la dirección escrita también como texto, para los lectores de correo que
 * no muestran botones. Los estilos van en línea porque los clientes de correo ignoran las hojas de estilo.
 */
export function armarCorreoHtml(datos: DatosCorreo): string {
  const direccion = datos.enlace ? direccionSegura(datos.enlace.url) : undefined;
  const parrafos = datos.parrafos
    .map(
      (parrafo) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:${COLOR_TEXTO}">${escaparHtml(parrafo)}</p>`,
    )
    .join('\n');
  const enlace =
    datos.enlace && direccion
      ? `<p style="margin:24px 0 8px"><a href="${escaparHtml(direccion)}" style="display:inline-block;padding:12px 20px;background:${COLOR_ENLACE};color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;border-radius:6px">${escaparHtml(datos.enlace.texto)}</a></p>
<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:${COLOR_SUAVE}">Si el botón no funciona, copie esta dirección en su navegador: <a href="${escaparHtml(direccion)}" style="color:${COLOR_ENLACE}">${escaparHtml(direccion)}</a></p>`
      : '';
  const pie = datos.pie
    ? `<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:${COLOR_SUAVE}">${escaparHtml(datos.pie)}</p>`
    : '';
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaparHtml(datos.titulo)}</title>
</head>
<body style="margin:0;padding:24px;background:#f5f7fa;font-family:Arial,Helvetica,sans-serif">
<main style="max-width:600px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #d9e2ec;border-radius:8px">
<p style="margin:0 0 16px;font-size:14px;font-weight:bold;color:${COLOR_SUAVE}">${escaparHtml(datos.organizacion)}</p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:${COLOR_TEXTO}">${escaparHtml(datos.titulo)}</h1>
${parrafos}
${enlace}
<hr style="border:0;border-top:1px solid #d9e2ec;margin:24px 0 16px">
${pie}
<p style="margin:0;font-size:14px;line-height:1.5;color:${COLOR_SUAVE}">Mensaje automático de SIGAUD · ${escaparHtml(datos.organizacion)}. No responda a este correo.</p>
</main>
</body>
</html>`;
}
