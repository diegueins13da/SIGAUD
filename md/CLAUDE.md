# CLAUDE.md — Punto de entrada para Claude Code

Lea primero **`AGENTS.md`**. Contiene las reglas, el glosario y los comandos del proyecto, y aplica igual a Claude Code. Este archivo solo agrega lo específico de Claude Code.

## Al empezar una sesión

1. Lea `AGENTS.md` y `docs/11_TAREAS.md` para saber qué está en curso.
2. Para la tarea elegida, lea las secciones pertinentes de:
   - `docs/01_REQUISITOS_DEL_PRODUCTO.md`: requisito con su código (RF-xx);
   - `docs/02_FLUJOS_DE_USUARIO.md`: flujo (F-xx) y matriz de permisos;
   - `docs/04_BASE_DE_DATOS.md` y `docs/05_ESPECIFICACION_API.md`.
3. Si la tarea toca la interfaz, revise `docs/06_GUIA_DE_INTERFAZ.md`. El prototipo navegable es la referencia visual y de comportamiento.

## Forma de trabajo

- **Planifique antes de editar.** Para tareas de más de un archivo, proponga primero el plan (entidades, migraciones, endpoints, pantallas, pruebas) y espere confirmación.
- **Reglas de negocio primero, con pruebas.** Las transiciones de estado (hallazgo, informe, PAAR, solicitudes) viven en `apps/api/src/dominio/` como funciones puras o máquinas de estado, con pruebas unitarias, antes de exponerlas en la API.
- **Casos de uso en servicios** de cada módulo NestJS (`apps/api/src/modulos/<módulo>/*.servicio.ts`). Los controladores solo traducen HTTP ↔ caso de uso.
- **Toda acción que cambia datos** debe:
  1. validarse con un esquema Zod de `packages/shared`;
  2. autorizarse (`@RequierePermiso` + política de segregación);
  3. ejecutarse en una transacción (`prisma.$transaction`);
  4. registrar la bitácora (`BitacoraServicio`);
  5. encolar la notificación que corresponda (`BandejaSalidaServicio`).
- **Migraciones:** `npm run bd:migrar:desarrollo -- --name <nombre>`. Revise el SQL generado antes de confirmarla.
- **No agregue paquetes** npm sin registrarlo en `docs/12_DECISIONES.md`. Revise la licencia: debe permitir uso comercial sin costo por instalación (MIT, Apache-2.0, BSD o ISC). Revise también que funcione sin compilar código nativo en el servidor de la cooperativa.
- **Todo el código en español** (ADR-020): nombres, comentarios y mensajes internos. Vocabulario en `docs/13_VOCABULARIO.md`.
- **Textos de la interfaz** en `apps/web/src/i18n/es.json`. La API devuelve códigos de error que la interfaz traduce (ver `05_ESPECIFICACION_API.md` §3).

## Antes de dar por terminada una tarea

```bash
npm run lint && npm run typecheck && npm run test
```

Después:

- Actualice el estado en `docs/11_TAREAS.md` y, si hubo una decisión técnica, `docs/12_DECISIONES.md`.
- En el mensaje del *commit*, indique qué requisito (RF-xx) o flujo (F-xx) cubre.

## Prototipo

El prototipo navegable (Claude Design) muestra todas las pantallas y flujos con datos ficticios. Úselo como referencia de comportamiento, pero no copie su código: es una maqueta de un solo archivo sin backend. Si una regla del prototipo contradice estos documentos, mandan los documentos.

## Qué no hacer

- No escribir datos de una cooperativa real.
- No desactivar validaciones de permisos para "probar rápido".
- No actualizar ni borrar registros de `bitacora`, `historial_cambios_plan` ni `eventos_hallazgo`.
- No usar `any`, `as unknown as` ni `@ts-ignore` para silenciar errores de tipos.
- No hacer `git push --force` en `main` ni modificar migraciones ya publicadas.
