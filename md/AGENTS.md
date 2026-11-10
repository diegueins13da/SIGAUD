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
- Más detalle en `docs/03_ARQUITECTURA.md`.

## 2. Documentos del proyecto (léalos en este orden)

Toda la documentación vive en la carpeta **`md/`** del repositorio (ADR-016). Las rutas `docs/…`, `AGENTS.md` y `CLAUDE.md` de estos documentos son relativas a esa carpeta. En la raíz solo hay un `CLAUDE.md` mínimo que importa los de `md/`.

| Archivo | Para qué |
|---|---|
| `docs/01_REQUISITOS_DEL_PRODUCTO.md` | Alcance, módulos y requisitos (RF-xx, RNF-xx) |
| `docs/02_FLUJOS_DE_USUARIO.md` | Roles, permisos y flujos (F-xx) |
| `docs/03_ARQUITECTURA.md` | Tecnologías y componentes |
| `docs/04_BASE_DE_DATOS.md` | Modelo de datos |
| `docs/05_ESPECIFICACION_API.md` | API REST |
| `docs/06_GUIA_DE_INTERFAZ.md` | Diseño visual y componentes |
| `docs/07_ESTANDARES_DE_CODIGO.md` | Convenciones de código |
| `docs/08_SEGURIDAD.md` | Seguridad |
| `docs/09_ESTRATEGIA_DE_PRUEBAS.md` | Pruebas y criterios de aceptación |
| `docs/10_DESPLIEGUE.md` | Instalación, ambientes y respaldos |
| `docs/11_TAREAS.md` | Backlog y estado |
| `docs/12_DECISIONES.md` | Decisiones técnicas (ADR) |
| `docs/13_VOCABULARIO.md` | Reglas de nombres y vocabulario del código (en español) |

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
2. **Trazabilidad total.** Todo cambio de estado, aprobación, rechazo, edición o eliminación genera un registro en la bitácora (`bitacora`). Si aplica, también en el historial propio de la entidad (`historial_cambios_plan`, `eventos_hallazgo`). Estos registros **solo se insertan**: no se editan ni se borran (ver `08_SEGURIDAD.md` §7).
3. **Segregación de funciones.** Nadie aprueba su propio trabajo. Las reglas están en `docs/02_FLUJOS_DE_USUARIO.md` §3 y se validan en el backend (guards y políticas de dominio), nunca solo en la interfaz.
4. **El plan aprobado no se modifica directamente.** Tras la aprobación del PAAR, toda actividad nueva o cambio entra como **solicitud pendiente** y la aprueba la Jefatura de Auditoría Interna (flujo F-03).
5. **Borrado lógico.** Las entidades de negocio usan `eliminado_en` y su eliminación se registra con el motivo. Las evidencias aprobadas no se eliminan: se versionan.
6. **Todo en español** (ADR-020): la interfaz (Ecuador, trato de "usted") y también el código: variables, funciones, clases, archivos, tablas, columnas, rutas y campos de la API, valores de enums, permisos y códigos de error, además de los comentarios y los mensajes internos. Identificadores sin tildes ni ñ. Solo se conservan en inglés los nombres que imponen el lenguaje, el framework o las dependencias. Reglas y vocabulario completo en `docs/13_VOCABULARIO.md`.
7. **Datos de prueba ficticios.** Los datos de demostración usan la cooperativa ficticia "COAC Horizonte Andino Ltda." y personas inventadas. Nunca use datos reales.
8. **Instalación simple.** No agregue dependencias que exijan Docker, Redis, colas externas u otros servicios en el servidor de la cooperativa. Todo debe correr con el servicio SIGAUD y la base de datos.
9. **Tipos compartidos.** Los esquemas de validación (Zod) y los tipos de la API viven en `packages/shared` y los usan tanto el backend como la interfaz. No duplique tipos.
10. **TypeScript estricto.** `strict: true`, sin `any` implícito ni `@ts-ignore` sin justificación escrita.

## 4. Cómo trabajar

- Haga cambios pequeños y verificables. Una tarea de `docs/11_TAREAS.md` equivale a una rama y a un *pull request*.
- Antes de terminar una tarea, ejecute las pruebas y el formato (§6) y actualice:
  - el estado de la tarea en `docs/11_TAREAS.md`;
  - `docs/12_DECISIONES.md`, si tomó una decisión técnica nueva;
  - `04_BASE_DE_DATOS.md` o `05_ESPECIFICACION_API.md`, en el mismo cambio, si modificó el modelo o la API.
- No modifique una migración que ya se publicó en una versión; cree una nueva (`npm run bd:migrar:desarrollo -- --name <nombre>`).
- Si un requisito es ambiguo, anótelo como pregunta en la tarea en lugar de inventar la regla de negocio.

## 5. Glosario (español → nombre en el código)

Todo se nombra en español. La tabla completa de entidades (clase de Prisma y tabla), roles, valores de enums, permisos y códigos de error está en [`docs/13_VOCABULARIO.md`](docs/13_VOCABULARIO.md). Algunos ejemplos:

| Término de negocio | Clase / tabla |
|---|---|
| Cooperativa (datos de la instalación) | `Organizacion` / `organizacion` |
| PAAR (Plan Anual de Auditoría basado en Riesgos) | `PlanAuditoria` / `planes_auditoria` |
| Actividad o trabajo del PAAR | `ActividadPlan` / `actividades_plan` |
| Informe de auditoría | `InformeAuditoria` / `informes_auditoria` |
| Hallazgo | `Hallazgo` / `hallazgos` |
| Plan de acción (respuesta de la administración) | `PlanAccion` / `planes_accion` |
| Riesgo asumido | `RiesgoAsumido` / `riesgos_asumidos` |
| Cargo (área responsable) | `Cargo` / `cargos` |
| Bitácora | `Bitacora` / `bitacora` |
| Ente de control (SEPS u otro) | parámetro `organizacion.sigla_ente_control` y `nombre_ente_control` |
| Órgano aprobador (Consejo de Vigilancia u otro) | parámetro `configuracion_auditoria.organo_aprobador` |

## 6. Comandos

```bash
npm ci                         # dependencias de todo el monorepo (npm workspaces)
npm run bd:desarrollo:iniciar # PostgreSQL de desarrollo propio (puerto 5433)
npm run bd:migrar:desarrollo   # aplica migraciones en la base local
npm run bd:sembrar:demo        # carga la cooperativa ficticia de demostración (pendiente, T-103b)
npm run dev                    # API (http://localhost:3000) + interfaz (http://localhost:5173)
npm run test                   # pruebas unitarias e integración (Vitest)
npm run e2e                    # pruebas de punta a punta (Playwright)
npm run lint && npm run typecheck
npm run release -- --version x.y.z   # instalador de Windows y paquete de Linux
```
