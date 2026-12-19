# Implementation Plan: Sincronización en la Nube y Caché Local

**Branch**: `025-cloud-sync-cache` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/025-cloud-sync-cache/spec.md`

## Summary

Transform the mobile app's local SQLite database from primary storage into a **read-only synchronized cache** backed by a **user-scoped offline outbox (`sync_queue`)**, while making the Spring Boot REST API + PostgreSQL database the single source of truth. Add monotonic `version` and `updated_at` tracking on the backend (Flyway `V7`), a `GET /api/v1/sync/snapshot` endpoint, and optional optimistic concurrency (`expectedVersion` returning `409 Conflict`) on `PUT` updates. On the mobile app, introduce a `cloud-sync` feature module with write-through CRUD, backend reachability detection (`/actuator/health`), automatic background sync on reconnect with conflict pause, a blocking post-login/conflict `SyncDecisionModal` with mandatory two-step confirmation explaining consequences, and a subtle persistent `SyncStatusBanner`.

## Technical Context

**Language/Version**:
- `app/`: TypeScript (strict mode), React Native `0.86.3`, Expo `~57.0.31`, React `19.2.3`
- `services/`: Java 21, Spring Boot 3.x

**Primary Dependencies**:
- `app/`: `drizzle-orm` `^0.45.3`, `expo-sqlite` `~57.0.4`, `zustand` `^5.0.8`, `nativewind` `^4.2.1`, native `fetch` with `AbortController`
- `services/`: Spring Web MVC, Spring Data JPA / Hibernate, Flyway, PostgreSQL driver, MapStruct, Spring Security (stateless JWT), Springdoc OpenAPI 2.x, Spring Boot Actuator

**Storage**:
- Cloud (Source of Truth): PostgreSQL (Flyway migrations `V1`–`V7`)
- Local Mobile (Read-Only Cache + Outbox): SQLite via `expo-sqlite` + Drizzle ORM (`teams`, `players`, `games`, `player_stats` with sync metadata + new `sync_queue` table)

**Testing**:
- `app/`: Jest `^29.7.0` + React Native Testing Library (TDD Red-Green-Refactor)
- `services/`: JUnit 5 + Mockito (unit), `@WebMvcTest` / `@DataJpaTest` + Testcontainers PostgreSQL (integration)

**Target Platform**:
- `app/`: iOS & Android (Expo managed workflow)
- `services/`: Linux/Docker JVM container

**Project Type**: Cross-cutting monorepo feature (`app/` mobile client + `services/` backend REST API)

**Performance Goals**:
- Post-login snapshot comparison in a single HTTP round-trip (`GET /api/v1/sync/snapshot`)
- Auto-sync initiation within `< 10s` after connectivity & backend reachability recover (SC-005)
- Reachability probe timeout: `4000ms`

**Constraints**:
- Strict backward compatibility with existing backend endpoints (`019`–`024`) when `expectedVersion` is omitted
- Multi-account safety on shared mobile devices (`owner_user_id` scoping in `sync_queue`)
- No blocking popups during active-session offline work or background auto-sync (except on `409` conflict or post-login gate)
- Live match `match_cache` remains local transient state; committed `games` and `player_stats` writes use cloud sync

**Scale/Scope**:
- 4 synchronizable domain entities (`teams`, `players`, `games`, `player_stats`)
- 1 new backend migration (`V7`), 1 new backend endpoint (`GET /api/v1/sync/snapshot`), optional optimistic concurrency on 4 `PUT` endpoints
- 1 new mobile feature module (`app/src/features/cloud-sync/`) + updates to `app/src/db/`, `app/src/store/`, `app/App.tsx`, and `app/src/page/ClubManage.tsx`

## Constitution Check

*GATE: Evaluated against both `constitution.app.md` and `constitution.services.md` (cross-cutting spec).*

### Mobile App (`constitution.app.md`)
- **I. TDD First (Jest)**: PASS — Plan requires Jest unit/component tests written before implementation for `sync_queue` repository, coalescing rules, `reachabilityService`, `remoteApiClient`, `useSyncStore`, `SyncDecisionModal`, `SyncStatusBanner`, and store write-through integration.
- **II. Feature-Based Architecture**: PASS — All new sync logic, schema, services, store, hooks, and UI components are encapsulated in `app/src/features/cloud-sync/` with an explicit `index.ts` barrel export.
- **III. Type-Safe Local Persistence (Drizzle ORM + expo-sqlite)**: PASS — `sync_queue` and added metadata columns use Drizzle typed schemas (`$inferSelect`, `$inferInsert`) with explicit FK and WAL pragmas preserved.
- **IV. Predictable State Management (Zustand)**: PASS — Dedicated `useSyncStore` handles sync/gate/reachability state cleanly with immutable transitions and isolated testability.
- **V. Utility-First Mobile Styling (NativeWind)**: PASS — `SyncDecisionModal` and `SyncStatusBanner` use NativeWind `className` utilities and existing `tailwind.config.js` tokens (no `StyleSheet.create`).
- **VI. Strict TypeScript**: PASS — Zero `any` in new modules; explicit normalized DTO types and strict null checks.

### Backend API (`constitution.services.md`)
- **I. Hexagonal Architecture**: PASS — `version` and `updatedAt` are pure Java fields in domain models; JPA annotations stay strictly inside `infrastructure/adapter/out/persistence/`; MapStruct handles all conversions.
- **II. API Design & OpenAPI**: PASS — `GET /api/v1/sync/snapshot` and `expectedVersion` / `409 Conflict` RFC 7807 `ProblemDetail` responses documented with Springdoc OpenAPI annotations and validated with `jakarta.validation`.
- **III. Data Persistence & Flyway**: PASS — Schema evolution via immutable `V7__add_sync_version_columns.sql`; `ddl-auto: none` preserved.
- **IV. Stateless Security & JWT**: PASS — `/api/v1/sync/snapshot` protected by existing JWT filter chain; no server-side session state introduced.
- **V. Automated Testing**: PASS — Unit tests (JUnit 5 + Mockito) for snapshot & version conflict use cases, plus `@WebMvcTest` and PostgreSQL integration tests for `V7` and `409` handling.

**Post-Phase 1 Re-Check**: All gates PASS with zero violations.

## Project Structure

### Documentation (this feature)

```text
specs/025-cloud-sync-cache/
├── spec.md                              # Feature specification (with clarifications)
├── plan.md                              # This file (/speckit-plan output)
├── research.md                          # Phase 0 technical decisions
├── data-model.md                        # Phase 1 DB & state machine design
├── quickstart.md                        # Phase 1 validation guide
└── contracts/
    ├── sync-api-contract.md             # Backend REST & versioning contract
    └── local-sync-ui-contract.md        # Mobile modal, banner & store contract
