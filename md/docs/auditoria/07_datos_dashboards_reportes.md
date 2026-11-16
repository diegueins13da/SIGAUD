# 07 · Datos, dashboards y reportes (análisis y diseño)

Fecha de análisis: 13/11/2026. Solo lectura sobre código, base de desarrollo y API (usuarios de demostración). Las cifras «demo» salen de la cooperativa ficticia COAC Horizonte Andino y **no son conclusiones de negocio**: muestran que el cálculo es posible. Las fechas de la semilla son sintéticas (hay eventos con fecha futura y cierres sin fecha), por lo que las edades en días son ilustrativas.

## 1. Resumen ejecutivo

1. El dashboard actual (ADR-043) tiene 9 tarjetas y 6 gráficos, pero **ningún indicador trae meta, semáforo ni variación**. Responde «cuántos hay», no «¿vamos bien, mejoramos, qué atender?».
2. Tres cifras engañan: «recomendaciones en plazo» 82 % (cuenta como cumplido todo lo abierto que aún no vence; sobre lo exigible es 60 %), «cumplimiento PAAR» 42 % (compara contra el año completo en noviembre; a la fecha es 71 % con 2 trabajos atrasados) y «desviación de horas» 0 % (los excesos y ahorros se anulan; en valor absoluto es 4,0 %).
3. Hay puntos ciegos con datos ya disponibles: 6 hallazgos esperan una decisión interna (auditor, Jefatura o Gerencia) entre 115 y 261 días sin ninguna alerta; una verificación posterior vencida; acuses sin dar (7 de 10; uno con 156 días); una unidad de nivel Alto sin trabajo ni justificación tras cancelarse (U11); un hallazgo con 2 reprogramaciones (+125 días) y una tercera pendiente.
4. Se proponen **6 dashboards por rol/módulo (36 KPI)**, cada uno con pregunta, fórmula con tablas reales, meta, semáforo, comparación, gráfico y decisión. De ellos, **31 se calculan hoy**, 4 con un proxy y 1 (normativas a tiempo) necesita un dato nuevo (§5); el resto de mejoras de §5 afinan o habilitan la variación.
5. La variación frente al periodo anterior se **reconstruye** desde `eventos_hallazgo`, `hallazgos.cerrado_el`, `reprogramaciones` y fechas en los KPI de hallazgos. Para carga, colas y utilización se necesita una **foto mensual** insert-only (`instantaneas_indicador`).
6. Los 4 reportes usan un **motor de reglas deterministas** (umbrales configurables, plantillas de frase con cifra y referencia). No hay texto libre generado. Exportación: pdfmake y ExcelJS (ya aceptados en ADR-009/010, aún sin instalar), con alternativa sin dependencias (HTML imprimible + CSV con BOM, ya existente).

## 2. Evaluación del dashboard actual

