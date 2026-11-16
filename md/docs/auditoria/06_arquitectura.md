# Auditoría 06 · Arquitectura de software

Alcance: `apps/api`, `apps/web`, `packages/shared`, esquema Prisma y migraciones. Auditoría de solo lectura. Comprobado: `tsc --noEmit` del API sin errores y `eslint apps/api/src/modulos` sin advertencias. No se ejecutaron las pruebas de integración, que necesitan base de datos.

## 1. Resumen ejecutivo

**Veredicto: mantenibilidad ALTA, escalabilidad ADECUADA para RNF-03 (10 000 hallazgos, 50 usuarios) con tres puntos de vigilancia.**

La arquitectura es coherente y respeta la mayor parte de sus propias reglas:

- `dominio/` es realmente puro. Solo importa `@sigaud/shared` y un tipo de `Actor`; tiene 15 archivos de prueba unitaria.
- Toda escritura que se revisó va en `$transaction`, con bitácora y aviso en la misma transacción.
- La concurrencia se resuelve con `updateMany … where estado = …`, más `version` donde hay edición.
- Los errores son tipados (`ErrorDeNegocio`, `ErrorDeConflicto`, etc.). No hay `any` ni `@ts-ignore`. No hay `console.log` fuera de `principal.ts`.
- Los modelos de la base tienen restricciones `CHECK` que respaldan los estados de texto.
- La prueba `alertaDeHallazgo` frente al filtro SQL garantiza que la regla de alertas sea la misma en SQL y en TypeScript.

Los problemas son de **duplicación y de límites entre módulos**, no de diseño de fondo:

- Copias de `cambiarEstado` y `evento` entre los servicios de hallazgos.
- Tres servicios de más de 700 líneas.
- Un acoplamiento circular escondido tras módulos `@Global`.
- Un trabajo nocturno de alertas con patrón N+1.
- Un artefacto de compilación versionado.
- Documentación de arquitectura (03) desactualizada respecto del código.

Nada de lo hallado exige reescribir. Todo se corrige con refactors locales, de bajo riesgo y cubiertos por las 30 pruebas de integración existentes.

### Mediciones

- **Código:** 58 680 líneas en `.ts/.tsx` versionados; 36 archivos superan 400 líneas, de los cuales 17 no son pruebas ni semillas.
- **Servicios por módulo (API):** hallazgos 9, planes 8, autenticación 6, notificaciones 6, informes 3, archivos 2, instalador 2, base-datos 2; el resto tiene 1.
- **Los 25 archivos más grandes** (líneas). Pruebas y semillas: `paar.prueba.tsx` 1840, `hallazgos.prueba.tsx` 1595, `planes.prueba-integracion.ts` 881, `semilla/hallazgos.ts` 856, `instalador.prueba-integracion.ts` 776, `informes.prueba-integracion.ts` 767, `actividades.prueba-integracion.ts` 709, `autenticacion.prueba-integracion.ts` 707, `solicitudes-cambio.prueba-integracion.ts` 684, `configuracion-auditoria.prueba-integracion.ts` 666, `informes.prueba.tsx` 589, `asistente.prueba.tsx` 563, `semilla/planes.ts` 546, `evidencias.prueba-integracion.ts` 528, `configuracion.prueba.tsx` 515. Código de producción: **`planes.servicio.ts` 778, `actividades.servicio.ts` 743, `PaginaHallazgo.tsx` 699, `PaginaInforme.tsx` 697, `configuracion-auditoria.servicio.ts` 679, `shared/esquemas/planes.ts` 592, `PestanaNormativas.tsx` 577, `informes.servicio.ts` 562, `planes.controlador.ts` 550, `solicitudes-cambio.servicio.ts` 522**.
- **Imports cruzados entre módulos** (módulo → dependencias de otros módulos, sin contar `base-datos`, `bitacora` ni `alcance`, que son transversales):
  - hallazgos → notificaciones, informes, archivos
  - informes → archivos, notificaciones
  - archivos → informes, hallazgos
  - planes → notificaciones, autenticación
  - tablero → planes
  - autenticación → trabajos, notificaciones
  - instalador → autenticación