```

### Source Code (affected repository paths)

```text
services/src/main/
├── resources/db/migration/
│   └── V7__add_sync_version_columns.sql           # Add version + updated_at to 4 tables
└── java/com/basketapp/bcmserver/
    ├── domain/
    │   ├── model/                                 # Add version, updatedAt to Team/Player/Game/PlayerStats
    │   └── exception/SyncConflictException.java   # Domain exception for 409 version mismatch
    ├── application/
    │   ├── port/in/GetSyncSnapshotUseCase.java    # New inbound port for snapshot
    │   ├── port/in/Update*Command.java            # Optional expectedVersion field
    │   └── service/
    │       ├── SyncSnapshotService.java           # Orchestrates snapshot read
    │       └── Update*Service.java                # Optimistic version check & increment
    └── infrastructure/adapter/
        ├── in/web/
        │   ├── SyncController.java                # GET /api/v1/sync/snapshot
        │   ├── *Controller.java                   # Optional ?expectedVersion= param on PUT
        │   ├── dto/SyncSnapshotResponse.java      # Snapshot DTO
        │   ├── dto/*Response.java                 # Add version, updatedAt/updated_at
        │   ├── exception/GlobalExceptionHandler.java # Map SyncConflictException -> 409 ProblemDetail
        │   └── mapper/*WebMapper.java             # Map version & updatedAt
        └── out/persistence/
            ├── *JpaEntity.java                    # Map version & updated_at columns
            └── mapper/*PersistenceMapper.java     # Map version & updatedAt

app/src/
├── db/
│   ├── schema.ts                                  # Add cloudId, version, syncedAt; re-export sync_queue
│   └── index.ts                                   # CREATE TABLE sync_queue + ALTER TABLE migrations
├── store/
│   ├── ClubStore.ts                               # Write-through + offline fallback via cloud-sync
│   ├── PlayerStore.ts                             # Write-through + offline fallback via cloud-sync
│   └── GameStore.ts                               # Write-through + offline fallback via cloud-sync
├── page/
│   └── ClubManage.tsx                             # Render SyncStatusBanner + SyncDecisionModal
├── App.tsx                                        # Trigger post-login sync gate & lifecycle hook
└── features/cloud-sync/
    ├── index.ts                                   # Public barrel export
    ├── types.ts                                   # Reachability, queue, snapshot, normalized DTO types
    ├── db/
    │   ├── schema.ts                              # Drizzle sync_queue table definition
    │   └── syncQueueRepository.ts                 # Enqueue/coalesce, list by user, update status, remove
    ├── services/
    │   ├── reachabilityService.ts                 # /actuator/health probe + offline/unreachable classifier
    │   ├── remoteApiClient.ts                     # Fetch wrapper, JWT header, DTO case normalization
    │   └── cloudSyncService.ts                    # Push queue in dependency order, pull snapshot, discard
    ├── store/
    │   └── useSyncStore.ts                        # Zustand store for reachability, gate, counts, modal step
    ├── hooks/
    │   └── useCloudSyncLifecycle.ts               # AppState + periodic reconnect auto-sync loop
    ├── components/
    │   ├── SyncDecisionModal.tsx                  # Blocking modal with two-step confirmation + consequences
    │   └── SyncStatusBanner.tsx                   # Subtle persistent offline/pending/syncing banner
    └── __tests__/                                 # Co-located Jest TDD test suites
```

**Structure Decision**: Monorepo cross-cutting layout matching `constitution.app.md` (Feature-Based Architecture under `app/src/features/cloud-sync/`) and `constitution.services.md` (Hexagonal Architecture under `services/src/main/java/com/basketapp/bcmserver/`).

## Complexity Tracking

No constitution violations to justify. Every new component maps directly to an explicit requirement in `spec.md` and follows both sub-project constitutions cleanly.
