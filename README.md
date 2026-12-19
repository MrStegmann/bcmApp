<div align="center">

<img src="./app/assets/bcm.png" alt="Basket Club Manager Logo" width="120" />

# Basket Club Manager

**All-in-one platform for basketball club management, live match scoring, and advanced analytics.**

[![React Native](https://img.shields.io/badge/React_Native-0.86-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev)
[![Expo](https://img.shields.io/badge/Expo-SDK_57-000020?style=flat-square&logo=expo)](https://expo.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Java](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.4.2-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

[Overview](#overview) · [Features](#features) · [Architecture](#architecture) · [Tech Stack](#tech-stack) · [Getting Started](#getting-started) · [REST API](#rest-api) · [Testing](#testing)

English · [Español](./README.es.md)

</div>

---

## Overview

**Basket Club Manager (BCM)** is built for basketball coaches, scorers, and club managers. It combines an *offline-first* mobile app designed for courtside use with a modular REST API built on hexagonal architecture for centralized management of teams, rosters, games, and statistics.

> [!NOTE]
> The mobile app stores and computes all match events, rotations, and statistics in local SQLite, ensuring zero latency and uninterrupted operation in gyms without internet connectivity.

## Features

### Mobile App (`app/`)
- **Live Scoreboard & Control:** one-tap scoring for free throws (1PT), field goals (2PT), and three-pointers (3PT), game clock, configurable quarter lengths, and overtime support.
- **Fouls, Timeouts & Rotations:** individual and team foul tracking (with bonus and foul-out alerts), team timeouts, and live bench-to-court substitutions with accurate minutes tracking.
- **Play-by-Play & Crash Recovery:** chronological event log with undo support and continuous state persistence so games can resume safely after unexpected exits.
- **Roster Management:** player profiles, jersey numbers, positions (`PG`, `SG`, `SF`, `PF`, `C`), pre-game lineup selection, and cumulative career stats.
- **Analytics & Sharing:** FIBA-style box scores, quarter-by-quarter breakdowns, radar charts, advanced metrics, and shareable match summary graphics.
- **Courtside Notifications:** context-aware alerts with configurable sound and haptic feedback.

### Backend API (`services/`)
- **Authentication & Security:** stateless JWT authentication (`JJWT 0.12.x`), BCrypt password hashing, and rate limiting on auth endpoints.
- **Complete Basketball Domain:** users, teams, categories, players, games, quarter scoreboards, and detailed per-player stats (`1PT`, `2PT`, `3PT`, offensive/defensive rebounds, assists, steals, turnovers, blocks, fouls, and PIR valuation).
- **Data Integrity:** versioned schema migrations with Flyway (`ddl-auto: none`), startup database connection verification, and standardized RFC 7807 error responses.
- **Interactive Documentation:** built-in OpenAPI 3 specification and Swagger UI.

### Web Backoffice (`uis/`)
- Reserved workspace for the upcoming club administration web portal.

## Architecture

```mermaid
flowchart LR
    Mobile["Mobile App (app/)<br/>React Native · Expo · SQLite"]
    Web["Web Backoffice (uis/)<br/>Planned"]
    API["REST API (services/)<br/>Hexagonal Architecture · Spring Boot"]
    DB[("PostgreSQL 16 / Supabase<br/>Flyway Migrations")]

    Mobile <-->|"REST / JSON (JWT)"| API
    Web -.->|"REST / JSON (JWT)"| API
    API --> DB
```

The backend follows **Hexagonal Architecture (Ports and Adapters)** with strict layer isolation:
- **Domain:** pure Java 21 models (`User`, `Team`, `Player`, `Game`, `PlayerStats`) with zero framework dependencies.
- **Application:** inbound use cases (`port.in`), outbound ports (`port.out`), and orchestrating application services.
- **Infrastructure:** REST controllers (`adapter.in.web`), JPA/PostgreSQL persistence, JWT provider, rate limiter, and compile-time MapStruct mappers.

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Mobile App** | React Native `0.86`, Expo SDK `57`, TypeScript, Expo SQLite, Drizzle ORM, Zustand, NativeWind (Tailwind CSS v3), `react-native-svg`, `react-native-view-shot`, `expo-sharing`, `expo-media-library` |
| **Backend API** | Java `21`, Spring Boot `3.4.2`, Spring Security, JJWT `0.12.6`, Spring Data JPA / Hibernate `6`, MapStruct `1.6.3`, Springdoc OpenAPI `2.8.4`, Dotenv Java `3.2.0` |
| **Database** | PostgreSQL `16-alpine`, Flyway (compatible with local Docker and Supabase) |
| **Quality & Testing** | Jest, `@testing-library/react-native`, JUnit 5, Mockito, `@WebMvcTest` |
| **Infrastructure** | Docker Compose v2, GitHub Actions (`paths-filter`) |

## Project Structure

```text
.
├── app/                         # Mobile app (React Native / Expo)
│   ├── assets/                  # Logos, icons, and graphic templates
│   ├── scripts/                 # Development utilities (database seeder)
│   └── src/
│       ├── components/          # Design system components and modals
│       ├── context/             # Global React contexts
│       ├── controllers/         # Business and domain logic
│       ├── db/                  # SQLite schema, migrations, and connection
│       ├── features/            # Modules: home-view, match-detail, notifications, play-match
│       ├── models/              # Domain models and entities
│       ├── page/                # Top-level screen views
│       ├── store/               # Global state with Zustand
│       ├── types/               # TypeScript contracts and interfaces
│       └── utils/               # Formatters and math utilities
├── services/                    # Backend API (Java 21 / Spring Boot / Maven)
│   ├── docs/                    # Detailed technical documentation
│   └── src/main/
│       ├── java/com/basketapp/bcmserver/
│       │   ├── domain/          # Domain core (models and exceptions)
│       │   ├── application/     # Ports (in/out) and application services
│       │   └── infrastructure/  # Web, persistence, security, and config adapters
│       └── resources/
│           ├── application*.yml # Spring Boot profiles
│           └── db/migration/    # Flyway SQL migrations
├── uis/                         # Reserved space for the web backoffice
├── specs/                       # Feature technical specifications
├── .github/workflows/           # CI pipeline
├── docker-compose.yml           # Local PostgreSQL 16 service
└── package.json                 # Root convenience scripts
```

## Prerequisites

- **Node.js** 20+ and **npm**
- **JDK 21**
- **Docker** and **Docker Compose v2**
- **Expo Go** or Android/iOS emulator to run the mobile app

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/MrStegmann/bcmApp.git
cd bcmApp
```

### 2. Configure environment variables

Copy the environment templates in each module (`.env` files are ignored by Git):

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

### 3. Start local PostgreSQL

```bash
npm run docker:up
npm run docker:ps
```

This starts the `bcm-postgres` container (`postgres:16-alpine`) on port `5432` with persistent storage in the `bcm_postgres_data` volume.

> [!TIP]
> To load credentials from `services/.env`, run `docker compose --env-file services/.env up -d`. When unset, local defaults (`bcm_db`, `postgres`, `postgres`, `5432`) are used.

### 4. Run the services

**Mobile App (`app/`):**

```bash
npm --prefix app install
npm run app:start
```

**Backend API (`services/`):**

```bash
# Linux / macOS
cd services && ./mvnw spring-boot:run
```

```powershell
# Windows PowerShell
cd services; .\mvnw.cmd spring-boot:run
```

Flyway migrations run automatically on startup. Once running:

- **API Base:** `http://localhost:8080`
- **Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **OpenAPI JSON:** `http://localhost:8080/v3/api-docs`
- **Healthcheck:** `http://localhost:8080/actuator/health`

## Commands

From the repository root:

| Area | Command | Description |
| :--- | :--- | :--- |
| **Mobile App** | `npm run app:start` | Starts Expo and clears the Metro cache |
| | `npm run app:android` | Builds and runs on Android |
| | `npm run app:ios` | Builds and runs on iOS |
| | `npm run app:web` | Opens the web preview |
| | `npm run app:test` | Runs the Jest test suite |
| **Backend** | `npm run services:compile` | Compiles with the Maven Wrapper |
| | `npm run services:test` | Runs backend tests |
| | `npm run services:verify` | Runs full Maven verification |
| **Docker** | `npm run docker:up` | Starts PostgreSQL 16 in the background |
| | `npm run docker:ps` | Shows container status and healthcheck |
| | `npm run docker:logs` | Streams `postgres` container logs |
| | `npm run docker:down` | Stops services while keeping the volume |

> [!NOTE]
> On Windows PowerShell/CMD, run the `services:*` goals from inside `services/` using `.\mvnw.cmd compile`, `.\mvnw.cmd test`, or `.\mvnw.cmd verify`.

## Environment Variables

### Mobile App (`app/.env`)

| Variable | Description |
| :--- | :--- |
| `EXPO_PUBLIC_API_URI` | Backend base URL exposed to Expo |
| `API_URI` | Backend base URL for API services |

### Backend API (`services/.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `SERVER_PORT` | `8080` | HTTP port for the Spring Boot server |
| `SPRING_PROFILES_ACTIVE` | `dev` | Active profile (`dev`, `prod`, `test`) |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_NAME` | `bcm_db` | PostgreSQL database name |
| `DB_USERNAME` | `postgres` | Database user |
| `DB_PASSWORD` | `postgres` | Database password |
| `DB_QUERY_PARAMS` | *(empty)* | Optional JDBC parameters (e.g. `?sslmode=require`) |
| `DB_URL` | *(composite)* | Overrides the full JDBC URL when set |

> [!IMPORTANT]
> To connect the backend to **Supabase** over IPv4 networks, use the connection pooler (`aws-0-[region].pooler.supabase.com`, port `6543` for transaction mode or `5432` for session mode) with `DB_QUERY_PARAMS=?sslmode=require`.

## REST API

Summary of resources exposed under `/api/v1`:

| Resource | Main Endpoints | Auth |
| :--- | :--- | :---: |
| **Authentication** | `POST /auth/register`, `POST /auth/login` | Public |
| **Users** | `GET /users/me`, `GET/PUT/DELETE /users/{id}` | Bearer JWT |
| **Teams** | `GET/POST /teams`, `GET/PUT/DELETE /teams/{id}` | Bearer JWT |
| **Players** | `GET/POST /players` (`?teamId=`), `GET/PUT/DELETE /players/{id}` | Bearer JWT |
| **Games** | `GET/POST /games` (`?teamId=&status=`), `GET/PUT/DELETE /games/{id}` | Bearer JWT |
| **Player Stats** | `GET/POST /player-stats` (`?gameId=&playerId=`), `GET/PUT/DELETE /player-stats/{id}` | Bearer JWT |

## Testing

**Mobile App (Jest):**

```bash
npm run app:test
```

**Backend API (JUnit 5 / Mockito / WebMvcTest):**

```bash
# Linux / macOS
cd services && ./mvnw test

# Windows PowerShell
cd services; .\mvnw.cmd test
```

## CI & Versioning

The [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) workflow uses path filtering (`dorny/paths-filter`) to validate only modified components:

- **`app/**`:** Node 22, `npm ci`, and `npm test -- --ci`.
- **`services/**`:** Temurin JDK 21 and `./mvnw test`.

Component releases are tagged independently using `app-vX.Y.Z`, `services-vX.Y.Z`, and `uis-vX.Y.Z`.

## Technical Documentation

- [Architecture & ADRs](./services/docs/architecture.md)
- [Full API Reference](./services/docs/api_reference.md)
- [Data Models & Flyway Migrations](./services/docs/data_models.md)
- [Operational Runbook](./services/docs/runbook.md)
- [Onboarding Guide](./services/docs/onboarding.md)
