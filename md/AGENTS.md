# AGENTS.md — Instrucciones para agentes de IA

Este archivo es la referencia común para cualquier agente de IA (Claude Code, Codex, Copilot, Cursor u otros) que trabaje en este repositorio. `CLAUDE.md` agrega indicaciones específicas para Claude Code.

## 1. Qué es el proyecto

**SIGAUD — Sistema de Seguimiento de Auditoría** para cooperativas de ahorro y crédito.

Reemplaza la matriz de seguimiento en Excel por una aplicación web que cubre:

- el **Plan Anual de Auditoría basado en Riesgos (PAAR)**: matriz de riesgos, actividades, cronograma, recursos e indicadores;
- los **informes de auditoría** y sus **papeles de trabajo**;
- el **seguimiento de hallazgos**: plan de acción, evidencias, reprogramaciones, cierre y verificación posterior;
- las **notificaciones por correo** a responsables, Gerencia y Consejo de Vigilancia;
- los **dashboards gerenciales** y los reportes para el Consejo;
- la **configuración** completa de cada cooperativa.

Es un producto **para cualquier cooperativa**:

- Cada cooperativa lo instala en sus propios servidores: una instalación por cooperativa, sin multi-inquilino.
- Se instala con un instalador de Windows o un paquete de Linux. El paquete trae Node.js incluido y deja el sistema corriendo como servicio.
- La primera vez, un asistente web al estilo de GLPI configura la base de datos y el administrador.
- No se usa Docker.

**Tecnologías:** todo en **TypeScript**.

- Backend: Node.js 22 LTS + NestJS + Prisma.
- Interfaz: React 19 + Vite.
- Base de datos: PostgreSQL 15+.
- Más detalle en `docs/03_ARCHITECTURE.md`.

## 2. Documentos del proyecto (léalos en este orden)

Toda la documentación vive en la carpeta **`md/`** del repositorio (ADR-016). Las rutas `docs/…`, `AGENTS.md` y `CLAUDE.md` de estos documentos son relativas a esa carpeta. En la raíz solo hay un `CLAUDE.md` mínimo que importa los de `md/`.

| Archivo | Para qué |
|---|---|
| `docs/01_PRODUCT_REQUIREMENTS.md` | Alcance, módulos y requisitos (RF-xx, RNF-xx) |
| `docs/02_USER_FLOWS.md` | Roles, permisos y flujos (F-xx) |
| `docs/03_ARCHITECTURE.md` | Tecnologías y componentes |
| `docs/04_DATABASE.md` | Modelo de datos |
| `docs/05_API_SPECIFICATION.md` | API REST |
| `docs/06_UI_UX_GUIDELINES.md` | Diseño visual y componentes |
| `docs/07_CODING_STANDARDS.md` | Convenciones de código |
| `docs/08_SECURITY.md` | Seguridad |
| `docs/09_TESTING_STRATEGY.md` | Pruebas y criterios de aceptación |
| `docs/10_DEPLOYMENT.md` | Instalación, ambientes y respaldos |
| `docs/11_TASKS.md` | Backlog y estado |
| `docs/12_DECISIONS.md` | Decisiones técnicas (ADR) |

Antes de implementar una funcionalidad, lea **01, 02 y 04** como mínimo.

## 3. Reglas que no se negocian

1. **Nada de datos de una cooperativa en el código.** Son **parámetros**, guardados en las tablas de configuración, y nunca constantes:
   - nombre, segmento y ente de control de la cooperativa;
   - equipo de auditoría;
   - escala de riesgo, niveles y colores;
   - actividades normativas e indicadores;
   - plazos y fechas límite;
   - nombres de los roles y órgano aprobador;
   - formatos de código de informes.

   Si encuentra un valor fijo de este tipo, conviértalo en parámetro.
