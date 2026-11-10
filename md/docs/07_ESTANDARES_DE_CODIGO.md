# 07 · Estándares de código

## 1. General

- **TypeScript estricto** en todo el monorepo: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`.
- Prohibido:
  - `any` (use `unknown` y acote el tipo);
  - `@ts-ignore` (`@ts-expect-error` solo con comentario y tarea asociada);
  - `as unknown as`.
- **Idioma: todo en español** (ADR-020). Variables, constantes, funciones, clases, archivos, tablas, columnas, rutas y campos de la API, valores de enums, permisos, códigos de error, comentarios, documentación y mensajes internos. Los textos para el usuario van en `i18n/es.json`. Las reglas y el vocabulario están en `13_VOCABULARIO.md`.
  - Nombres completos y descriptivos: nada de `cfg`, `usr`, `tmp`, `data` ni `item`.
  - Sin tildes ni ñ en los identificadores (`anio`, `tamano`, `contrasena`).
  - Los comentarios explican el propósito o la razón, no repiten el código.
  - Se conservan en inglés solo los nombres que imponen el lenguaje, el framework o las dependencias (`@Controller`, `findMany`, `describe`, `tsconfig.json`…).
- **Formato:** Prettier (ancho 100, comillas simples, coma final). **Lint:** ESLint con `typescript-eslint` (*strict-type-checked*), `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y` y `eslint-plugin-import` (sin dependencias circulares).
- **Node 22 LTS o superior** (ADR-017) y **npm workspaces**. El *lockfile* (`package-lock.json`) siempre va en el repositorio.

## 2. Nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Archivos | `kebab-case` con sufijo de rol | `hallazgo.estado.ts`, `plan-accion.servicio.ts` |
| Clases, tipos, componentes | `PascalCase` | `HallazgosServicio`, `FormularioRespuesta` |
| Funciones y variables | `camelCase` | `calcularNivelRiesgo` |
| Constantes | `MAYUSCULAS_CON_GUION_BAJO` | `TAMANO_MAXIMO_SUBIDA_MB` |
| Enums (uniones de textos) | `snake_case` en minúscula | `'plan_por_aprobar_auditor'` |
| Tablas y columnas | `snake_case` (Prisma `@@map` / `@map`) | `entregables_hallazgo.validado_en` |
| Rutas de la API | `kebab-case` y plural | `/solicitudes-cambio/:id/aprobar` |
| Campos JSON de la API | `camelCase` | `fechaPropuesta` |
| Permisos | `recurso.accion` | `plan_accion.aprobar` |
| Códigos de error | `MAYUSCULAS_CON_GUION_BAJO` | `INFORME_NO_LISTO` |

Sufijos de archivo: `.modulo.ts`, `.controlador.ts`, `.servicio.ts`, `.repositorio.ts`, `.estado.ts`, `.eventos.ts`, `.prueba.ts` (unitarias) y `.prueba-integracion.ts` (con base de datos real).

## 3. Backend (NestJS)

```
modulos/hallazgos/
  hallazgos.modulo.ts
  hallazgos.controlador.ts        # HTTP: valida (TuberiaZod), @RequierePermiso, llama al servicio
  hallazgos.servicio.ts           # casos de uso
  hallazgos.repositorio.ts        # consultas Prisma complejas (opcional)
  hallazgos.eventos.ts            # eventos que emite o escucha
  dto/                            # re-exporta los esquemas de packages/shared
  hallazgos.servicio.prueba.ts
