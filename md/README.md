# SIGAUD — Sistema de Seguimiento de Auditoría

Aplicación web para que las unidades de **Auditoría Interna** y **Auditoría Informática** de una cooperativa de ahorro y crédito planifiquen, ejecuten y den seguimiento a su trabajo. Reemplaza la matriz de seguimiento en Excel.

## Qué hace

- **PAAR:** matriz de riesgos, mapa de calor, actividades, cronograma, recursos, carga por persona e indicadores.
  - Se carga a mano o desde Excel.
  - Se aprueba con el número de acta del órgano aprobador.
  - Después de aprobado, cada cambio pasa por aprobación y queda en un historial inmutable.
- **Informes y papeles de trabajo:** registro del informe, visto bueno de los papeles por la Jefatura, reunión de cierre con el auditado, emisión, distribución con acuse de recibo y encuesta de satisfacción.
- **Hallazgos:**
  - El auditado responde con un plan de acción, una discrepancia o una solicitud de asumir el riesgo.
  - El cierre se hace en uno o dos niveles según el riesgo.
  - Las reprogramaciones se aprueban de forma escalonada.
  - Las evidencias se guardan en el NAS o como enlace a SharePoint, con huella SHA-256 y versiones.
  - Los hallazgos de riesgo alto tienen verificación posterior y control de reincidencia.
- **Notificaciones por correo:** hallazgos por vencer, vencidos, escalamiento, cambio de titular, suplencias y solicitudes de aprobación.
- **Dashboards y reportes** para la Gerencia y el Consejo de Vigilancia, incluido el informe trimestral de seguimiento.
- **Configuración por cooperativa:** datos de la cooperativa, equipo de auditoría, metodología de riesgo, actividades normativas, indicadores, plazos, roles y codificación de informes.

## Tecnologías

Todo el proyecto está escrito en **TypeScript**.

| Capa | Tecnología |
|---|---|
| Interfaz | React 19 · Vite · React Router · TanStack Query · React Hook Form + Zod |
| Backend | Node.js 22 LTS · NestJS 11 · Prisma |
| Base de datos | PostgreSQL 15+ |
| Tareas programadas y cola | pg-boss (sobre la misma base de datos; sin Redis) |
| Autenticación | Cuentas locales con doble factor, Active Directory (LDAP) y Microsoft Entra ID (OpenID Connect), configurables |
| Distribución | Instalador de Windows (servicio) y paquete de Linux (systemd), ambos con Node.js incluido; sin Docker |

## Requisitos del servidor

| Componente | Mínimo |
|---|---|
| Sistema operativo | Windows Server 2019+ o Linux x64 (Ubuntu 22.04+, RHEL/Rocky 9+) |
| Hardware | 2 vCPU, 4 GB de RAM, 20 GB de disco (sin contar las evidencias) |
| Base de datos | PostgreSQL 15+, en el mismo servidor o en otro. El instalador de Windows puede instalarlo si no existe |
| Red | Acceso al servidor de correo (SMTP) y a la carpeta del NAS (SMB) con una cuenta de servicio |
| Navegadores | Edge, Chrome o Firefox de los últimos 2 años |

No hace falta instalar Node.js, Docker ni Redis: el paquete trae todo lo necesario.

## Instalación (resumen)

**Windows**

1. Ejecute `SIGAUD-Setup-x.y.z.exe`.
   - Elija la carpeta y el puerto (443 por defecto).
   - Indique si quiere usar un PostgreSQL existente o instalar el que viene incluido.
   - El instalador registra el servicio de Windows "SIGAUD" y lo inicia.
2. Abra `https://<servidor>/instalacion` y siga el asistente:
   1. requisitos;
   2. conexión a la base de datos (servidor, puerto, nombre de la base, usuario y contraseña);
   3. creación de tablas;
   4. datos de la cooperativa;
   5. cuenta del administrador;
   6. correo y NAS (opcionales en este paso).

**Linux**

```bash
sudo tar -xzf sigaud-x.y.z-linux-x64.tar.gz -C /opt/sigaud
sudo /opt/sigaud/instalacion.sh        # crea el usuario y el servicio systemd, y lo inicia
```

Luego abra `https://<servidor>/instalacion` y siga el mismo asistente.

El detalle de cada paso, el certificado HTTPS, las actualizaciones y los respaldos están en [`docs/10_DESPLIEGUE.md`](docs/10_DESPLIEGUE.md).

## Desarrollo

Requisitos: Node.js 22 o superior y PostgreSQL 15+ (ADR-017). Para no depender de un servidor instalado, `npm run bd:desarrollo:iniciar` crea y arranca una instancia propia del proyecto (datos en `.pgdev/`, puerto 5433, solo local; ADR-019). También se puede usar Docker para la base de datos.

```bash
git clone <repositorio> sigaud && cd sigaud
npm ci
npm run bd:desarrollo:iniciar                         # PostgreSQL de desarrollo (puerto 5433)
cp apps/api/.env.example apps/api/.env      # ajuste DATABASE_URL si usa otra base
npm run bd:migrar:desarrollo
npm run bd:sembrar:demo                         # carga la cooperativa ficticia de demostración
npm run dev                                  # interfaz en http://localhost:5173
```

Usuarios de demostración (contraseña `demo`):

| Usuario | Rol |
|---|---|
| `pvega` | Jefa de Auditoría Interna |
| `amolina` | Auditor informático (Auditor) |
| `rparedes`, `mcastillo` | Auditora 1 y Auditor 2 (Auditor) |
| `crios` | Auditada, titular de Jefatura de TI |
| `enavarrete`, `gortiz`, `psalazar`, `vchavez`, `fyanez` | Auditados, titulares de los otros cinco cargos |
| `gerencia` | Gerencia General |
| `consejo` | Consejo de Vigilancia (órgano aprobador) |
| `admin` | Administrador |

## Estructura

```
apps/
  api/            Backend NestJS (módulos, dominio, Prisma, tareas, instalador)
  web/            Interfaz React
packages/
  shared/         Esquemas Zod, tipos y constantes compartidas
  ui/             Componentes de la interfaz (sistema de diseño)
build/            Empaquetado: instalador de Windows y tar.gz de Linux
e2e/              Pruebas de punta a punta (Playwright)
md/               Documentación del proyecto: README, AGENTS, CLAUDE y docs/01–13 (empiece por AGENTS.md)
CLAUDE.md         Archivo raíz mínimo que importa md/CLAUDE.md y md/AGENTS.md (ver ADR-016)
```

## Documentación

Empiece por [`AGENTS.md`](AGENTS.md). Los documentos funcionales y técnicos están en [`docs/`](docs/).

## Licencia

Por definir (ver `docs/12_DECISIONES.md`, ADR-015).