2. **Trazabilidad total.** Todo cambio de estado, aprobación, rechazo, edición o eliminación genera un registro en la bitácora (`audit_logs`). Si aplica, también en el historial propio de la entidad (`plan_changes`, `finding_events`). Estos registros **solo se insertan**: no se editan ni se borran (ver `08_SECURITY.md` §7).
3. **Segregación de funciones.** Nadie aprueba su propio trabajo. Las reglas están en `docs/02_USER_FLOWS.md` §3 y se validan en el backend (guards y políticas de dominio), nunca solo en la interfaz.
4. **El plan aprobado no se modifica directamente.** Tras la aprobación del PAAR, toda actividad nueva o cambio entra como **solicitud pendiente** y la aprueba la Jefatura de Auditoría Interna (flujo F-03).
5. **Borrado lógico.** Las entidades de negocio usan `deleted_at` y su eliminación se registra con el motivo. Las evidencias aprobadas no se eliminan: se versionan.
6. **Interfaz en español** (Ecuador, trato de "usted"); **código, base de datos y API en inglés**. Ver glosario §5.
7. **Datos de prueba ficticios.** Los datos de demostración usan la cooperativa ficticia "COAC Horizonte Andino Ltda." y personas inventadas. Nunca use datos reales.
8. **Instalación simple.** No agregue dependencias que exijan Docker, Redis, colas externas u otros servicios en el servidor de la cooperativa. Todo debe correr con el servicio SIGAUD y la base de datos.
9. **Tipos compartidos.** Los esquemas de validación (Zod) y los tipos de la API viven en `packages/shared` y los usan tanto el backend como la interfaz. No duplique tipos.
10. **TypeScript estricto.** `strict: true`, sin `any` implícito ni `@ts-ignore` sin justificación escrita.

## 4. Cómo trabajar

- Haga cambios pequeños y verificables. Una tarea de `docs/11_TASKS.md` equivale a una rama y a un *pull request*.
- Antes de terminar una tarea, ejecute las pruebas y el formato (§6) y actualice:
  - el estado de la tarea en `docs/11_TASKS.md`;
  - `docs/12_DECISIONS.md`, si tomó una decisión técnica nueva;
  - `04_DATABASE.md` o `05_API_SPECIFICATION.md`, en el mismo cambio, si modificó el modelo o la API.
- No modifique una migración que ya se publicó en una versión; cree una nueva (`npm run db:migrate:dev -- --name <nombre>`).
- Si un requisito es ambiguo, anótelo como pregunta en la tarea en lugar de inventar la regla de negocio.

## 5. Glosario (español → nombre en el código)

| Término de negocio | Clase / tabla |
|---|---|
| Cooperativa (datos de la instalación) | `Organization` / `organization` |
| PAAR (Plan Anual de Auditoría basado en Riesgos) | `AuditPlan` / `audit_plans` |
| Unidad auditable | `PlanUnit` / `plan_units` |
| Actividad o trabajo del PAAR | `PlanActivity` / `plan_activities` |
| Solicitud de cambio al PAAR | `PlanChangeRequest` / `plan_change_requests` |
| Historial de cambios del PAAR | `PlanChange` / `plan_changes` |
| Informe de auditoría | `AuditReport` / `audit_reports` |
| Papel de trabajo | `Workpaper` / `workpapers` |
| Hallazgo | `Finding` / `findings` |
| Entregable esperado | `Deliverable` / `finding_deliverables` |
| Evidencia | `Evidence` / `evidences` |
| Plan de acción (respuesta de la administración) | `ActionPlan` / `action_plans` |
| Riesgo asumido | `RiskAcceptance` / `risk_acceptances` |
| Reprogramación | `Reschedule` / `reschedules` |
| Verificación posterior | `FollowUpCheck` / `follow_up_checks` |
| Cargo (área responsable) | `Position` / `positions` |
| Titular / suplente | `PositionHolder` / `position_holders`, `substitutions` |
| Equipo de auditoría | `AuditTeamMember` / `audit_team_members` |
| Bitácora | `AuditLog` / `audit_logs` |
| Ente de control (SEPS u otro) | parámetro `organization.regulator_*` |
| Órgano aprobador (Consejo de Vigilancia u otro) | parámetro `approval_settings.approval_body` |

## 6. Comandos

```bash
npm ci                         # dependencias de todo el monorepo (npm workspaces)
npm run db:migrate:dev         # aplica migraciones en la base local
npm run db:seed:demo           # carga la cooperativa ficticia de demostración
npm run dev                    # API (http://localhost:3000) + interfaz (http://localhost:5173)
npm run test                   # pruebas unitarias e integración (Vitest)
npm run e2e                    # pruebas de punta a punta (Playwright)
npm run lint && npm run typecheck
npm run release -- --version x.y.z   # instalador de Windows y paquete de Linux
```