| Id | Hallazgo | Evidencia | Qué hacer |
|---|---|---|---|
| DA-01 | Tarjetas sin contexto: 9 cifras sin meta, semáforo ni variación (06 §5 pide variación; ADR-043 la difirió). «Completados», «Riesgos asumidos», «Por vencer» y «Sin plan» no permiten decidir nada. | `PaginaDashboard.tsx` | Sustituir por 6 KPI con meta (E1–E6). Descartar las demás como tarjeta. |
| DA-02 | «Recomendaciones en plazo» mezcla pronóstico y resultado: cuenta como cumplidos los abiertos no vencidos (9/11 = 82 %). | `dominio/tablero.ts` l. 92-110; Q-12 | Medir solo lo **exigible**: cerrados + abiertos con fecha vencida. Demo: 3/5 = 60 % (vs fecha vigente) y 3/6 = 50 % (vs fecha original). Meta del indicador: 80 %. |
| DA-03 | Cumplimiento PAAR = ejecutados/vigentes del año (5/12 = 42 %) contra meta 90 %. En noviembre no es comparable. | `tablero.servicio.ts`, `indicadores.servicio.ts` | Cumplimiento **a la fecha**: ejecutados / programados con último mes ≤ mes actual. Demo 5/7 = 71 %; atrasados: N2 y U1. |
| DA-04 | Desviación de horas netea: `abs(Σreal − Σplan)/Σplan` = 0 % (1439 vs 1440 h) aunque cada trabajo se desvía. | `indicadores.servicio.ts` l. 85-98 | `Σ abs(real−plan)/Σ plan` = 57/1440 = 4,0 %; además la desviación por trabajo. |
| DA-05 | «Cobertura» mide solo unidades de nivel Crítico **ejecutadas** (0/2): no distingue programada de ejecutada ni mira el nivel Alto (también obligatorio, RF-24). | demo: U1/U2 en ejecución; U11 (Alto) cancelada, sin justificación | Cobertura por nivel en tres estados (programada, ejecutada, sin trabajo) y alerta de unidades obligatorias que quedan sin trabajo **después** de aprobar. |
| DA-06 | Tendencia «nuevos/cerrados» es flujo, no stock; cuenta «nuevos» por `hallazgos.creado_en` (no por emisión del informe) y deja fuera los cierres sin `cerrado_el` (demo: 3 de 7 cierres). Seis meses casi en cero. | `calcularTablero` l. 132-142 | Serie del **saldo abierto** al cierre de mes, apilada por riesgo, con alta = emisión del informe. |
| DA-07 | «Sin plan» (3) junta casos de 4 días con uno devuelto hace 267 días; no usa la regla `sin_plan_despues_de` (10 días). | `reglas_alerta`; `alertaDeHallazgo` | Contar «sin respuesta tras N días» y mostrar la edad máxima. |
| DA-08 | Ceguera a cuellos de botella internos: los estados «por aprobar/validar» no tienen alerta de plazo y el gráfico por estado los mezcla con lo que depende del área (9 barras con responsables distintos). | demo: 6 casos de 115 a 261 días | Separar «espera al área» de «espera a Auditoría/Gerencia» y medir días en el estado. |
| DA-09 | Gráfico por área ordena por vencidos pero dibuja abiertos; la dona de riesgo repite lo que dicen las tarjetas. | `PaginaDashboard.tsx` | Heatmap área × riesgo y ranking por % vencido. Descartar la dona. |
| DA-10 | Satisfacción: tarjeta vacía por diseño (1 respuesta de 3 mínimas). Lo útil hoy es la **tasa de respuesta** (1/5 = 20 %). | `tablero.servicio.ts`; Q-05 | Mostrar tasa de respuesta; promedios solo con ≥3 y nunca por informe o área. |
| DA-11 | Faltan: verificaciones vencidas, acuses pendientes, reincidencia, reprogramaciones, tiempos de ciclo, carga por auditor, riesgo residual. | §3 | Ver catálogos. |
| DA-12 | Indicadores RF-21: 3 de 6 salen «sin dato» (`informes_30_dias`, `recomendaciones_en_plazo`, `normativas_a_tiempo`) aunque hay datos para los dos primeros; el motivo `requiere_informes/hallazgos` quedó obsoleto. Hay dos fórmulas paralelas (tablero e indicadores). | `indicadores.servicio.ts` l. 100-111 | Un solo módulo puro `dominio/indicadores.ts` que usen el dashboard, el PAAR y los reportes. |
| DA-13 | Sin periodo ni fecha de corte seleccionable; solo filtro por origen. | `ConsultaTablero` | Añadir `periodo` (año, trimestre) y `origen`; el reporte usa el mismo parámetro. |
| DA-14 | Lo que sí funciona y se conserva: cada gráfico responde una pregunta, valor escrito, leyenda visible, tabla equivalente para lectores de pantalla, SVG propio y filtro por origen. | `graficos.tsx` | Mantener como estándar. |