- **Módulos `@Global`:** 7 (alcance, archivos, autenticación, base-datos, bitácora, notificaciones, trabajos).

## 2. Hallazgos

Severidades: **Alta** (corregir pronto), **Media** (planificar), **Baja** (oportunista).

### AR-01 · Código copiado entre los servicios de hallazgos (Media)

`cambiarEstado` de hallazgo está copiado casi idéntico en seis servicios; solo cambia el texto del conflicto:

- `cierre-hallazgo.servicio.ts:259`
- `evidencias.servicio.ts:353`
- `respuesta-hallazgo.servicio.ts:406`
- `riesgo-asumido.servicio.ts:156`
- `hallazgos.servicio.ts:195` y `:232`
- `reprogramacion.servicio.ts:180`

El método `evento()` (inserta en `eventos_hallazgo`) tiene 7 copias:

- `cierre-hallazgo.servicio.ts:278`
- `evidencias.servicio.ts:372`
- `hallazgos.servicio.ts:287`
- `reprogramacion.servicio.ts:284`
- `respuesta-hallazgo.servicio.ts:425`
- `riesgo-asumido.servicio.ts:175`
- `verificacion-posterior.servicio.ts:164`

`type Transaccion = Prisma.TransactionClient` está declarado 10 veces. Además, `auditar()` y `cargar*()` se repiten con variaciones menores en informes, planes y hallazgos.

**Riesgo concreto:** `eventos_hallazgo` es de solo inserción y es la trazabilidad del hallazgo. Si una copia cambia (por ejemplo, un campo nuevo en `datos`), las otras quedan inconsistentes sin que el compilador avise.

**Recomendación:**
- Crear `hallazgos/transiciones-hallazgo.ts` con `cambiarEstadoHallazgo(tx, {id, desde, hacia, actor, mensajeConflicto?})` y `registrarEventoHallazgo(tx, hallazgoId, actor, tipo, datos)`.
- Exportar `Transaccion` desde `base-datos/prisma.servicio.ts`.
- Mantener la forma `updateMany … where estado` (es correcta).
- No crear una clase base con herencia: bastan dos funciones.

### AR-02 · Servicios demasiado grandes (Media)

- **`configuracion-auditoria.servicio.ts` (679 líneas)** agrupa ocho subdominios: organización y logo (`:197-290`), equipo (`:293-370`), escala de riesgo (`:371-445`), niveles, actividades normativas (`:480-529`), indicadores (`:538-607`), aprobación (`:609`) y lectura global (`:74-195`). Su controlador tiene 232 líneas.
- **`planes.servicio.ts` (778)** mezcla creación en blanco y copia de plan (`:150-300`) con aprobación, anulación y envío (`:553-773`).
- **`actividades.servicio.ts` (743)** mezcla CRUD, modificación de plan aprobado (`:307-435`) y catálogo normativo (`:526-615`).
- **`informes.servicio.ts` (562)** tiene `emitir` (`:325-412`) con 90 líneas, la función más larga del backend.

**Recomendación:** dividir por subdominio, sin cambiar rutas ni contratos:
- Configuración: `equipo`, `metodologia`, `normativas-indicadores`.
- Planes: `planes-ciclo-vida` (aprobar, anular, enviar).
- Actividades: `actividades-catalogo`.

Cada trozo cabe en menos de 300 líneas. Las pruebas de integración existentes validan la división sin reescribirse.

### AR-03 · Límites entre módulos: dependencia circular escondida por `@Global` (Media)

