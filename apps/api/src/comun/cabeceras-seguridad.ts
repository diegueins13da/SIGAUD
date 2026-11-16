import type { FastifyInstance } from 'fastify';

/** Política de contenido de 08 §6: todo del mismo origen, sin CDN; las fuentes van empaquetadas. */
export const POLITICA_CONTENIDO =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

/**
 * Agrega a toda respuesta las cabeceras de protección web (08 §6). `Strict-Transport-Security`
 * solo se envía cuando la dirección pública es HTTPS: con HTTP plano el navegador la ignoraría y
 * confundiría a quien prueba en una red interna.
 */
export function instalarCabecerasSeguridad(servidor: FastifyInstance, conHsts: boolean): void {
  servidor.addHook('onSend', (peticion, respuesta, _contenido, terminar) => {
    // SEC-08: las respuestas de la API llevan datos de la persona y no deben quedar en cachés compartidas ni del
    // navegador. Una ruta que fija su propia política (el logo, los archivos) no se pisa.
    if (peticion.url.startsWith('/api/') && !respuesta.hasHeader('Cache-Control')) {
      void respuesta.header('Cache-Control', 'no-store');
    }
    // Una ruta puede fijar una política más estricta (el logo se entrega con `sandbox`): no se pisa.
    if (!respuesta.hasHeader('Content-Security-Policy')) {
      void respuesta.header('Content-Security-Policy', POLITICA_CONTENIDO);
    }
    void respuesta.header('X-Content-Type-Options', 'nosniff');
    void respuesta.header('X-Frame-Options', 'DENY');
    void respuesta.header('Referrer-Policy', 'same-origin');
    void respuesta.header(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    if (conHsts) {
      void respuesta.header('Strict-Transport-Security', 'max-age=31536000');
    }
    terminar();
  });
}