## 3. Catálogo de KPI por dashboard

**Convenciones.** Semáforo: verde = cumple la meta; ámbar = dentro de `meta_atencion` (por defecto 10 puntos o 25 % de la meta; columna nueva configurable en `definiciones_indicador`); rojo = peor. Siempre con texto además de color. Comparación: **R** = reconstruible de eventos y fechas; **F** = requiere foto mensual (§5). Con denominador menor a 5 se muestra la fracción («1 de 1»), no el porcentaje. `emision` = `informes_auditoria.emitido_en` del informe del hallazgo; solo cuentan informes `emitido`. Todas las metas son parámetros, no constantes. «Hoy»: Sí = calculable con datos actuales; Parc = con un proxy; No = falta un dato (§5).

### 3.1 Ejecutivo (Gerencia y órgano aprobador): 6 KPI

| Id | KPI y pregunta | Fórmula | Meta / semáforo | Comp. | Gráfico y decisión | Hoy |
|---|---|---|---|---|---|---|
| E1 | **Cumplimiento del PAAR a la fecha.** ¿Vamos al ritmo del plan? | `actividades_plan` vigentes (no `cancelada`, no `no_planificada`): `estado='ejecutada'` / las de `max(meses) ≤ mes actual`. | Indicador `cumplimiento` (90 %). Rojo si real < esperado − `meta_atencion`. | F (reconstruible con P1 desde `ejecutada_en`) | Bullet con marca «esperado». Decide si se refuerza equipo o se reprograma. Demo: 5/7 = 71 %. | Sí |
| E2 | **Cumplimiento de compromisos exigibles.** ¿El área cumple lo que prometió? | Exigibles = `completado` + abiertos con `fecha_compromiso < hoy`. Cumplen: `cerrado_el ≤ fecha_compromiso`. Variante honesta con `fecha_compromiso_original`. | `recomendaciones_en_plazo` (80 %). | R por trimestre | Bullet + línea trimestral. Decide si se escala a Gerencia. Demo 60 % (50 % vs original). | Sí |
| E3 | **Vencidos de riesgo alto.** ¿Qué riesgo grave está fuera de fecha? | `hallazgos.riesgo='alto'` y `alertaDeHallazgo='vencido'`; edad = `hoy − fecha_compromiso`. | Meta 0; rojo si >0. | R | Lista corta con edad y área. Decide a quién llamar esta semana. Demo: 1 (29 días). | Sí |
| E4 | **Saldo de hallazgos abiertos.** ¿La carga de remediación crece? | Por mes: `count(alta ≤ fin de mes) − count(cierre ≤ fin de mes)`; alta = `emision`; cierre = evento `cerrado`/`descargo_aceptado`/`riesgo_aprobado`. | Tendencia no creciente; ámbar si sube 2 meses seguidos. | R | Áreas apiladas por riesgo, 12 meses. Decide si se frena la emisión o se pide recursos. Demo: 14 abiertos (6 altos). | Sí |
| E5 | **Esperando a Gerencia u órgano.** ¿Qué debo decidir yo? | Mismas colas de `GET /bandeja` del rol (acuses, riesgos asumidos, reprogramaciones 3.er nivel, informe trimestral) con días de espera. | ≤ `dias_espera` (parámetro nuevo); rojo si lo supera. | — | Tabla ordenada por espera. Decide y desbloquea. Demo: Gerencia 3, órgano 3. | Sí |
| E6 | **Eficacia de las soluciones.** ¿Lo cerrado se sostiene? | Reincidentes / verificados (`verificaciones_posteriores.resultado`); más verificaciones con `vence_el < hoy` y `resultado IS NULL`. | Reincidentes 0; vencidas 0. | R | Fracción y lista. Decide si se cambia el tipo de acción exigida. Demo: 1 de 1 reincidente; 1 verificación vencida. | Sí |

