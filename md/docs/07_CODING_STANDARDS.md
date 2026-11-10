# 07 · Estándares de código

## 1. General

- **TypeScript estricto** en todo el monorepo: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`.
- Prohibido:
  - `any` (use `unknown` y acote el tipo);
  - `@ts-ignore` (`@ts-expect-error` solo con comentario y tarea asociada);
  - `as unknown as`.
- **Idioma:** código, nombres, comentarios técnicos y *commits* en inglés; textos para el usuario en español, en `i18n/es.json`.
- **Formato:** Prettier (ancho 100, comillas simples, coma final). **Lint:** ESLint con `typescript-eslint` (*strict-type-checked*), `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y` y `eslint-plugin-import` (sin dependencias circulares).
- **Node 22 LTS** y **npm workspaces**. El *lockfile* (`package-lock.json`) siempre va en el repositorio.

## 2. Nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Archivos | `kebab-case` | `finding.state.ts`, `action-plan.service.ts` |
| Clases, tipos, componentes | `PascalCase` | `FindingService`, `ActionPlanForm` |
| Funciones y variables | `camelCase` | `computeRiskLevel` |
| Constantes | `UPPER_SNAKE_CASE` | `MAX_UPLOAD_MB` |
| Enums (uniones de *strings*) | `snake_case` en minúscula | `'plan_pending_auditor'` |
| Tablas y columnas | `snake_case` (Prisma `@@map` / `@map`) | `finding_deliverables.validated_at` |
| Rutas de la API | `kebab-case` y plural | `/change-requests/:id/approve` |
| Permisos | `recurso.accion` | `action_plan.approve` |
| Códigos de error | `UPPER_SNAKE_CASE` | `REPORT_NOT_READY` |

## 3. Backend (NestJS)

```
modules/findings/
  findings.module.ts
  findings.controller.ts        # HTTP: valida (ZodPipe), @RequirePermission, llama al servicio
  findings.service.ts           # casos de uso
  findings.repository.ts        # consultas Prisma complejas (opcional)
  findings.events.ts            # eventos que emite o escucha
  dto/                          # re-exporta los esquemas de packages/shared
  findings.service.spec.ts
domain/finding.state.ts         # transiciones puras + finding.state.spec.ts
```

**Reglas**

1. **Controladores delgados:** sin lógica de negocio ni Prisma.
2. **Las transiciones de estado solo en `domain/`**, como funciones puras:
   ```ts
   export function approveActionPlan(f: FindingSnapshot, actor: Actor, cfg: TermConfig):
     Result<FindingTransition, BusinessError>
   ```
   Devuelven el nuevo estado y los **efectos** (eventos, notificaciones y registros) que el servicio aplica.
3. **Transacciones:** cada caso de uso que cambia datos usa `prisma.$transaction`, e incluye la bitácora y la bandeja de salida en la misma transacción.
4. **Autorización en dos capas:**
   - `PermissionsGuard`: ¿el rol tiene el permiso?
   - Política del caso de uso: ¿la persona es el auditor dueño? ¿el nivel corresponde? ¿viola la segregación? Si no, lanza `ForbiddenError('SOD_VIOLATION')`.
5. **Alcance de datos:** los repositorios reciben el `Actor` y aplican el filtro de alcance (por ejemplo, el auditado solo ve sus cargos). Nunca se filtra solo en el controlador.
6. **Errores:** lance `BusinessError(code, details)`, `NotFoundError` o `ConflictError`. Un filtro global los traduce al formato de `05_API_SPECIFICATION.md` §2. No devuelva mensajes en español desde la API.
7. **Configuración siempre desde `AuditConfigService`** (con caché e invalidación al editar). Prohibido escribir constantes de negocio, como "90 días" o "Consejo de Vigilancia".
8. **Fechas:** `date-fns` y `date-fns-tz`. Las fechas de negocio se manejan como `YYYY-MM-DD`. "Hoy" se calcula en la zona horaria configurada y se inyecta como `Clock` (para poder probarlo).
9. **Archivos:** solo con `StorageService`, que valida la ruta (sin `..`), calcula el SHA-256 en *streaming* y nunca construye rutas con datos del usuario sin normalizar.
10. **Registros:** con el `Logger` de Pino y contexto (`requestId`, `userId`). Nunca registre contraseñas, tokens, secretos ni el contenido de las evidencias.

## 4. Interfaz (React)

```
apps/web/src/features/findings/
  api.ts                 # hooks de TanStack Query (useFindings, useRespondFinding…)
  FindingsPage.tsx
  FindingDrawer.tsx
  components/ResponseForm.tsx
  findings.test.tsx
```

**Reglas**

1. Componentes funcionales con *hooks*. Un componente por archivo y menos de ~200 líneas; si crece, divídalo.
2. **Estado del servidor solo con TanStack Query.** Las mutaciones invalidan las *queries* afectadas. No copie datos del servidor en estado local.
3. **Formularios** con React Hook Form + `zodResolver(schema)`, usando el esquema de `packages/shared`.
4. **Permisos en la interfaz** con `usePermission('finding.respond')`, solo para mostrar u ocultar. El backend siempre vuelve a validar.
5. **Textos** con `t('findings.respond.title')`. Los nombres configurables vienen de `useOrgConfig()`.
6. Componentes visuales **solo** de `packages/ui`. No use estilos sueltos con colores fijos: use los tokens.
7. Accesibilidad: ver `06_UI_UX_GUIDELINES.md` §9. `eslint-plugin-jsx-a11y` debe pasar sin advertencias.
8. Rutas *lazy* por módulo, para que la carga inicial pese menos de 250 KB comprimida.

## 5. Paquete `shared`

- `schemas/`: esquemas Zod de entrada y salida. Los tipos se derivan con `z.infer`.
- `enums.ts`: estados y tipos como uniones de *strings* con `as const`.
- `permissions.ts`: la matriz de permisos por rol base (la fuente de verdad de `02_USER_FLOWS.md` §2).
- `errors.ts`: los códigos de error.
- Sin dependencias de Node ni del DOM: se usa en los dos lados.

## 6. Base de datos (Prisma)

- Un solo `schema.prisma`. Modelos en `PascalCase` con `@@map("snake_case")`.
- Una migración por cambio lógico, con un nombre descriptivo (`add_reschedule_levels`). Revise el SQL generado.
- Los triggers, índices parciales y `CHECK` que Prisma no expresa van en SQL manual dentro de la migración (`migration.sql`).
- Nada de `prisma db push` fuera de desarrollo local.
- *Seeds:* `seed-demo.ts`, solo para desarrollo y demostración.

## 7. Git

- Rama `main`, protegida. Ramas `feat/RF-41-action-plan`, `fix/…` o `chore/…`.
- *Commits* con **Conventional Commits**: `feat(findings): add action plan approval (RF-43)`.
- Cada PR trae:
  - la descripción, los requisitos o flujos que cubre y las capturas si toca la interfaz;
  - las pruebas;
  - los documentos actualizados.
- Revisión obligatoria de una persona. La CI debe pasar: lint, typecheck, pruebas, *build* y auditoría de dependencias.
- Versionado semántico. `CHANGELOG.md` generado desde los *commits*.

## 8. Dependencias

- Solo licencias MIT, Apache-2.0, BSD o ISC. Sin módulos nativos que deban compilarse en el servidor de la cooperativa (por ejemplo, use `@node-rs/argon2` con binarios precompilados, no `argon2` con compilación).
- Agregar una dependencia requiere una entrada en `12_DECISIONS.md` si es de *runtime* del backend.
- `npm audit --omit=dev` sin vulnerabilidades altas ni críticas para publicar.