dominio/hallazgo.estado.ts        # transiciones puras + hallazgo.estado.prueba.ts
```

**Reglas**

1. **Controladores delgados:** sin lógica de negocio ni Prisma.
2. **Las transiciones de estado solo en `dominio/`**, como funciones puras:
   ```ts
   export function aprobarPlanAccion(hallazgo: InstantaneaHallazgo, actor: Actor, plazos: ConfiguracionPlazos):
     Resultado<TransicionHallazgo, ErrorDeNegocio>
   ```
   Devuelven el nuevo estado y los **efectos** (eventos, notificaciones y registros) que el servicio aplica.
3. **Transacciones:** cada caso de uso que cambia datos usa `prisma.$transaction`, e incluye la bitácora y la bandeja de salida en la misma transacción.
4. **Autorización en dos capas:**
   - `GuardiaPermisos` (global y **segura por defecto**): ¿el rol tiene el permiso? Toda ruta declara `@RequierePermiso(...)` o `@Publico()`; una ruta sin ninguna de las dos se rechaza con `PROHIBIDO`, para que ninguna quede abierta por olvido.
   - Política del caso de uso: ¿la persona es el dueño del informe o del hallazgo? ¿el nivel corresponde? ¿viola la segregación? Si no, lanza `ErrorProhibido('VIOLACION_SEGREGACION')`.
5. **Alcance de datos:** los repositorios reciben el `Actor` y aplican el filtro de alcance (por ejemplo, el auditado solo ve sus cargos). Nunca se filtra solo en el controlador.
6. **Errores:** lance `ErrorDeNegocio(codigo, detalles)`, `ErrorNoEncontrado` o `ErrorDeConflicto`. Un filtro global los traduce al formato de `05_ESPECIFICACION_API.md` §2. Los mensajes de la API son códigos estables; el texto para la persona lo pone la interfaz.
7. **Configuración siempre desde `ConfiguracionAuditoriaServicio`** (con caché e invalidación al editar). Prohibido escribir constantes de negocio, como "90 días" o "Consejo de Vigilancia".
8. **Fechas:** `date-fns` y `date-fns-tz`. Las fechas de negocio se manejan como `AAAA-MM-DD`. "Hoy" se calcula en la zona horaria configurada y se inyecta como `Reloj` (para poder probarlo).
9. **Archivos:** solo con `AlmacenamientoServicio`, que valida la ruta (sin `..`), calcula el SHA-256 en *streaming* y nunca construye rutas con datos del usuario sin normalizar.
10. **Registros:** con el registro de Pino y contexto (`idPeticion`, `usuarioId`). Nunca registre contraseñas, tokens, secretos ni el contenido de las evidencias.

## 4. Interfaz (React)

```
apps/web/src/caracteristicas/hallazgos/
  api.ts                 # hooks de TanStack Query (useHallazgos, useResponderHallazgo…)
  PaginaHallazgos.tsx
  PanelHallazgo.tsx
  componentes/FormularioRespuesta.tsx
  hallazgos.prueba.tsx
```

**Reglas**

1. Componentes funcionales con *hooks*. Un componente por archivo y menos de ~200 líneas; si crece, divídalo.
2. **Estado del servidor solo con TanStack Query.** Las mutaciones invalidan las *queries* afectadas. No copie datos del servidor en estado local.
3. **Formularios** con React Hook Form + `zodResolver(esquema)`, usando el esquema de `packages/shared`.
4. **Permisos en la interfaz** con `usePermiso('hallazgo.responder')`, solo para mostrar u ocultar. El backend siempre vuelve a validar.
5. **Textos** con `t('hallazgos.responder.titulo')`. Los nombres configurables vienen de `useConfiguracionOrganizacion()`.
6. Componentes visuales **solo** de `packages/ui`. No use estilos sueltos con colores fijos: use los tokens.
7. Accesibilidad: ver `06_GUIA_DE_INTERFAZ.md` §9. `eslint-plugin-jsx-a11y` debe pasar sin advertencias.
8. Rutas *lazy* por módulo, para que la carga inicial pese menos de 250 KB comprimida.

## 5. Paquete `shared`

- `esquemas/`: esquemas Zod de entrada y salida. Los tipos se derivan con `z.infer`.
- `enumeraciones.ts`: estados y tipos como uniones de textos con `as const`.
- `permisos.ts`: la matriz de permisos por rol base (la fuente de verdad de `02_FLUJOS_DE_USUARIO.md` §2).
- `errores.ts`: los códigos de error.
- `comunes.ts` y `salud.ts`: paginación, fechas y respuestas comunes.
- Sin dependencias de Node ni del DOM: se usa en los dos lados.

## 6. Base de datos (Prisma)

- Un solo `schema.prisma`. Modelos en `PascalCase` en español con `@@map("snake_case")`; campos en `camelCase` con `@map`.
- Una migración por cambio lógico, con un nombre descriptivo (`agregar_niveles_reprogramacion`). Revise el SQL generado.
- Los triggers, índices parciales y `CHECK` que Prisma no expresa van en SQL manual dentro de la migración (`migration.sql`).
- Nada de `prisma db push` fuera de desarrollo local.
- *Semillas:* `semilla-demo.ts`, solo para desarrollo y demostración.

## 7. Git

- Rama `main`, protegida. Ramas `funcion/RF-41-plan-accion`, `correccion/…` o `tarea/…`.
- *Commits* con **Conventional Commits**: el tipo y el alcance en la forma estándar y la descripción en español, por ejemplo `feat(hallazgos): agrega la aprobación del plan de acción (RF-43)`.
- Cada PR trae:
  - la descripción, los requisitos o flujos que cubre y las capturas si toca la interfaz;
  - las pruebas;
  - los documentos actualizados.
- Revisión obligatoria de una persona. La CI debe pasar: lint, typecheck, pruebas, *build* y auditoría de dependencias.
- Versionado semántico. `CHANGELOG.md` generado desde los *commits*.

## 8. Dependencias

- Solo licencias MIT, Apache-2.0, BSD o ISC. Sin módulos nativos que deban compilarse en el servidor de la cooperativa (por ejemplo, use `@node-rs/argon2` con binarios precompilados, no `argon2` con compilación).
- Agregar una dependencia requiere una entrada en `12_DECISIONES.md` si es de *runtime* del backend.
- `npm audit --omit=dev` sin vulnerabilidades altas ni críticas para publicar.