**Descartado en este dashboard:** tarjetas de «completados», «riesgos asumidos», «por vencer» y «sin plan» (sin contexto), dona de riesgo, barras por estado, satisfacción (n insuficiente; pasa a informes).

### 3.2 Jefatura de Auditoría: 7 KPI

| Id | KPI y pregunta | Fórmula | Meta / semáforo | Comp. | Gráfico y decisión | Hoy |
|---|---|---|---|---|---|---|
| J1 | **Carga por auditor.** ¿Quién está sobrecargado o ocioso? | Horas asignadas (`horas_actividad.horas` de trabajos no cancelados) / capacidad por persona (`GET /planes/:anio/capacidad`). | Banda 70-100 %; ámbar fuera de ±10 puntos; rojo >110 % o <50 %. | F | Barras con marca de capacidad. Reasigna horas. Demo: A2 95 %, AI 84 %, A1 48 %, JA 7 %. | Sí |
| J2 | **Cola de decisión interna.** ¿Dónde se atascan las aprobaciones? | Por tipo de `GET /bandeja` de Jefatura y hallazgos en estados «por aprobar/validar»: `hoy − max(eventos_hallazgo.ocurrido_en)`; solicitudes: `hoy − solicitado_en`. | Mediana ≤ `dias_decision` (parámetro, p. ej. 5); rojo si cualquier caso lo triplica. | F | Barras por tipo con edad máxima. Decide qué resolver hoy. Demo: 6 casos de 115 a 261 días. | Parc (informes: falta fecha de envío a revisión) |
| J3 | **Tiempo de ciclo de decisión.** ¿Respondemos a tiempo? | Mediana de días: `plan_enviado→plan_aprobado` (eventos), `reprogramaciones.solicitado_en→decidido_en`, `solicitudes_cambio_plan.solicitado_en→resuelto_en`. | ≤ `dias_decision`. | R | Barras por tipo + línea de meta. Decide si falta personal de revisión. Demo: plan 2 días; reprogramación 2 días. | Sí |
| J4 | **Desviación de horas.** ¿Planificamos bien? | `Σ abs(horas_reales − Σhoras_actividad) / Σ plan`, solo `ejecutada`; más desviación por trabajo. | Indicador `desviacion_horas` (≤10 %). | F | Barras divergentes por trabajo. Ajusta estimaciones. Demo 4,0 % (máx. +3,5 % en U3). | Sí |
| J5 | **Riesgo residual por unidad.** ¿Qué unidad de riesgo alto sigue sin auditarse? | `unidades_auditables` (puntaje = impacto × probabilidad, nivel por `niveles_riesgo`) × estado de su trabajo (sin trabajo, programado, ejecutado). | 100 % de unidades obligatorias programadas o justificadas (RF-25). | F | **Heatmap** de la matriz con códigos de unidad. Decide qué programar. Demo: U11 sin trabajo y sin justificar. | Sí |
| J6 | **Calidad de los planes de acción.** ¿Las áreas responden bien a la primera? | Eventos `plan_devuelto` / `plan_enviado`; plus `planes_accion.excede_plazo`. | Devueltos ≤ 20 % (parámetro). | R | Barras por área. Decide dónde capacitar. Demo: 1 de 14. | Sí |
| J7 | **Verificaciones posteriores vencidas.** ¿Qué cierre de riesgo alto falta comprobar? | `verificaciones_posteriores` con `vence_el < hoy` y `resultado IS NULL`. | 0. | R | Lista con días de atraso. Programa la visita. Demo: INF2026-2-02 (27 días). | Sí |

### 3.3 Vista del PAAR: 6 KPI

