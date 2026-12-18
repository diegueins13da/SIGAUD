-- Área del mensaje: el nombre se toma al enviar (ver MARCA_AREA en bandeja-salida.servicio.ts).
ALTER TABLE "mensajes_salida" ADD COLUMN "cargo_id" UUID;