- `archivos.modulo.ts:2-3,10` importa `HallazgosModulo` e `InformesModulo`.
- Esos dos módulos usan `AlmacenamientoServicio`, que **exporta `ArchivosModulo`** (`evidencias.servicio.ts:18-19`, `informes.servicio.ts:35`, `papeles-trabajo.servicio.ts:16`).
- Nest no se queja porque `ArchivosModulo` es `@Global`, pero la dependencia es bidireccional.
- `ArchivosServicio` (`archivos.servicio.ts:8-10`) alcanza dentro de `HallazgosRepositorio`, `InformesRepositorio` e `informes.presentacion` para decidir el permiso de descarga.
- `evidencias.servicio.ts:23` importa un tipo desde `informes/papeles-trabajo.servicio`.
- `hallazgos.repositorio.ts:19` importa `veLosPapeles` desde `informes.presentacion` (una regla de visibilidad guardada en un archivo de presentación de otro módulo).
- `tablero.servicio.ts:15` importa una constante de `planes.datos`.
- La regla de `07 §1` («eslint-plugin-import sin dependencias circulares») **no está implementada**: `eslint.config.mjs` no carga ese plugin.

**Recomendación:**
1. Separar en `archivos/` la infraestructura (`AlmacenamientoServicio`, nombres) del control de acceso a descargas. Esto último puede vivir en `hallazgos/` e `informes/` (cada uno expone «¿puede esta persona abrir este archivo?»), o `ArchivosServicio` puede recibir un registro de «resolutores de alcance».
2. Mover `veLosPapeles` a `comun/` o a `alcance/`, y `ArchivoSubido` a `archivos/`.
3. Imponer límites sin dependencias nuevas: `no-restricted-imports` de ESLint (ya incluido) por carpeta, o una prueba Vitest que recorra los imports y falle ante ciclos.

### AR-04 · Controlador que accede a Prisma y arma presentación (Media)

`planes.controlador.ts` (550 líneas) viola `07 §3` regla 1 (controladores delgados, sin Prisma):

- Inyecta `PrismaServicio` (`:74`, `:128`).
- Consulta `configuracionAuditoria` directamente (`:143`).
- Contiene `presentarDetalle` (`:149-172`) y llama a `presentar*` en varios puntos.

Hay 17 llamadas a `presentar*` en controladores. Es un patrón válido, pero en el resto de módulos el presentador vive en `*.presentacion.ts` (hallazgos, informes) y en `planes.datos.ts`.

**Recomendación:** mover la lectura de `fechaLimiteEnvio` a `PlanesServicio.obtenerDetalle()` y los presentadores a `planes.presentacion.ts`. El controlador queda en unas 250 líneas.

### AR-05 · Trabajo nocturno de alertas con N+1 secuencial (Media)

`alertas.servicio.ts:80-98` carga **todos** los hallazgos abiertos de informes emitidos. Después, `:125-205` recorre hallazgo por hallazgo y regla por regla, con `await avisos.avisarPorRegla` en serie. Cada llamada (`avisos.servicio.ts:63-200`) hace aproximadamente 8 consultas:

- la regla;
- los responsables del cargo (titular y suplencia);
- los roles de copia;
- el dueño;
- la organización;
- la inserción en la bandeja de salida;
- la creación de la campana.

Con 10 000 hallazgos abiertos y 2 o 3 reglas aplicables, son unas 100 000 consultas secuenciales cada día. Peor, la deduplicación (`claveDeduplicacion`) solo se descubre **al insertar**, de modo que un hallazgo ya avisado cuesta lo mismo cada día. Además, `pg-boss` reintenta el trabajo completo (`retryLimit: 2`).

**Recomendación:**
- Resolver los destinatarios **una vez por cargo y por ejecución** (Map en memoria; hay pocos cargos).
- Cargar de una vez las `claveDeduplicacion` ya existentes (`SELECT clave … WHERE clave LIKE 'alerta:%'`) y saltar lo ya avisado.
- Cargar las reglas y la organización una sola vez.
- Esperado: de decenas de miles de consultas a unos cientos.

### AR-06 · Emisión de informe: bucle de avisos dentro de la transacción (Media)