| Id | KPI y pregunta | Fórmula | Meta / semáforo | Comp. | Gráfico y decisión | Hoy |
|---|---|---|---|---|---|---|
| P1 | **Avance mensual real vs planificado.** ¿Cuándo empezó el atraso? | Planificado acumulado: trabajos con `max(meses) ≤ m`. Real acumulado: trabajos con `ejecutada_en ≤ fin de m` (hoy: fila `actividad.cerrada` de `historial_cambios_plan`). | Real ≥ planificado; ámbar si cae >`meta_atencion`. | R | **Líneas** acumuladas (real vs plan). Decide cuándo corregir. | Parc (plan sí; real solo en datos reales, la semilla no lo trae) |
| P2 | **Cobertura por nivel de riesgo.** ¿Estamos auditando lo más riesgoso? | Por nivel: unidades / con trabajo programado / con trabajo ejecutado / sin trabajo (`actividades_plan.codigo_unidad`). | Niveles obligatorios (`niveles_cobertura_obligatoria`) 100 % programados. | F | Barras apiladas al 100 % por nivel. Demo: Crítico 2/2 programadas, 0/2 ejecutadas; Alto 3/4 programadas. | Sí |
| P3 | **Trabajos atrasados.** ¿Qué debió terminar y no terminó? | Vigentes con `max(meses) < mes actual` y estado distinto de `ejecutada`, `cancelada`, `reprogramada`. | 0; ámbar 1; rojo ≥2 o riesgo Crítico. | F | Tabla por antigüedad. Reprograma o refuerza. Demo: N2, U1 (octubre). | Sí |
| P4 | **Uso de la capacidad.** ¿Hay holgura para pedidos de la dirección? | `totalAsignado / calculada.disponibles` por destino (`GET /capacidad`). | 85-100 %. | F | Barra apilada por destino contra disponibles. Demo 3310/5668 = 58 %. | Sí |
| P5 | **Cambios al plan aprobado.** ¿El plan es estable? | `solicitudes_cambio_plan` por `tipo`, `estado`; trabajos `no_planificada`; tiempo `solicitado_en→resuelto_en`. | Modificados ≤ 15 % del plan (parámetro). | R | Columnas por tipo. Decide si el plan se subestimó. Demo: 4 solicitudes (2 pendientes). | Sí |
| P6 | **Normativas entregadas a tiempo.** ¿Cumplimos al ente de control? | Normativas con entrega ≤ fecha límite / normativas vencidas. | Indicador `normativas_a_tiempo` (100 %). | R | Lista de hitos. | No (falta fecha límite y de entrega) |

### 3.4 Vista de informes: 5 KPI

| Id | KPI y pregunta | Fórmula | Meta / semáforo | Comp. | Gráfico y decisión | Hoy |
|---|---|---|---|---|---|---|
| I1 | **Cierre a emisión.** ¿Emitimos a tiempo? | `emitido_en − reuniones_cierre.realizada_el` (proxy del fin de campo); definitivo con `ejecutada_en`. % de informes ≤ 30 días. | Indicador `informes_30_dias` (90 %). | R | Puntos por informe con línea en 30. Decide si el cuello es la revisión. Demo: 5 de 5, mediana 5 días (creación a emisión: 20 días). | Parc |
| I2 | **Informes en proceso.** ¿Qué borrador se estancó? | Informes `borrador`, `en_revision`, `devuelto` con edad = `hoy − creado_en` (por etapa: ver §5). | Edad ≤ 30 días. | F | Barras por etapa con edad. Demo: INF2026-3 en revisión, 53 días. | Parc |
| I3 | **Acuses de recibo.** ¿Gerencia y órgano reciben los informes? | `distribuciones_informe.acuse_en IS NOT NULL` / total; espera = `hoy − emitido_en`. | 100 % en ≤ 10 días (parámetro). | R | Tabla por informe y destinatario. Recuerda o escala. Demo: 7 de 10; uno con 156 días. | Sí |
| I4 | **Respuesta y satisfacción del auditado.** ¿El área valora el trabajo? | Respondidas / `encuestas`; promedios 1-5 solo si el total ≥ 3 (Q-05). **Nunca por informe ni área.** | Tasa ≥ 60 %; promedio ≥ 4 (parámetros). | R | Barra de tasa y 3 barras de promedio. Demo: tasa 1/5, promedios no publicables. | Sí |
| I5 | **Concentración de hallazgos.** ¿Qué informe pesa más? | `hallazgos` por `informe_id` y `riesgo`. | Informativo. | R | Barras apiladas por riesgo. Prioriza seguimiento. | Sí |

