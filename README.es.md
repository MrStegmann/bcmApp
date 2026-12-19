<div align="center">

<img src="./app/assets/bcm.png" alt="Basket Club Manager Logo" width="120" />

# Basket Club Manager

**Plataforma integral para la gestión de clubes de baloncesto, seguimiento de partidos en vivo y analítica avanzada.**

[![React Native](https://img.shields.io/badge/React_Native-0.86-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo-SDK_57-000020?style=flat-square&logo=expo)](https://expo.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.4.2-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

[Descripción](#descripción) · [Funcionalidades](#funcionalidades) · [Arquitectura](#arquitectura) · [Stack tecnológico](#stack-tecnológico) · [Puesta en marcha](#puesta-en-marcha) · [API REST](#api-rest) · [Pruebas](#pruebas)

[English](./README.md) · Español

</div>

---

## Descripción

**Basket Club Manager (BCM)** es una plataforma diseñada para entrenadores, delegados y gestores de clubes de baloncesto. Combina una aplicación móvil *offline-first* pensada para el trabajo a pie de pista con una API REST construida con arquitectura hexagonal para la gestión centralizada de equipos, plantillas, partidos y estadísticas.

> [!NOTE]
> La aplicación móvil almacena y calcula todos los eventos, rotaciones y estadísticas en SQLite local, lo que garantiza latencia cero y operación continua en pabellones sin conexión.

## Funcionalidades

### Aplicación móvil (`app/`)
- **Marcador y control en vivo:** registro en un toque de tiros libres (1PT), canastas de 2PT y triples (3PT), reloj de partido, cuartos configurables y prórroga.
- **Faltas, tiempos muertos y rotaciones:** seguimiento de faltas individuales y de equipo (con alertas de bonus y expulsión), tiempos muertos y cambios pista-banquillo con control de minutos jugados.
- **Registro *play-by-play* y recuperación ante fallos:** historial cronológico de eventos con opción de deshacer y persistencia continua del estado del partido.
- **Gestión de plantillas:** perfiles de jugadores, dorsales, posiciones (`PG`, `SG`, `SF`, `PF`, `C`), convocatorias previas y acumulados históricos.
- **Analítica y compartición:** *box scores* estilo FIBA, desglose por cuartos, gráficos radar, métricas avanzadas y exportación de tarjetas gráficas de resumen del partido.
- **Notificaciones en pista:** avisos contextuales con respuesta háptica y sonido configurable.

### Backend API (`services/`)
- **Autenticación y seguridad:** registro e inicio de sesión sin estado mediante JWT (`JJWT 0.12.x`), contraseñas cifradas con BCrypt y *rate limiting* en endpoints de acceso.
- **Dominio completo de baloncesto:** gestión de usuarios, equipos, categorías, jugadores, partidos, marcadores por cuartos y estadísticas detalladas por jugador (`1PT`, `2PT`, `3PT`, rebotes ofensivos/defensivos, asistencias, robos, pérdidas, tapones, faltas y valoración PIR).
- **Integridad de datos:** migraciones de esquema versionadas con Flyway (`ddl-auto: none`), verificación automática de conexión al arrancar y errores estandarizados bajo RFC 7807.
- **Documentación interactiva:** especificación OpenAPI 3 y Swagger UI listos para usar.

### Backoffice web (`uis/`)
- Espacio reservado para el futuro panel de administración web del club.

## Arquitectura

```mermaid
flowchart LR
    Mobile["App móvil (app/)<br/>React Native · Expo · SQLite"]
    Web["Backoffice web (uis/)<br/>Planificado"]
    API["API REST (services/)<br/>Arquitectura Hexagonal · Spring Boot"]
    DB[("PostgreSQL 16 / Supabase<br/>Flyway Migrations")]

    Mobile <-->|"REST / JSON (JWT)"| API
    Web -.->|"REST / JSON (JWT)"| API
    API --> DB
```

El backend sigue **arquitectura hexagonal (puertos y adaptadores)** con aislamiento estricto entre capas:
- **Dominio:** modelos puros en Java 21 (`User`, `Team`, `Player`, `Game`, `PlayerStats`) sin dependencias de frameworks.
- **Aplicación:** casos de uso (`port.in`), puertos de salida (`port.out`) y servicios de orquestación.
- **Infraestructura:** controladores REST (`adapter.in.web`), persistencia JPA/PostgreSQL, proveedor JWT, *rate limiter* y mappers MapStruct en tiempo de compilación.

## Stack tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **App móvil** | React Native `0.86`, Expo SDK `57`, TypeScript, Expo SQLite, Drizzle ORM, Zustand, NativeWind (Tailwind CSS v3), `react-native-svg`, `react-native-view-shot`, `expo-sharing`, `expo-media-library` |
| **Backend API** | Java `21`, Spring Boot `3.4.2`, Spring Security, JJWT `0.12.6`, Spring Data JPA / Hibernate `6`, MapStruct `1.6.3`, Springdoc OpenAPI `2.8.4`, Dotenv Java `3.2.0` |
| **Base de datos** | PostgreSQL `16-alpine`, Flyway (compatible con Docker local y Supabase) |
| **Calidad y pruebas** | Jest, `@testing-library/react-native`, JUnit 5, Mockito, `@WebMvcTest` |
| **Infraestructura** | Docker Compose v2, GitHub Actions (`paths-filter`) |

## Estructura del proyecto

```text
.
├── app/                         # Aplicación móvil (React Native / Expo)
│   ├── assets/                  # Logo, iconos y plantillas gráficas
│   ├── scripts/                 # Utilidades de desarrollo (seed de datos)
│   └── src/
│       ├── components/          # Sistema de diseño y modales reutilizables
│       ├── context/             # Contextos globales de React
│       ├── controllers/         # Lógica de negocio y dominio
│       ├── db/                  # Esquema SQLite, migraciones y conexión
│       ├── features/            # Módulos: home-view, match-detail, notifications, play-match
│       ├── models/              # Modelos y entidades de dominio
│       ├── page/                # Vistas principales
│       ├── store/               # Estado global con Zustand
│       ├── types/               # Contratos e interfaces TypeScript
│       └── utils/               # Formateadores y utilidades matemáticas
├── services/                    # Backend API (Java 21 / Spring Boot / Maven)
│   ├── docs/                    # Documentación técnica detallada
│   └── src/main/
│       ├── java/com/basketapp/bcmserver/
│       │   ├── domain/          # Núcleo del dominio (modelos y excepciones)
│       │   ├── application/     # Puertos (in/out) y servicios de aplicación
│       │   └── infrastructure/  # Adaptadores web, persistencia, seguridad y config
│       └── resources/
│           ├── application*.yml # Perfiles de Spring Boot
│           └── db/migration/    # Migraciones SQL de Flyway
├── uis/                         # Espacio reservado para el backoffice web
├── specs/                       # Especificaciones técnicas de funcionalidades
├── .github/workflows/           # Pipeline de CI
├── docker-compose.yml           # PostgreSQL 16 local
└── package.json                 # Scripts de conveniencia desde la raíz
```

## Requisitos previos

- **Node.js** 20+ y **npm**
- **JDK 21**
- **Docker** y **Docker Compose v2**
- **Expo Go** o emulador Android/iOS para ejecutar la app móvil

## Puesta en marcha

### 1. Clonar el repositorio

```bash
git clone https://github.com/MrStegmann/bcmApp.git
cd bcmApp
```

### 2. Configurar variables de entorno

Copia las plantillas de entorno en cada módulo (los archivos `.env` están ignorados por Git):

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

### 3. Iniciar PostgreSQL local

```bash
npm run docker:up
npm run docker:ps
```

Levanta el contenedor `bcm-postgres` (`postgres:16-alpine`) en el puerto `5432` con persistencia en el volumen `bcm_postgres_data`.

> [!TIP]
> Para usar credenciales definidas en `services/.env`, ejecuta `docker compose --env-file services/.env up -d`. Si no se indican variables, se aplican los valores locales por defecto (`bcm_db`, `postgres`, `postgres`, `5432`).

### 4. Ejecutar los servicios

**App móvil (`app/`):**

```bash
npm --prefix app install
npm run app:start
```

**Backend (`services/`):**

```bash
# Linux / macOS
cd services && ./mvnw spring-boot:run
```

```powershell
# Windows PowerShell
cd services; .\mvnw.cmd spring-boot:run
```

Las migraciones de Flyway se ejecutan automáticamente al iniciar. Con el backend activo:

- **API base:** `http://localhost:8080`
- **Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **OpenAPI JSON:** `http://localhost:8080/v3/api-docs`
- **Healthcheck:** `http://localhost:8080/actuator/health`

## Comandos

Desde la raíz del proyecto:

| Área | Comando | Descripción |
| :--- | :--- | :--- |
| **App móvil** | `npm run app:start` | Inicia Expo limpiando la caché de Metro |
| | `npm run app:android` | Compila y ejecuta en Android |
| | `npm run app:ios` | Compila y ejecuta en iOS |
| | `npm run app:web` | Abre la vista previa web |
| | `npm run app:test` | Ejecuta las pruebas Jest |
| **Backend** | `npm run services:compile` | Compila con Maven Wrapper |
| | `npm run services:test` | Ejecuta las pruebas del backend |
| | `npm run services:verify` | Ejecuta la verificación completa de Maven |
| **Docker** | `npm run docker:up` | Inicia PostgreSQL 16 en segundo plano |
| | `npm run docker:ps` | Muestra estado y healthcheck |
| | `npm run docker:logs` | Sigue los logs de `postgres` |
| | `npm run docker:down` | Detiene los servicios conservando el volumen |

> [!NOTE]
> En Windows PowerShell/CMD, los comandos `services:*` deben lanzarse desde `services/` con `.\mvnw.cmd compile`, `.\mvnw.cmd test` o `.\mvnw.cmd verify`.

## Variables de entorno

### App móvil (`app/.env`)

| Variable | Descripción |
| :--- | :--- |
| `EXPO_PUBLIC_API_URI` | URL base del backend expuesta a Expo |
| `API_URI` | URL base del backend para servicios API |

### Backend (`services/.env`)

| Variable | Valor por defecto | Descripción |
| :--- | :--- | :--- |
| `SERVER_PORT` | `8080` | Puerto HTTP del servidor Spring Boot |
| `SPRING_PROFILES_ACTIVE` | `dev` | Perfil activo (`dev`, `prod`, `test`) |
| `DB_HOST` | `localhost` | Host de PostgreSQL |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `DB_NAME` | `bcm_db` | Nombre de la base de datos |
| `DB_USERNAME` | `postgres` | Usuario de base de datos |
| `DB_PASSWORD` | `postgres` | Contraseña de base de datos |
| `DB_QUERY_PARAMS` | *(vacío)* | Parámetros JDBC opcionales (p. ej. `?sslmode=require`) |
| `DB_URL` | *(compuesta)* | Sobrescribe la URL JDBC completa si se define |

> [!IMPORTANT]
> Para conectar el backend a **Supabase** desde redes IPv4, utiliza el *pooler* (`aws-0-[region].pooler.supabase.com`, puerto `6543` en modo transacción o `5432` en modo sesión) junto con `DB_QUERY_PARAMS=?sslmode=require`.

## API REST

Resumen de recursos expuestos bajo `/api/v1`:

| Recurso | Endpoints principales | Autenticación |
| :--- | :--- | :---: |
| **Autenticación** | `POST /auth/register`, `POST /auth/login` | Pública |
| **Usuarios** | `GET /users/me`, `GET/PUT/DELETE /users/{id}` | Bearer JWT |
| **Equipos** | `GET/POST /teams`, `GET/PUT/DELETE /teams/{id}` | Bearer JWT |
| **Jugadores** | `GET/POST /players` (`?teamId=`), `GET/PUT/DELETE /players/{id}` | Bearer JWT |
| **Partidos** | `GET/POST /games` (`?teamId=&status=`), `GET/PUT/DELETE /games/{id}` | Bearer JWT |
| **Estadísticas** | `GET/POST /player-stats` (`?gameId=&playerId=`), `GET/PUT/DELETE /player-stats/{id}` | Bearer JWT |

## Pruebas

**App móvil (Jest):**

```bash
npm run app:test
```

**Backend (JUnit 5 / Mockito / WebMvcTest):**

```bash
# Linux / macOS
cd services && ./mvnw test

# Windows PowerShell
cd services; .\mvnw.cmd test
```

## Integración continua y versionado

El flujo [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) aplica filtrado por rutas (`dorny/paths-filter`) para validar únicamente los componentes modificados:

- **`app/**`:** Node 22, `npm ci` y `npm test -- --ci`.
- **`services/**`:** Temurin JDK 21 y `./mvnw test`.

Las versiones se etiquetan de forma independiente por componente: `app-vX.Y.Z`, `services-vX.Y.Z` y `uis-vX.Y.Z`.

## Documentación técnica

- [Arquitectura y ADRs](./services/docs/architecture.md)
- [Referencia completa de API](./services/docs/api_reference.md)
- [Modelo de datos y migraciones Flyway](./services/docs/data_models.md)
- [Runbook operativo](./services/docs/runbook.md)
- [Guía de onboarding](./services/docs/onboarding.md)
