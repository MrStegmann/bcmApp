<div align="center">

<img src="./app/assets/bcm.png" alt="Basket Club Manager Logo" width="120" />

# Basket Club Manager (BCMApp)

**Monorepo unificado para la gestión de clubes de baloncesto, seguimiento de partidos en vivo y analítica avanzada.**

[![React Native](https://img.shields.io/badge/React_Native-0.86-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo-SDK_57-000020?style=flat-square&logo=expo)](https://expo.dev)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.4.2-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

[Visión general](#visión-general) · [Estructura](#estructura-del-monorepo) · [Inicio rápido](#inicio-rápido) · [Comandos](#comandos-principales) · [Configuración](#variables-de-entorno) · [CI/CD](#cicd-y-versionado) · [Documentación](#documentación)

</div>

---

## Visión general

Este repositorio integra los componentes del ecosistema **Basket Club Manager (BCM)** conservando el historial de Git de los repositorios previos:

| Módulo | Stack principal | Estado | Descripción |
| :--- | :--- | :--- | :--- |
| [`app/`](./app/README.md) | React Native 0.86, Expo SDK 57, TypeScript, SQLite, NativeWind, Zustand | Activo | App móvil *offline-first* para control de partidos en pista, plantillas, box scores y compartición de estadísticas. |
| [`services/`](./services/README.md) | Java 21, Spring Boot 3.4.2, PostgreSQL 16, Flyway, JWT, MapStruct, OpenAPI | Activo | API REST con arquitectura hexagonal para usuarios, equipos, jugadores, partidos y estadísticas. |
| [`uis/`](./uis/README.md) | — | Reservado | Espacio preparado para el futuro backoffice web (anteriormente `bcmWeb`). |

> [!NOTE]
> `app/` funciona de forma *offline-first* mediante SQLite local y se ejecuta de forma independiente del backend mientras avanza la integración con `services/`.

## Estructura del monorepo

```text
.
├── app/                # App móvil (React Native / Expo) — antes bcmApp
├── services/           # Backend API (Java 21 / Spring Boot / Maven) — antes bcmServer
│   └── docs/           # Arquitectura, referencia de API, modelo de datos y runbook
├── uis/                # Espacio reservado para el futuro backoffice web — antes bcmWeb
├── specs/              # Especificaciones y planes de funcionalidades (001–024)
├── .github/workflows/  # Pipeline de CI con filtrado por rutas (ci.yml)
├── .vscode/            # Configuración compartida del editor
├── docker-compose.yml  # Infraestructura local compartida (PostgreSQL 16)
└── package.json        # Scripts de conveniencia desde la raíz
```

## Requisitos previos

- **Node.js** 20+ (CI usa Node 22) y **npm**
- **JDK 21** (con `JAVA_HOME` configurado)
- **Docker** y **Docker Compose v2** (para PostgreSQL local)
- **Expo Go** o emulador Android/iOS (para probar la app móvil)

## Inicio rápido

### 1. Clonar el repositorio

```bash
git clone https://github.com/MrStegmann/bcmApp.git
cd bcmApp
```

### 2. Configurar variables de entorno

Copia las plantillas de ejemplo en cada proyecto (los archivos `.env` están ignorados por Git):

```bash
# Linux / macOS
cp app/.env.example app/.env
cp services/.env.example services/.env
```

```powershell
# Windows PowerShell
Copy-Item app\.env.example app\.env
Copy-Item services\.env.example services\.env
```

### 3. Levantar PostgreSQL local

```bash
npm run docker:up
npm run docker:ps
```

El contenedor `bcm-postgres` (`postgres:16-alpine`) expone el puerto `5432` y persiste los datos en el volumen `bcm_postgres_data`.

> [!TIP]
> `docker-compose.yml` usa `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` y `DB_PORT` si están definidos en el entorno o mediante `--env-file` (por ejemplo: `docker compose --env-file services/.env up -d`). Si no, aplica los valores locales por defecto (`bcm_db`, `postgres`, `postgres`, `5432`).

### 4. Instalar dependencias y arrancar

- **App móvil (`app/`)**:
  ```bash
  npm --prefix app install
  npm run app:start
  ```
- **Backend (`services/`)**:
  ```bash
  # Linux / macOS
  cd services && ./mvnw spring-boot:run
  ```
  ```powershell
  # Windows PowerShell
  cd services; .\mvnw.cmd spring-boot:run
  ```
  Las migraciones de Flyway se ejecutan automáticamente al iniciar. Una vez levantado, el servidor escucha en `http://localhost:8080` (Swagger UI en `/swagger-ui.html` y healthcheck en `/actuator/health`).

## Comandos principales

Desde la raíz del monorepo:

| Área | Comando | Descripción |
| :--- | :--- | :--- |
| **App móvil** | `npm run app:start` | Inicia el servidor de desarrollo de Expo (con limpieza de caché) |
| | `npm run app:android` | Compila y ejecuta en Android |
| | `npm run app:ios` | Compila y ejecuta en iOS |
| | `npm run app:web` | Inicia la vista previa web |
| | `npm run app:test` | Ejecuta la suite de pruebas Jest |
| **Backend** | `npm run services:compile` | Compila `services/` con Maven Wrapper |
| | `npm run services:test` | Ejecuta las pruebas unitarias e integración |
| | `npm run services:verify` | Ejecuta la fase `verify` de Maven |
| **Docker** | `npm run docker:up` | Levanta PostgreSQL 16 en segundo plano |
| | `npm run docker:ps` | Muestra estado y healthcheck del contenedor |
| | `npm run docker:logs` | Sigue los logs de `postgres` |
| | `npm run docker:down` | Detiene los servicios (conserva el volumen `bcm_postgres_data`) |

> [!NOTE]
> En Windows PowerShell/CMD, los scripts `services:*` de `package.json` invocan `./mvnw`; puedes ejecutarlos directamente desde `services/` usando `.\mvnw.cmd compile`, `.\mvnw.cmd test` o `.\mvnw.cmd verify`.

## Variables de entorno

| Archivo | Variables principales | Uso |
| :--- | :--- | :--- |
| `app/.env.example` → `app/.env` | `EXPO_PUBLIC_API_URI`, `API_URI` | URL base del backend para autenticación y servicios API |
| `services/.env.example` → `services/.env` | `SERVER_PORT`, `SPRING_PROFILES_ACTIVE`, `DB_*`, `DB_URL` | Configuración del servidor Spring Boot y conexión a PostgreSQL local o Supabase |

> [!IMPORTANT]
> Para conectar `services/` a Supabase desde redes IPv4, utiliza el pooler de conexiones (puerto `6543` en modo transacción o `5432` en modo sesión) con `DB_QUERY_PARAMS=?sslmode=require`.

## CI/CD y versionado

- **CI selectivo por rutas:** `.github/workflows/ci.yml` utiliza `dorny/paths-filter` para ejecutar pruebas de `app/` (Node 22 + `npm test -- --ci`) únicamente cuando hay cambios en `app/**`, y pruebas de `services/` (Java 21 + `./mvnw test`) únicamente cuando hay cambios en `services/**`.
- **Tags independientes por aplicación:**
  - `app-vX.Y.Z`
  - `services-vX.Y.Z`
  - `uis-vX.Y.Z`

## Workspaces JS/TS (siguiente paso)

Actualmente `app/` conserva su propio `package-lock.json` y `node_modules/` para no afectar la configuración de Expo/Metro. Cuando se inicialice `uis/` o se añadan paquetes TypeScript compartidos, se recomienda migrar la parte JS/TS a `pnpm workspaces` junto con Turborepo o Nx.

## Documentación

- [App móvil (`app/README.md`)](./app/README.md) — Funcionalidades, stack, arquitectura y pruebas de la app Expo.
- [Backend API (`services/README.md`)](./services/README.md) — Arquitectura hexagonal, endpoints REST, configuración y pruebas.
- [Suite técnica del backend (`services/docs/`)](./services/docs/README.md):
  - [Arquitectura y ADRs](./services/docs/architecture.md)
  - [Referencia de API](./services/docs/api_reference.md)
  - [Modelos de datos y migraciones Flyway](./services/docs/data_models.md)
  - [Runbook operativo](./services/docs/runbook.md)
  - [Guía de onboarding](./services/docs/onboarding.md)
- [Backoffice web (`uis/README.md`)](./uis/README.md) — Estado y recomendaciones para el futuro módulo web.

## Remotos de Git

- `origin`: `https://github.com/MrStegmann/bcmApp.git` (repositorio principal del monorepo).
- `bcmserver-legacy`: `https://github.com/MrStegmann/bcmServer.git` (solo lectura, `pushurl = DISABLED`).