`informes.servicio.ts:379-391` llama a `avisarPorRegla` por cada área con hallazgos dentro de la transacción interactiva. Prisma aplica un tiempo máximo por defecto de 5 s, y solo `planes.servicio.ts:135` lo amplía. Con muchas áreas, la emisión puede agotar el tiempo y deshacerse.

**Recomendación:**
- Resolver los destinatarios fuera del bucle (como en AR-05).
- Fijar `{ timeout }` explícito en las transacciones largas (emitir, revertir emisión, aprobar plan).
- Medir el tiempo con 30 áreas.

### AR-07 · Bloqueo global de la bitácora serializa las escrituras (Media, vigilar)

La migración `20261110152500_restricciones_y_triggers` (`:245-258`) toma `pg_advisory_xact_lock(7270001)` en cada inserción en `bitacora`. El bloqueo dura **hasta el final de la transacción**, y la bitácora se escribe dentro de la transacción de negocio (por diseño correcto).

**Consecuencias:**
- Cualquier transacción larga que haya escrito bitácora, como emitir informe, copiar plan o enviar el plan, detiene la bitácora de todos los demás hasta confirmar.
- Existe riesgo de interbloqueo si dos flujos toman la fila de negocio y el bloqueo de bitácora en orden inverso. Hoy el orden suele ser «fila y luego bitácora», pero ninguna prueba ni convención lo impone.
- Con 50 usuarios no es un problema probable, porque las transacciones son cortas.

**Recomendación:** mantener el diseño (la cadena de hashes tiene valor de auditoría). Documentar y revisar con pruebas la convención «la bitácora se registra al final de la transacción, antes del `commit`, y nunca antes de `updateMany` de negocio». Añadir una prueba de carga corta (20 escrituras concurrentes) antes de la versión 1.0.

### AR-08 · Lecturas sin límite y cálculo en memoria (Media/Baja)

De 78 `findMany`, estos escalan con el volumen de hallazgos:

- `tablero.servicio.ts:51-61` trae todas las filas de hallazgos emitidos (6 columnas) y las agrega en memoria en cada petición, más todas las encuestas (`:72-75`). Con 10 000 hallazgos son unos 1-2 MB por petición y no hay caché. Es aceptable, pero cada recarga del dashboard por cada gerente repite el cálculo.
- `hallazgos.repositorio.ts:140-150` (`listarTodos`, exportación CSV) no pagina y usa `RELACIONES_RESUMEN` con 7 relaciones; Prisma lanza una consulta por relación con listas `IN` de miles de ids, y el CSV se arma completo en memoria (`hallazgos.controlador.ts:90-101`).
- `informes.servicio.ts:181` (`generarCodigo`) lee todos los códigos con el prefijo del año (poco volumen).
- Los `findMany` de `configuracion-auditoria.servicio.ts` y de los servicios de planes son por plan o catálogos pequeños (aceptables).

**Recomendación:**
- Caché de 30-60 s en `TableroServicio`, por origen. Es seguro: una sola instancia y datos de solo lectura.
- Exportación por lotes con `cursor` y `take: 500`, escribiendo a la respuesta por partes.
- Opcional: reemplazar la agregación por `groupBy` si el volumen real supera lo esperado.

### AR-09 · Reglas de cálculo fuera de `dominio/` y regla de alerta triplicada (Media)

- `planes/indicadores.servicio.ts:60-130` calcula `cumplimiento`, `cobertura` y `desviacion` con funciones locales (closures) dentro del servicio, sin función pura probada de forma aislada.
- Tres indicadores del catálogo devuelven un valor fijo («sin cálculo», «requiere hallazgos», «requiere informes»), aunque ya existe el módulo de hallazgos. `dominio/tablero.ts` calcula `recomendacionesEnPlazo` por su lado: **hay dos implementaciones del mismo indicador**.
- La regla de alerta existe en tres formas: `shared/alertaDeHallazgo`, `filtroDeAlerta` en SQL (`hallazgos.repositorio.ts:208-229`) y el cálculo de días en `alertas.servicio.ts`. La prueba de integración alinea las dos primeras. La tercera no tiene esa prueba.
- `07 §3` regla 2 pide funciones que devuelvan `Resultado<Transicion, Error>` con efectos; `dominio/` usa predicados `puedeX` que devuelven `{permitido, rechazo}`. Funciona, pero la documentación y el código divergen.