### 3.5 Vista de hallazgos: 7 KPI

| Id | KPI y pregunta | Fórmula | Meta / semáforo | Comp. | Gráfico y decisión | Hoy |
|---|---|---|---|---|---|---|
| H1 | **Atraso del área.** ¿Cuánto y desde cuándo? | Vencidos (tramos 1-30, 31-60, 61-90, >90 días) más sin respuesta tras `sin_plan_despues_de` (10 días). | 0; rojo si hay >90 días. | R | Barras por tramo, con edad máxima. Demo: 1 vencido (29 d), 1 sin respuesta (16 d). | Sí |
| H2 | **Tiempo de respuesta.** ¿Qué áreas responden tarde? | Mediana de `min(plan_enviado, discrepancia_enviada, riesgo_propuesto) − emision`, por área. | ≤ `sin_plan_despues_de`. | R | Barras por área con línea de meta. Demo mediana 5 días (n=19). | Sí |
| H3 | **Tiempo de cierre.** ¿Cuánto tardamos en cerrar? | `cerrado_el − emision` en `completado`, por riesgo. | ≤ plazo máximo del riesgo (`plazo_dias_alto/medio/bajo`). | R | Puntos por riesgo con el plazo marcado. Demo (n=4): alto 53 d; medio 10; bajo 196. | Sí |
| H4 | **Compromisos cumplidos** (E2) por área y riesgo. | Igual a E2, desglosado. | 80 %. | R | Barras con n visible. | Sí |
| H5 | **Reprogramaciones.** ¿Quién reprograma en exceso? | Hallazgos con `cantidad_reprogramaciones ≥ 1` / emitidos; corrimiento = `fecha_compromiso − fecha_compromiso_original`. | ≤ 10 % de hallazgos; ámbar con 2, rojo con 3 o más. | R | Barras por área. Demo: INT2026-2-05, 2 aprobadas (+125 días), 3.ª en Gerencia; 4,8 %. | Sí |
| H6 | **Reincidencia** (E6). | `reincidencia_de_id IS NOT NULL` / verificados. | 0. | R | Fracción. | Sí |
| H7 | **Dónde se concentra.** ¿Qué área-riesgo prioriza el seguimiento? | Abiertos por `cargo_id` × `riesgo`. | Informativo. | R | **Heatmap** área × riesgo. Demo: Contador y Gerencia de Negocios con 4 abiertos cada una. | Sí |

**Descartado:** barras por estado de 12 categorías, dona por riesgo, «nuevos y cerrados» como línea.

### 3.6 Bandeja personal

| Id | Para quién | KPI | Fuente | Hoy |
|---|---|---|---|---|
| B1 | Auditor | Mis pendientes por tono (vencido, por vencer) y tipo | `GET /bandeja` | Sí |
| B2 | Auditor | Mis hallazgos por estado con días en el estado | `hallazgos.levantado_por`, `eventos_hallazgo` | Sí |
| B3 | Auditor | Mis horas: planificadas vs reales y trabajos del mes | `horas_actividad`, `horas_reales` | Sí |
| B4 | Área auditada | Mis compromisos con días restantes y reprogramaciones usadas (de 3) | `hallazgos` del cargo | Sí |
| B5 | Área auditada | Mi cumplimiento histórico (E2 del cargo) | `hallazgos` | Sí |

**Descartado:** cualquier comparación entre personas que no sea carga de trabajo (J1).

## 4. Reportes analíticos

