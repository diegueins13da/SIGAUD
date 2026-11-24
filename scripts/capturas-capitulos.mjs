// Los pasos que llevan a cada pantalla del manual. Cada capítulo recibe el contexto de `capturar-manual.mjs`.
// Los usuarios son los de la demostración: admin, pvega (Jefatura), amolina y rparedes (Auditores), crios (Área
// auditada), gerencia, consejo (órgano aprobador); la contraseña de todos es `demo`.

export const capitulos = {
  '01': {
    titulo: 'Introducción, ingreso y pantalla general',
    async ejecutar({ pagina, url, entrar, captura }) {
      await captura('ingreso', async () => {
        await pagina.limpiarSesion();
        await pagina.ir(url('/ingreso'));
        await pagina.esperarTexto('Ingreso a SIGAUD');
      });
      await captura('ingreso-error', async () => {
        await pagina.escribir('Usuario', 'amolina');
        await pagina.escribir('Contraseña', 'una-clave-equivocada');
        await pagina.pulsar('Ingresar', { exacto: true });
        await pagina.esperarTexto('no son correctos');
      });
      await captura('olvido-contrasena', async () => {
        await pagina.ir(url('/olvido-contrasena'));
        await pagina.esperarTexto('Recuperar la contraseña');
      });
      await entrar('amolina');
      await captura('pantalla-general', async () => {
        await pagina.ir(url('/dashboard'));
        await pagina.esperarTexto('Dashboard');
        await pagina.pausa(1800);
      });
      await captura('campana', async () => {
        await pagina.pulsar('Notificaciones');
        await pagina.esperarTexto('Marcar todas como leídas');
      });
      await captura('menu-plegado', async () => {
        await pagina.tecla('Escape');
        await pagina.pulsar('Plegar el menú');
        await pagina.pausa(500);
      });
      await captura('pagina-inexistente', async () => {
        await pagina.ir(url('/una-pantalla-que-no-existe'));
        await pagina.esperarTexto('No encontramos esa página');
      });
      await captura('sin-acceso', async () => {
        await entrar('crios');
        await pagina.ir(url('/paar'));
        await pagina.esperarTexto('No tiene acceso');
      });
    },
  },

  '02': {
    titulo: 'Pendientes, Mi panel y Dashboard',
    async ejecutar({ pagina, url, entrar, captura }) {
      await entrar('pvega');
      await captura('pendientes-de-accion', async () => {
        await pagina.ir(url('/paar'));
        await pagina.esperarTexto('Pendientes de su acción');
        await pagina.pausa(800);
      });
      await captura('pendiente-solicitud-cambio', async () => {
        await pagina.ir(url('/paar'));
        await pagina.esperarTexto('Pendientes de su acción');
        await pagina.pulsar('Revisar N4');
        await pagina.pausa(1500);
      });
      await pagina.tecla('Escape');
      await entrar('crios');
      await captura('mi-panel', async () => {
        await pagina.ir(url('/mi-panel'));
        await pagina.esperarTexto('Próximos vencimientos');
        await pagina.pausa(1800);
      });
      await captura('mi-panel-detalle', async () => {
        await pagina.mostrar('Abiertos por riesgo');
      });
      await entrar('gerencia');
      await captura('dashboard', async () => {
        await pagina.ir(url('/dashboard'));
        await pagina.esperarTexto('Estado general');
        await pagina.pausa(2200);
      });
      await captura('dashboard-requiere-accion', async () => {
        await pagina.mostrar('Requiere acción hoy');
      });
      await captura('dashboard-cartera', async () => {
        await pagina.desplazarArriba();
        await pagina.pulsar('Cartera', { exacto: true });
        await pagina.pausa(1200);
      });
      await captura('dashboard-plan', async () => {
        await pagina.pulsar('Plan y cobertura', { exacto: true });
        await pagina.pausa(1200);
      });
      await captura('dashboard-detalle', async () => {
        await pagina.pulsar('Más detalle', { exacto: true });
        await pagina.pausa(1800);
      });
    },
  },

  '03': {
    titulo: 'El PAAR',
    async ejecutar({ pagina, url, entrar, captura }) {
      const cerrarVentana = () => pagina.tecla('Escape');
      const pestana = (nombre) => pagina.pulsar(nombre, { exacto: true });
      await entrar('pvega');
      // Para mostrar la edición de un borrador se crea el plan 2028 copiando el 2027; se elimina al final.
      await pagina.ir(url('/paar/2028'));
      await pagina.pausa(3500);
      if ((await pagina.evaluar("document.body.innerText.includes('Eliminar plan')")) === true) {
        await pagina.pulsar('Eliminar plan', { exacto: true });
        await pagina.esperarTexto('Se eliminará el borrador');
        await pagina.pulsar('Eliminar plan', {
          exacto: true,
          dentroDe: '[role=alertdialog], [role=dialog], dialog',
        });
        await pagina.pausa(1500);
      }
      await captura('lista-de-planes', async () => {
        await pagina.ir(url('/paar'));
        await pagina.esperarTexto('Planes anuales');
        await pagina.esperarTexto('Enviado al ente de control');
        await pagina.pausa(800);
      });
      await captura('nuevo-plan', async () => {
        await pagina.pulsar('Nuevo plan', { exacto: true });
        await pagina.esperarTexto('Cómo empezar');
        await pagina.escribir('Cómo empezar', 'copia');
        await pagina.escribir('Año del plan', '2028');
        await pagina.pausa(500);
      });
      await pagina.pulsar('Crear plan', { exacto: true });
      await pagina.esperarTexto('PAAR 2028');
      await captura('plan-resumen', async () => {
        await pagina.ir(url('/paar/2028'));
        await pagina.esperarTexto('Contexto de la cooperativa');
        await pagina.pausa(900);
      });
      await captura('plan-resumen-contexto', async () => {
        await pagina.mostrar('Contexto de la cooperativa');
      });
      await captura('matriz-de-riesgos', async () => {
        await pagina.desplazarArriba();
        await pestana('Matriz de riesgos');
        await pagina.esperarTexto('Agregar unidad');
        await pagina.pausa(900);
      });
      await captura('matriz-mapa-calor', async () => {
        await pagina.mostrar('Mapa de calor');
      });
      await captura('matriz-prioridad', async () => {
        await pagina.mostrar('Prioridad por riesgo');
      });
      await captura('matriz-agregar-unidad', async () => {
        await pagina.desplazarArriba();
        await pagina.pulsar('Agregar unidad');
        await pagina.esperarTexto('Nueva unidad auditable');
      });
      await cerrarVentana();
      await captura('recursos', async () => {
        await pagina.desplazarArriba();
        await pestana('Recursos');
        await pagina.esperarTexto('Supuestos de capacidad');
        await pagina.pausa(900);
      });
      await captura('recursos-uso-carga', async () => {
        await pagina.mostrar('Uso de las horas');
      });
      await captura('cronograma', async () => {
        await pagina.desplazarArriba();
        await pestana('Cronograma');
        await pagina.esperarTexto('Cronograma del año');
        await pagina.pausa(900);
      });
      await captura('actividades', async () => {
        await pestana('Actividades');
        await pagina.esperarTexto('Actividades del plan');
        await pagina.pausa(900);
      });
      await captura('actividad-nueva', async () => {
        await pagina.pulsar('Agregar actividad', { exacto: true });
        await pagina.esperarTexto('Nueva actividad');
      });
      await cerrarVentana();
      await captura('actividad-catalogo', async () => {
        await pagina.pulsar('Agregar desde el catálogo normativo');
        await pagina.esperarTexto('Catálogo de actividades normativas');
      });
      await cerrarVentana();
      await captura('actividad-importar', async () => {
        await pagina.pulsar('Importar desde Excel o CSV');
        await pagina.esperarTexto('Excel');
      });
      await cerrarVentana();
      await captura('indicadores', async () => {
        await pestana('Indicadores');
        await pagina.esperarTexto('Indicadores del plan');
        await pagina.pausa(900);
      });
      await captura('aprobar-plan', async () => {
        await pagina.desplazarArriba();
        await pagina.pulsar('Aprobar plan anual');
        await pagina.esperarTexto('Número de acta del órgano aprobador');
      });
      await cerrarVentana();
      await captura('eliminar-plan', async () => {
        await pagina.pulsar('Eliminar plan', { exacto: true });
        await pagina.esperarTexto('Se eliminará el borrador');
      });
      await cerrarVentana();
      // Plan ya aprobado y enviado: solicitudes de cambio, historial y ejecución.
      await captura('plan-enviado', async () => {
        await pagina.ir(url('/paar/2026'));
        await pagina.esperarTexto('Enviado al ente de control');
        await pagina.pausa(900);
      });
      await captura('cambios-historial', async () => {
        await pestana('Cambios');
        await pagina.esperarTexto('Historial de cambios');
        await pagina.pausa(900);
      });
      // El plan 2027 está aprobado: ahí se inician trabajos y se piden cambios.
      await pagina.ir(url('/paar/2027'));
      await pagina.esperarTexto('Aprobado');
      await captura('actividades-ejecucion', async () => {
        await pagina.desplazarArriba();
        await pestana('Actividades');
        await pagina.esperarTexto('Actividades del plan');
        await pagina.pausa(900);
      });
      await captura('iniciar-trabajo', async () => {
        await pagina.pulsar('Iniciar');
        await pagina.esperarTexto('Declaración de independencia');
      });
      await cerrarVentana();
      // Limpieza: se elimina el borrador 2028 creado para las capturas.
      await entrar('pvega');
      await pagina.ir(url('/paar/2028'));
      await pagina.esperarTexto('PAAR 2028');
      await pagina.pulsar('Eliminar plan', { exacto: true });
      await pagina.esperarTexto('Se eliminará el borrador');
      await pagina.pulsar('Eliminar plan', {
        exacto: true,
        dentroDe: '[role=alertdialog], [role=dialog], dialog',
      });
      await pagina.pausa(1500);
      await entrar('amolina');
      await captura('solicitar-cambio', async () => {
        await pagina.ir(url('/paar/2027'));
        await pagina.esperarTexto('Aprobado');
        await pestana('Actividades');
        await pagina.pulsar('Solicitar nueva actividad');
        await pagina.esperarTexto('Motivo del cambio');
      });
      await cerrarVentana();
      await captura('solicitar-cambio-actividad', async () => {
        await pagina.pulsar('Solicitar cambio en');
        await pagina.esperarTexto('Motivo del cambio');
      });
    },
  },

  '04': {
    titulo: 'Informes de auditoría',
    async ejecutar({ pagina, url, entrar, captura }) {
      const cerrarVentana = () => pagina.tecla('Escape');
      const ASUNTO = 'Ejemplo del manual: auditoría de captaciones';
      const abrirInforme = async (estado) => {
        await pagina.ir(url('/informes'));
        await pagina.esperarTexto('Informes de auditoría');
        await pagina.esperarTexto(estado);
        await pagina.pulsarEnFila(estado, 'Abrir');
        await pagina.esperarTexto('Datos del informe');
        await pagina.pausa(1200);
      };
      // Limpieza previa: si una corrida anterior dejó el informe de ejemplo, se elimina.
      await entrar('amolina');
      await pagina.ir(url('/informes'));
      await pagina.esperarTexto('Informes de auditoría');
      await pagina.pausa(1800);
      if (
        (await pagina.evaluar(`document.body.innerText.includes(${JSON.stringify(ASUNTO)})`)) ===
        true
      ) {
        await pagina.pulsarEnFila(ASUNTO, 'Abrir');
        await pagina.esperarTexto('Datos del informe');
        await pagina.pulsar('Eliminar borrador');
        await pagina.esperarTexto('El informe y sus hallazgos dejan de verse');
        await pagina.escribir('Motivo', 'Ejemplo del manual');
        await pagina.pulsar('Eliminar', {
          exacto: true,
          dentroDe: '[role=alertdialog], [role=dialog], dialog',
        });
        await pagina.pausa(1500);
      }
      await captura('lista', async () => {
        await pagina.ir(url('/informes'));
        await pagina.esperarTexto('Informes de auditoría');
        await pagina.esperarTexto('Emitido');
        await pagina.pausa(900);
      });
      await captura('nuevo-informe', async () => {
        await pagina.pulsar('Nuevo informe', { exacto: true });
        await pagina.esperarTexto('Código (opcional)');
        await pagina.escribir('Asunto', ASUNTO);
      });
      await pagina.pulsar('Registrar informe');
      await pagina.esperarTexto('Datos del informe');
      await pagina.pausa(1500);
      await captura('detalle-borrador', async () => {
        await pagina.pausa(300);
      });
      await captura('detalle-papeles', async () => {
        await pagina.mostrar('Papeles de trabajo');
      });
      await captura('agregar-enlace', async () => {
        await pagina.pulsar('Agregar enlace');
        await pagina.esperarTexto('Dirección del enlace');
      });
      await cerrarVentana();
      await captura('reunion-cierre', async () => {
        await pagina.pulsar('Registrar reunión');
        await pagina.esperarTexto('Número de acta');
      });
      await cerrarVentana();
      await captura('hallazgo-nuevo', async () => {
        await pagina.desplazarArriba();
        await pagina.pulsar('Agregar hallazgo');
        await pagina.esperarTexto('Condición (qué se encontró)');
      });
      await cerrarVentana();
      await captura('editar-informe', async () => {
        await pagina.desplazarArriba();
        await pagina.pulsar('Editar', { exacto: true });
        await pagina.esperarTexto('Guardar cambios');
      });
      await cerrarVentana();
      await captura('enviar-revision', async () => {
        await pagina.pulsar('Enviar a revisión', { exacto: true });
        await pagina.esperarTexto('revisará los papeles de trabajo');
      });
      await cerrarVentana();
      await captura('eliminar-borrador', async () => {
        await pagina.pulsar('Eliminar borrador');
        await pagina.esperarTexto('El informe y sus hallazgos dejan de verse');
      });
      // Se elimina el informe de ejemplo para no dejar datos de prueba.
      await pagina.escribir('Motivo', 'Ejemplo del manual');
      await pagina.pulsar('Eliminar', {
        exacto: true,
        dentroDe: '[role=alertdialog], [role=dialog], dialog',
      });
      await pagina.pausa(1500);
      await captura('detalle-devuelto', async () => {
        await abrirInforme('Devuelto');
      });
      await entrar('pvega');
      await captura('detalle-en-revision', async () => {
        await abrirInforme('En revisión');
      });
      await captura('devolver-informe', async () => {
        await pagina.pulsar('Devolver', { exacto: true });
        await pagina.esperarTexto('Indique qué debe corregir');
      });
      await cerrarVentana();
      await captura('detalle-emitido', async () => {
        await abrirInforme('Emitido');
      });
      await captura('distribucion-encuesta', async () => {
        await pagina.mostrar('Distribución');
      });
    },
  },

  '05': {
    titulo: 'Hallazgos y plan de acción',
    async ejecutar({ pagina, url, entrar, captura }) {
      const cerrarVentana = () => pagina.tecla('Escape');
      /** Abre un hallazgo desde la lista de su rol y entra a su pantalla completa. */
      const abrirHallazgo = async (codigo, lista = '/hallazgos') => {
        await pagina.ir(url(lista));
        await pagina.esperarTexto(codigo);
        await pagina.pulsarEnFila(codigo, 'Ver detalle');
        await pagina.esperarTexto('Datos del hallazgo');
        await pagina.pulsar('Abrir en pantalla completa');
        await pagina.esperarTexto('Datos del hallazgo');
        await pagina.pausa(1200);
      };
      const dialogo = async (boton, texto) => {
        await pagina.pulsar(boton);
        await pagina.esperarTexto(texto);
      };

      // ── El área auditada ──
      await entrar('fyanez');
      await captura('lista-del-area', async () => {
        await pagina.ir(url('/mis-hallazgos'));
        await pagina.esperarTexto('Mis compromisos');
        await pagina.esperarTexto('INT2026-1-05-R');
        await pagina.pausa(900);
      });
      await captura('panel-lateral', async () => {
        await pagina.pulsarEnFila('INT2026-1-05-R', 'Ver detalle');
        await pagina.esperarTexto('Datos del hallazgo');
        await pagina.pausa(900);
      });
      await captura('detalle-sin-plan', async () => {
        await pagina.pulsar('Abrir en pantalla completa');
        await pagina.esperarTexto('Datos del hallazgo');
        await pagina.pausa(1200);
      });
      await captura('responder', async () => {
        await dialogo('Responder al hallazgo', 'Elija cómo responde el área');
      });
      await captura('responder-acepta', async () => {
        await pagina.escribir('¿Cómo responde el área?', 'acepta');
        await pagina.pausa(600);
      });
      await captura('responder-discrepa', async () => {
        await pagina.escribir('¿Cómo responde el área?', 'discrepa');
        await pagina.pausa(600);
      });
      await captura('responder-asume-riesgo', async () => {
        await pagina.escribir('¿Cómo responde el área?', 'asume_riesgo');
        await pagina.pausa(600);
      });
      await cerrarVentana();
      await entrar('enavarrete');
      await captura('detalle-en-curso', async () => {
        await abrirHallazgo('INT2026-2-04', '/mis-hallazgos');
      });
      await captura('avance-evidencias', async () => {
        await pagina.mostrar('Avance y evidencias');
      });
      await captura('evidencia-enlace', async () => {
        await pagina.pulsar('Agregar enlace');
        await pagina.esperarTexto('Nombre de la evidencia');
      });
      await cerrarVentana();
      await captura('evidencias-por-validar', async () => {
        await abrirHallazgo('INT2026-2-03', '/mis-hallazgos');
        await pagina.mostrar('Avance y evidencias');
      });
      await entrar('fyanez');
      await captura('reprogramacion-solicitar', async () => {
        await abrirHallazgo('INT2026-1-01', '/mis-hallazgos');
        await pagina.mostrar('Reprogramaciones');
        await dialogo('Solicitar reprogramación', 'Fecha compromiso nueva');
      });
      await cerrarVentana();
      await entrar('crios');
      await captura('plan-por-aprobar-area', async () => {
        await abrirHallazgo('INF2026-2-03', '/mis-hallazgos');
      });
      await captura('historial-hallazgo', async () => {
        await pagina.mostrar('Historial del hallazgo');
      });

      // ── El auditor dueño ──
      await entrar('amolina');
      await captura('lista-auditor', async () => {
        await pagina.ir(url('/hallazgos'));
        await pagina.esperarTexto('Exportar a Excel');
        await pagina.pausa(1500);
      });
      await captura('lista-filtros', async () => {
        await pagina.mostrar('Tipo de auditoría');
      });
      await captura('revisar-plan', async () => {
        await abrirHallazgo('INF2026-2-03');
      });
      await captura('aprobar-plan', async () => {
        await dialogo('Aprobar el plan', 'pasa a ser la fecha compromiso');
      });
      await cerrarVentana();
      await captura('devolver-plan', async () => {
        await dialogo('Devolver el plan', 'Indique qué debe corregir el área');
      });
      await cerrarVentana();
      // Los hallazgos de Rosa Paredes: discrepancia, evidencias, reprogramación y verificación posterior.
      await entrar('rparedes');
      await captura('discrepancia', async () => {
        await abrirHallazgo('INT2026-1-02');
      });
      await captura('mantener-hallazgo', async () => {
        await dialogo('Mantener el hallazgo', 'sigue vigente');
      });
      await cerrarVentana();
      await captura('aceptar-descargo', async () => {
        await dialogo('Aceptar el descargo', 'desestimado');
      });
      await cerrarVentana();
      await captura('validar-evidencias', async () => {
        await abrirHallazgo('INT2026-2-03');
        await dialogo('Validar las evidencias', 'riesgo medio o bajo');
      });
      await cerrarVentana();
      await captura('devolver-evidencias', async () => {
        await dialogo('Devolver las evidencias', 'Indique qué debe corregir');
      });
      await cerrarVentana();
      await captura('verificacion-posterior', async () => {
        await abrirHallazgo('INT2026-1-05');
        await pagina.mostrar('Verificación posterior');
      });
      await captura('reprogramacion-decidir', async () => {
        await abrirHallazgo('INT2026-2-04');
        await pagina.mostrar('Reprogramaciones');
        await dialogo('Aprobar', 'La fecha compromiso pasa a ser');
      });
      await cerrarVentana();
      // ── La Jefatura ──
      await entrar('pvega');
      await captura('aprobar-cierre', async () => {
        await abrirHallazgo('INF2026-2-01');
        await dialogo('Aprobar el cierre', 'se programa su verificación posterior');
      });
      await cerrarVentana();
      await captura('plan-jefatura', async () => {
        await abrirHallazgo('INT2026-2-02');
      });
      // ── La Gerencia y el órgano aprobador ──
      await entrar('gerencia');
      await captura('riesgo-asumido-gerencia', async () => {
        await abrirHallazgo('INT2026-1-04');
      });
      await captura('aprobar-riesgo', async () => {
        await dialogo('Aprobar el riesgo asumido', 'distinto de «completado»');
      });
      await cerrarVentana();
      await entrar('consejo');
      await captura('acta-conocimiento', async () => {
        await pagina.ir(url('/hallazgos'));
        await pagina.esperarTexto('INT2026-3-03');
        await pagina.escribir('Estado', 'riesgo_asumido');
        await pagina.pausa(1200);
        await pagina.pulsarEnFila('INT2026-3-03', 'Ver detalle');
        await pagina.esperarTexto('Datos del hallazgo');
        await pagina.pulsar('Abrir en pantalla completa');
        await pagina.esperarTexto('Datos del hallazgo');
        await pagina.pausa(1000);
        await dialogo('Registrar acta de conocimiento', 'número de acta');
      });
    },
  },

  '06': {
    titulo: 'Reportes, informe trimestral y revisión de accesos',
    async ejecutar({ pagina, entrar, captura }) {
      const cerrarVentana = () => pagina.tecla('Escape');
      const menu = async (nombre) => {
        await pagina.pulsar(nombre, { dentroDe: 'nav, aside, [role=navigation]' });
        await pagina.pausa(1500);
      };
      await entrar('pvega');
      await captura('reportes', async () => {
        await menu('Reportes');
        await pagina.esperarTexto('Reportes de gestión');
        await pagina.pausa(1200);
      });
      await captura('reporte-vencidos', async () => {
        await pagina.pulsar('Vencidos y escalamiento');
        await pagina.esperarTexto('Hallazgos vencidos');
        await pagina.pausa(2000);
      });
      await captura('reporte-vencidos-detalle', async () => {
        await pagina.mostrar('Vencidos por área');
      });
      await captura('reporte-paar', async () => {
        await menu('Reportes');
        await pagina.esperarTexto('Resumen mensual del PAAR');
        await pagina.pulsar('Resumen mensual del PAAR');
        await pagina.esperarTexto('Mes del corte');
        await pagina.pausa(2000);
      });
      await captura('reporte-informe', async () => {
        await menu('Reportes');
        await pagina.esperarTexto('Reporte por informe');
        await pagina.pulsar('Ver reporte');
        await pagina.esperarTexto('Resumen ejecutivo');
        await pagina.pausa(2000);
      });
      await captura('reporte-informe-detalle', async () => {
        await pagina.mostrar('Hallazgos abiertos por nivel de riesgo');
      });
      await captura('trimestral-lista', async () => {
        await menu('Informe trimestral');
        await pagina.esperarTexto('Informe trimestral');
        await pagina.pausa(1500);
      });
      await captura('trimestral-generar', async () => {
        await pagina.pulsar('Generar un informe');
        await pagina.esperarTexto('Solo para un trimestre ya cerrado');
      });
      await cerrarVentana();
      await captura('trimestral-detalle', async () => {
        await pagina.pulsar('trimestre de 2026');
        await pagina.esperarTexto('Estado del PAAR');
        await pagina.pausa(2000);
      });
      await captura('trimestral-detalle-mas', async () => {
        await pagina.mostrar('Hallazgos vencidos');
      });
      await captura('trimestral-enviar', async () => {
        await pagina.desplazarArriba();
        await pagina.pulsar('Enviar al órgano aprobador');
        await pagina.esperarTexto('Las cifras quedan congeladas');
      });
      await cerrarVentana();
      await captura('revision-accesos', async () => {
        await menu('Revisión de accesos');
        await pagina.esperarTexto('Cuentas activas');
        await pagina.pausa(1500);
      });
      await captura('revision-accesos-certificar', async () => {
        await pagina.pulsar('Certificar la revisión', { exacto: true });
        await pagina.esperarTexto('Certificar la revisión de accesos');
      });
      await cerrarVentana();
      await entrar('consejo');
      await captura('trimestral-consejo', async () => {
        await menu('Informe trimestral');
        await pagina.esperarTexto('Informe trimestral');
        await pagina.pausa(1500);
      });
    },
  },

  '07': {
    titulo: 'Configuración de auditoría',
    async ejecutar({ pagina, url, entrar, captura }) {
      const cerrarVentana = () => pagina.tecla('Escape');
      const pestana = async (nombre, espera) => {
        await pagina.pulsar(nombre, { exacto: true });
        await pagina.esperarTexto(espera);
        await pagina.pausa(1200);
      };
      await entrar('pvega');
      await captura('cooperativa', async () => {
        await pagina.ir(url('/configuracion'));
        await pagina.esperarTexto('Datos de la cooperativa');
        await pagina.pausa(1500);
      });
      await captura('cooperativa-cifras', async () => {
        await pagina.mostrar('Cifras de referencia');
      });
      await captura('equipo', async () => {
        await pagina.desplazarArriba();
        await pestana('Equipo', 'Equipo de auditoría');
      });
      await captura('equipo-agregar', async () => {
        await pagina.pulsar('Agregar integrante');
        await pagina.esperarTexto('Nuevo integrante');
      });
      await cerrarVentana();
      await captura('metodologia', async () => {
        await pestana('Metodología de riesgo', 'Tamaño de la escala');
      });
      await captura('metodologia-niveles', async () => {
        await pagina.mostrar('Niveles de riesgo');
      });
      await captura('metodologia-vista-previa', async () => {
        await pagina.mostrar('Vista previa del mapa de calor');
      });
      await captura('normativas', async () => {
        await pagina.desplazarArriba();
        await pestana('Normativas e indicadores', 'Catálogo de actividades normativas');
      });
      await captura('normativas-agregar', async () => {
        await pagina.pulsar('Agregar actividad', { exacto: true });
        await pagina.esperarTexto('Nueva actividad normativa');
      });
      await cerrarVentana();
      await captura('indicadores', async () => {
        await pagina.mostrar('Indicadores del PAAR');
      });
      await captura('indicador-manual', async () => {
        await pagina.pulsar('Agregar indicador manual');
        await pagina.esperarTexto('Se cumple cuando el resultado es');
      });
      await cerrarVentana();
      await captura('aprobacion-plazos', async () => {
        await pagina.desplazarArriba();
        await pestana('Aprobación y plazos', 'Aprobación del PAAR');
      });
      await captura('aprobacion-codigos', async () => {
        await pagina.mostrar('Códigos de informe y retención');
      });
      await captura('roles', async () => {
        await pagina.desplazarArriba();
        await pestana('Roles', 'Nuevo rol');
      });
      await captura('roles-nuevo', async () => {
        await pagina.pulsar('Nuevo rol', { exacto: true });
        await pagina.esperarTexto('Con los permisos de');
      });
    },
  },

  '08': {
    titulo: 'Administración del sistema',
    async ejecutar({ pagina, entrar, captura }) {
      const cerrarVentana = () => pagina.tecla('Escape');
      const ir = async (menu, espera) => {
        await pagina.pulsar(menu, { exacto: true, dentroDe: 'nav, aside, [role=navigation]' });
        await pagina.esperarTexto(espera);
        await pagina.pausa(1500);
      };
      await entrar('admin');
      await captura('cargos', async () => {
        // «Personas y áreas» abre en la pestaña Personas; las áreas están en la otra.
        await pagina.esperarTexto('Personas y áreas');
        await pagina.pulsar('Áreas', { exacto: true });
        await pagina.esperarTexto('Jefatura de TI');
        await pagina.pausa(1000);
      });
      await captura('cargo-nuevo', async () => {
        await pagina.pulsar('Nuevo cargo', { exacto: true });
        await pagina.esperarTexto('Denominación del puesto');
        // Con un área del catálogo elegida se ve cómo se rellena el puesto y la explicación de lo que cubre.
        await pagina.escribir('Área', 'Tesorería');
        await pagina.pausa(500);
      });
      await cerrarVentana();
      await captura('cargo-cambiar-titular', async () => {
        await pagina.pulsar('Cambiar el titular de');
        await pagina.esperarTexto('Nuevo titular');
        await pagina.escribir('Nuevo titular', 'Carolina');
        await pagina.pausa(500);
      });
      await cerrarVentana();
      await captura('cargo-suplencias', async () => {
        await pagina.pulsar('Suplencias de');
        await pagina.esperarTexto('Suplente');
      });
      await cerrarVentana();
      await captura('cargo-eliminar', async () => {
        await pagina.pulsar('Eliminar', { exacto: false, dentroDe: 'table' });
        await pagina.esperarTexto('Solo se puede eliminar si nunca tuvo hallazgos');
      });
      await cerrarVentana();
      await captura('usuarios', async () => {
        await pagina.pulsar('Personas', { exacto: true });
        await pagina.esperarTexto('Nueva persona');
        await pagina.pausa(1500);
      });
      await captura('usuario-nuevo', async () => {
        await pagina.pulsar('Nueva persona', { exacto: true });
        await pagina.esperarTexto('Crear y enviar invitación');
        // Con el rol de Auditado se puede cargar el área de la persona.
        await pagina.escribir('Rol', 'Auditado');
        await pagina.esperarTexto('Sin área por ahora');
        // El área se carga aquí mismo, también del catálogo (se crea al guardar).
        await pagina.escribir('Área', 'Tesorería');
        await pagina.pausa(500);
      });
      await cerrarVentana();
      await captura('usuario-panel', async () => {
        await pagina.pulsar('Carolina Ríos');
        await pagina.esperarTexto('Cerrar sus sesiones');
        await pagina.pausa(800);
      });
      // Carolina Ríos es titular de un área con hallazgos abiertos: la baja pide quién la reemplaza.
      await captura('usuario-baja', async () => {
        await pagina.pulsar('Desactivar la cuenta');
        await pagina.esperarTexto('Áreas a su cargo');
        await pagina.pausa(600);
      });
      await cerrarVentana();
      await cerrarVentana();
      await captura('correo', async () => {
        await ir('Correo saliente', 'Servidor SMTP');
      });
      await captura('almacenamiento', async () => {
        await ir('Almacenamiento', 'Carpeta de archivos');
      });
      await captura('respaldos', async () => {
        await ir('Respaldos', 'Hacer un respaldo ahora');
      });
      await captura('respaldos-historial', async () => {
        await pagina.mostrar('Historial');
      });
      await captura('autenticacion', async () => {
        await ir('Autenticación', 'Métodos de ingreso');
      });
      await captura('autenticacion-seguridad', async () => {
        await pagina.mostrar('Seguridad de la sesión');
      });
      await captura('reglas-alerta', async () => {
        await ir('Reglas de alerta', 'Cuándo avisa SIGAUD');
      });
      await captura('bitacora', async () => {
        await ir('Bitácora', 'Bitácora del sistema');
        await pagina.pausa(1200);
      });
      await captura('bitacora-verificar', async () => {
        await pagina.pulsar('Verificar la cadena');
        await pagina.esperarTexto('cadena de registros');
        await pagina.pausa(800);
      });
      await captura('sistema', async () => {
        await ir('Sistema', 'Estado del sistema');
        await pagina.pausa(1200);
      });
    },
  },
};