**Recomendación:** mover los tres indicadores a `dominio/indicadores.ts` con pruebas unitarias; que `indicadores.servicio.ts` y `tablero` usen la misma función de «recomendaciones en plazo»; que `alertas.servicio.ts` use `alertaDeHallazgo` en vez de repetir la regla.

### AR-10 · Configuración leída en cada petición, sin la caché que exige la norma (Baja)

`07 §3` regla 7 pide leer la configuración por `ConfiguracionAuditoriaServicio` con caché. No hay caché (la búsqueda de «cache» solo aparece en cabeceras HTTP). Hay 14 puntos que hacen `configuracionAuditoria.find…({id: 1})` por su cuenta (`hallazgos.repositorio.ts:92`, `tablero.servicio.ts:47`, `informes.servicio.ts:177`, `respuesta-hallazgo.servicio.ts`, `cierre-hallazgo.servicio.ts`, `planes.controlador.ts:143`, entre otros). Cuesta una consulta por clave primaria en cada petición: despreciable, pero es duplicación y vulnera la regla.

**Recomendación:** un `ParametrosAuditoriaServicio` pequeño con caché de pocos segundos que `ConfiguracionAuditoriaServicio` invalida al guardar. Seguro porque hay una sola instancia.

### AR-11 · Artefactos de compilación versionados (Media)

`apps/api/tsconfig.build.tsbuildinfo` (220 KB) y `packages/shared/tsconfig.build.tsbuildinfo` (30 KB) **están en `.gitignore` y aun así versionados** (`git ls-files` los lista; aparecen en los commits recientes `cbffea7`, `04b6b35`, `1bd6711` y como modificados ahora). Provocan diffs ruidosos y conflictos de fusión entre ramas, y pueden dejar una compilación incremental obsoleta.

También hay datos binarios en la raíz: `PAAR_2027_Horizonte_Andino.xlsx` (si es ficticio, moverlo a `e2e/fixtures/` o a una carpeta de demostración).

**Recomendación:** `git rm --cached` sobre los dos `.tsbuildinfo`; el `.gitignore` ya los cubre.

### AR-12 · Duplicación en la interfaz y tipos escritos a mano (Media)

- Hay cuatro copias del *hook* de mutación `useCambio*`, con el mismo `onSettled` (invalidar, detectar `CONFLICTO_VERSION`, aviso): `paar/api.ts:138-190`, `hallazgos/api.ts:92-150`, `informes/api.ts:53-110` y `configuracion/api.ts:18-70`. Cada una repite `interface Cambio`, `ejecutar` y `ejecutarConAviso`.
- `PaginaHallazgos` (`hallazgos/api.ts:25`), `PaginaInformes` (`informes/api.ts:19`) y `PaginaCambios` (`paar/api.ts:96`) repiten la forma que ya define `esquemaPaginado` en `shared/comunes.ts:24`.
- `ResumenPlan` (`paar/api.ts:24`) se escribe a mano aunque `shared/esquemas/planes.ts:486` define `esquemaRespuestaPlan`. Es un tipo duplicado, el único caso importante que se encontró.
- `solicitar<T>()` no valida con Zod la respuesta: los tipos se confían, no se verifican. Es aceptable para una aplicación interna con un solo servidor, pero un cambio de contrato solo se detecta por prueba.

**Recomendación:** una fábrica `crearUsoCambio({ ruta, clavesAInvalidar, mensajePorDefecto })` en `web/src/api/cambio.ts`; `Pagina<T>` derivado de `shared`; eliminar `ResumenPlan`.

### AR-13 · Componentes grandes y reglas de estado en la interfaz (Baja)