**Motor de reglas (común a los 4).** Cada afirmación del resumen sale de una regla con umbral configurable, una plantilla de frase en `es.json` y la cifra con su referencia; si la regla no se dispara, no hay frase. Reglas base:

- **Desviación relevante:** real < esperado − `meta_atencion` (PAAR); |Δ| por trabajo > meta de `desviacion_horas`.
- **Tendencia:** la variación vs el periodo anterior es «mejoró» o «empeoró» si |Δ| ≥ 5 puntos (parámetro), «estable» si no; con n<5, «muestra insuficiente».
- **Concentración:** un área con ≥ 40 % de los vencidos o ≥ 30 % de los abiertos (mínimo 3 casos).
- **Alerta crítica:** cualquier vencido de riesgo alto, verificación vencida o reprogramación de 3.er nivel.
- **Recomendación:** cada regla enlaza una recomendación **fija y editable por la Jefatura** (por ejemplo, «escalar a Gerencia»). La Jefatura puede añadir un comentario manual, guardado aparte y rotulado «Comentario de la Jefatura».

**Diseño de página común.** A4 con márgenes de 20 mm (horizontal en tablas anchas). Encabezado: logo, cooperativa, título y periodo. Pie: «Documento generado por SIGAUD», fecha, usuario y «n de N» (06 §10). Fuente sans de 9-10 pt, títulos de 14-16 pt, cifras tabulares. Semáforo siempre con palabra («Cumple», «Atención», «Incumple») para impresión en blanco y negro. Los gráficos se dibujan con la misma función pura de geometría (SVG) para web y PDF.

| Reporte | Objetivo y periodo | Secciones | Formato |
|---|---|---|---|
| **R1 · Por informe (RF-81, T-605)** | Cierre y seguimiento de un informe. Corte: fecha de generación; congelado al exportar. | (1) Ficha: código, origen, actividad PAAR, reunión de cierre, emisión y días. (2) Resumen por reglas: hallazgos por riesgo, vencidos, concentración. (3) Tabla de hallazgos (riesgo, área, estado, compromiso, avance) con barras por área y estado. (4) Seguimiento: tiempos de respuesta y acuses. (5) Papeles revisados n/n; tasa de encuesta (sin promedios salvo ≥3). (6) Horas plan vs real de la actividad. (7) Conclusiones. | 3 páginas A4 vertical. Excel: hojas Resumen, Hallazgos, Eventos, Distribución. |
| **R2 · Trimestral al órgano (RF-82, F-11, T-606)** | Rendir cuentas al órgano aprobador. Trimestre cerrado (`informes_trimestrales.periodo`, char(7)). | (1) Resumen ejecutivo por reglas. (2) PAAR: cumplimiento a la fecha, avance vs plan, cobertura por nivel, horas. (3) Cambios al plan con su motivo. (4) Indicadores RF-21 con semáforo y variación. (5) Hallazgos: movimiento del trimestre (nuevos, cerrados, saldo), vencidos por área, reprogramaciones de 3.er nivel. (6) Riesgos asumidos y descargos aceptados con acta. (7) Reincidencias y verificaciones. (8) Acuses pendientes. (9) Recomendaciones. (10) Recuadro para el acta del órgano. | 6-8 páginas A4. Las cifras se **congelan** en `instantanea` al generar el borrador; el PDF enviado no cambia aunque los datos cambien. Excel con una hoja por sección. |
| **R3 · Resumen mensual del PAAR** | Seguimiento operativo de la Jefatura. Cada mes, el primer día hábil. | E1, P1-P5 y J1; trabajos de los próximos 60 días y atrasados; solicitudes pendientes; unidades obligatorias sin trabajo; resumen por reglas. | 2 páginas A4. Excel con la tabla de trabajos y horas. |
| **R4 · Vencidos y escalamiento** | Acción sobre lo atrasado. A demanda y el resumen semanal. | Resumen por reglas; tabla por área con caso, riesgo, días vencido, reprogramaciones, titular, **siguiente acción y quién la toma** según los niveles de `reglas_alerta` (`vencido` → área; `escalamiento_vencido` a 30 días → Gerencia y Jefatura; >90 días → órgano); verificaciones vencidas; casos esperando decisión interna. | A4 horizontal. Excel para trabajo. |

