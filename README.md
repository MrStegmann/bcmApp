# BCMApp Monorepo

Repositorio unificado de BCMApp que integra la aplicación móvil, el backend y el espacio para el futuro backoffice web, conservando el historial de Git de ambos repositorios previos.

## Estructura

```text
.
├── app/        # App móvil (React Native / Expo) — antes bcmApp
├── services/   # Backend API (Java 21 / Spring Boot / Maven) — antes bcmServer
├── uis/                # Futuro backoffice web — antes bcmWeb
├── .github/            # Workflows de CI con filtrado por rutas
├── .vscode/            # Configuración compartida y exclusiones del editor
└── docker-compose.yml  # Infraestructura local compartida (PostgreSQL 16)
```

## Comandos rápidos

Desde la raíz del monorepo:

- **App móvil (`app/`)**
  - `npm run app:start`
  - `npm run app:android`
  - `npm run app:ios`
  - `npm run app:web`
  - `npm run app:test`
- **Backend (`services/`)**
  - `npm run services:compile` (o `cd services && .\mvnw.cmd compile` en Windows)
  - `npm run services:test` (o `cd services && .\mvnw.cmd test` en Windows)
  - `npm run services:verify`
- **Infraestructura local (`docker-compose.yml`)**
  - `npm run docker:up` (o `docker compose up -d`) — levanta PostgreSQL 16 (`bcm-postgres`)
  - `npm run docker:ps` (o `docker compose ps`) — estado y healthcheck
  - `npm run docker:logs` (o `docker compose logs -f postgres`) — logs del contenedor
  - `npm run docker:down` (o `docker compose down`) — detiene los servicios (conserva el volumen `bcm_postgres_data`)

  Por defecto lee `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` y `DB_PORT` si están definidos en el entorno o en un `--env-file` (por ejemplo `docker compose --env-file services/.env up -d`), y si no usa los valores locales por defecto (`bcm_db`, `postgres`, `postgres`, `5432`).

## Variables de entorno

Cada proyecto mantiene su propio archivo `.env.example` y `.env` local (ignorado en Git):

- `app/.env.example` → `app/.env`
- `services/.env.example` → `services/.env`

## CI/CD y versionado

- **CI por cambios (`paths-filter`):** `.github/workflows/ci.yml` ejecuta pruebas de `app/` solo cuando cambian archivos bajo `app/**`, y pruebas de `services/` solo cuando cambian archivos bajo `services/**`.
- **Tags por aplicación:** usa prefijos independientes en lugar de una versión global:
  - `app-vX.Y.Z`
  - `services-vX.Y.Z`
  - `uis-vX.Y.Z`

## Workspaces JS/TS (siguiente paso)

Actualmente `app/` conserva su `package-lock.json` y `node_modules/` propios para no romper la configuración actual de Expo/Metro. Cuando se inicialice `uis/` o paquetes compartidos en TypeScript, se recomienda migrar la parte JS/TS a `pnpm workspaces` + Turborepo o Nx.

## Remotos de Git

- `origin`: `https://github.com/MrStegmann/bcmApp.git` (repositorio destino del monorepo).
- `bcmserver-legacy`: `https://github.com/MrStegmann/bcmServer.git` (solo lectura, `pushurl = DISABLED`).