`07 §4` pide componentes de menos de unas 200 líneas; 23 `.tsx` de producción lo superan (`PaginaHallazgo.tsx` 699, `PaginaInforme.tsx` 697, `PestanaNormativas.tsx` 577, `PestanaMatriz.tsx` 509, `Ejecucion.tsx` 435). `paar/Ejecucion.tsx:59-107` y `hallazgos/PaginaHallazgo.tsx:300-468` deciden qué acción mostrar comparando estados. El backend ya aplica el patrón correcto en informes (`AccionesInforme`, calculado en el servidor desde `dominio/`).

**Recomendación:** extender «acciones permitidas calculadas en el servidor» a hallazgos y a la ejecución del plan, y dividir las páginas en tarjetas. Las reglas de `shared` (permisos, capacidad, alertas) son lógica compartida legítima, no una filtración.

### AR-14 · Esquema y consistencia de datos (Baja)

- **Estados como `String` con `CHECK` en SQL, sin enums de Prisma.** Decisión razonable, verificada por `enumeraciones.prueba-integracion.ts`, pero obliga a **55 conversiones `as Estado…`** (por ejemplo `tablero.servicio.ts:79-80`, `informes.servicio.ts:204`) y a los `throw new Error('… desconocido')` de `planes.datos.ts:58-76`.
- **Índices.** `04 §5` promete índices en todas las claves foráneas y un índice parcial de hallazgos activos. Hay 14 claves foráneas sin índice (`hallazgos.reincidencia_de_id`, `roles_usuario.rol_id`, `encuestas.cargo_id`, `evidencias.archivo_id`, `actividades_plan.solicitud_pendiente_id`, `informes_auditoria.actividad_id`, entre otras) y faltan `hallazgos.levantado_por` e `informes_auditoria.creado_por`, que usa la bandeja. Con 10 000 filas cuesta milisegundos: es incumplimiento de lo documentado más que riesgo.
- **Sin retención:** `bitacora`, `eventos_hallazgo`, `accesos_evidencia`, `mensajes_salida` y `notificaciones` crecen sin depuración. `bitacora_verificar()` recorre toda la cadena en PL/pgSQL (lineal): ejecutarla fuera de horario.
- Las 9 migraciones están ordenadas y no se halló ninguna editada tras publicarse.

**Recomendación:** guardas centrales derivadas de `shared` en lugar de los `as`, y una migración con los índices faltantes.

### AR-15 · Trabajos en segundo plano y documentación desactualizada (Baja)

- `03 §6` lista 9 trabajos; hay 4 (`correo.despachar`, `alertas.diarias`, `alertas.resumen_semanal`, limpieza de sesiones). El documento debe distinguir «hecho» de «previsto».
- `03 §5` describe eventos con `@nestjs/event-emitter`, que no existe en el proyecto; los módulos se llaman directamente. El diseño real es válido y más simple: reflejarlo en el documento y en un ADR.
- `03 §3` muestra `caracteristicas/` en la web; la estructura real es `apps/web/src/<módulo>/`.
- `notificaciones.modulo.ts:25` enlaza `TransporteNoConfigurado`: el SMTP real depende de T-306 (pendiente y registrado).

### AR-16 · Cobertura de pruebas (Baja)

- Con prueba unitaria directa: estados de hallazgo, informe, plan, actividad, ejecución, evidencia, reprogramación, riesgo asumido, verificación posterior, bandeja, tablero y propiedad (segregación).
- Sin archivo propio en `dominio/`: `bloqueo-cuenta`, `doble-factor`, `politica-contrasena` (219 líneas) y `sesion`. `ingreso.prueba.ts` cubre los tres primeros salvo `doble-factor`, que solo aparece en integración.
- `AlmacenamientoServicio` (314 líneas: rutas, SHA-256, *streaming*, `..`) solo se prueba vía integración; los cálculos de `indicadores.servicio.ts` (AR-09) no tienen prueba aislada.