**Exportación.** Ya aceptados en ADR-009/010: **pdfmake** (MIT, JavaScript puro, dibuja vectores y SVG) y **ExcelJS** (MIT, JavaScript puro). Alternativas: **pdf-lib** (MIT; sin diseño de página, solo para ensamblar o sellar), `fflate` (MIT) para armar un `.xlsx` mínimo a mano (XML + zip), y SheetJS Community (Apache-2.0; la versión de npm quedó desactualizada: descartar). Verifique licencia y versión al instalar. **Sin dependencias:** vista HTML con `@page A4` y `@media print` (06 §10) y CSV con BOM y neutralización de fórmulas (`comun/csv.ts`, existente). Recomendación: entregar primero HTML imprimible + CSV, y añadir pdfmake y ExcelJS con T-413 y T-606.

## 5. Datos que habría que empezar a guardar

| Dato | Para qué | Justificación mínima |
|---|---|---|
| `instantaneas_indicador` (insert-only: `periodo`, `clave`, `alcance`, `valor`, `numerador`, `denominador`), generada por un trabajo mensual de pg-boss | Variación de J1, J2, J5, P2, P4, E1 y congelar cifras de R2/R3 | Esos KPI describen un estado, no un evento; sin foto no se puede comparar. `informes_trimestrales.instantanea` ya existe pero no se usa. |
| `actividades_plan.ejecutada_en` (date) | P1, I1, E1 | Hoy la fecha de cierre solo está en `historial_cambios_plan`, y `reabrir` complica reconstruirla. Rellenable desde el historial. |
| `informes_auditoria.enviado_revision_en` y `devuelto_en` | J2, I2 | El informe no guarda cuándo entró a cada etapa. |
| `eventos_hallazgo.datos` con `de` y `a` (estado) en cada transición, y `cerrado_el` también en `desestimado` y `riesgo_asumido` | E4, H3, J2 exactos | Hoy `datos` va casi vacío; la semilla deja 3 de 7 cierres sin fecha. |
| `actividades_plan.fecha_limite_entrega` y `entregada_en` (solo normativas) | P6 | El indicador `normativas_a_tiempo` no tiene dato. |
| Parámetros: `meta_atencion` (en `definiciones_indicador`), `dias_decision`, `dias_acuse` | Semáforos y metas | Regla 1 de AGENTS: ninguna meta en código. |

## 6. Orden de implementación

1. **Cálculo único (sin migraciones).** Módulo puro `dominio/indicadores.ts` con pruebas: corrige DA-02/03/04/05, completa `informes_30_dias` y `recomendaciones_en_plazo` (cierra Q-12), añade semáforo configurable. Dashboard ejecutivo nuevo (E1-E6) con las cifras corregidas.
2. **Hallazgos y Jefatura** (H1-H7, J2, J3, J6, J7, E4) con eventos y fechas existentes. Esta etapa recupera lo más urgente: cuellos internos y vencidos.
3. **Modelo mínimo (§5)**: migración con `ejecutada_en`, fechas de informe, `de/a` en eventos y `instantaneas_indicador` con su trabajo mensual. Habilita la variación del periodo anterior.
4. **PAAR e informes** (P1-P6, I1-I5, J1, J4, J5) y vistas personales.
5. **Motor de reglas y reportes:** R1 (T-605), R2 (T-606), R3, R4, primero HTML/CSV y luego pdfmake y ExcelJS con T-413.

Riesgos: Q-02 (otras auditorías en el trimestral) y Q-12 (fórmula de recomendaciones) deben resolverse antes de R2; las metas de §3 son propuestas y requieren confirmación de la Jefatura.