## 3. Refactors que SÍ valen la pena

| # | Refactor | Justificación | Riesgo |
|---|---|---|---|
| 1 | Quitar los `.tsbuildinfo` del índice (AR-11) | Elimina ruido y conflictos en cada commit | Nulo |
| 2 | Funciones comunes `cambiarEstadoHallazgo` y `registrarEventoHallazgo`, y `Transaccion` único (AR-01) | La trazabilidad de hallazgos queda en un solo lugar | Bajo; 7 pruebas de integración de hallazgos lo cubren |
| 3 | Optimizar `alertas.servicio.ts` (destinatarios y claves en memoria) (AR-05) | Reduce el trabajo diario de decenas de miles de consultas a cientos; RNF-03 | Medio; hay pruebas de alertas y de avisos que validan los mismos resultados |
| 4 | Tiempo máximo explícito y destinatarios fuera del bucle en `emitir` (AR-06) | Evita deshacer una emisión por tiempo agotado | Bajo |
| 5 | Resolver el ciclo `archivos` ↔ `hallazgos`/`informes` y poner una regla de límites (AR-03) | Evita que los límites se degraden sin aviso | Medio; requiere tocar tres módulos |
| 6 | Dividir `configuracion-auditoria.servicio.ts`, `planes.servicio.ts` y `actividades.servicio.ts` (AR-02) | Cada archivo queda por debajo de 300 líneas | Bajo si no cambian rutas ni contratos |
| 7 | Fábrica `crearUsoCambio` y `Pagina<T>` en la web (AR-12) | Quita 4 copias y un tipo duplicado | Bajo; hay pruebas de interfaz (`*.prueba.tsx`) |
| 8 | Caché corta del tablero y exportación por lotes (AR-08) | Protege el uso con 50 usuarios y 10 000 hallazgos | Bajo |
| 9 | Mover los indicadores a `dominio/` y unificar «recomendaciones en plazo» (AR-09) | Una sola regla probada | Bajo |

## 4. Qué NO conviene cambiar

- **Monolito modular NestJS + Fastify + Prisma + PostgreSQL + pg-boss.** Adecuado para una instalación por cooperativa. No separar en microservicios ni agregar Redis, colas externas ni `@nestjs/event-emitter`.
- **Estados de texto con `CHECK` en lugar de enums de Prisma** (AR-14): cambiarlo añade fricción de migraciones sin ganancia.
- **`updateMany … where estado = …`** en vez de bloqueos pesimistas o `SERIALIZABLE`: correcto, barato y probado.
- **Bitácora con cadena de hashes en trigger** (AR-07): es la pieza de auditoría más valiosa; solo se vigila.
- **`dominio/` puro y esquemas Zod en `shared`**, y los repositorios con alcance por fila (ADR-024).
- **No añadir un repositorio genérico ni una clase base de servicio:** las dos funciones de AR-01 bastan; una jerarquía ocultaría reglas por módulo.
- **No cambiar TanStack Query, React Hook Form ni Recharts.**

## 5. Deuda técnica priorizada

1. **Ahora (horas):** AR-11 (quitar `.tsbuildinfo` del índice).
2. **Antes de producción:** AR-05 y AR-06 (alertas y emisión), prueba de carga de AR-07, índices faltantes y retención de AR-14, y actualizar el documento `03_ARQUITECTURA.md` (AR-15).
3. **Próximos hitos:** AR-01, AR-03 (con la regla de límites), AR-04, AR-09 y AR-10.
4. **Cuando se toque cada área:** AR-02 (dividir servicios grandes), AR-12 y AR-13 (interfaz), AR-08 y AR-16.

Cifras de la deuda visible: 0 `TODO` en el código de producción, 0 `any`/`@ts-ignore`, 51 `eslint-disable` puntuales con justificación (casi todos de `eslint-plugin-security`), 17 archivos de producción por encima de 400 líneas, 7 módulos `@Global`, 14 claves foráneas sin índice.
