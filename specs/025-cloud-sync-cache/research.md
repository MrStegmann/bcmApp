# Research Findings: Sincronización en la Nube y Caché Local

**Feature Branch**: `025-cloud-sync-cache`  
**Date**: 2026-12-19  
**Scope**: Cross-cutting (`app/` React Native/Expo + `services/` Spring Boot 3)

## 1. Existing Architecture Assessment

### Mobile App (`app/`)
- **Persistence**: `expo-sqlite` + `drizzle-orm` (`app/src/db/schema.ts`, `app/src/db/index.ts`). Tables: `teams`, `players`, `games`, `player_stats`, `notifications`, `notification_settings`, `match_cache`, `auth_sessions`.
- **State**: Zustand stores (`ClubStore.ts`, `PlayerStore.ts`, `GameStore.ts`) currently read/write **exclusively** against local SQLite with zero remote API calls.
- **Auth**: `useAuthStore` (`app/src/features/auth/store/useAuthStore.ts`) authenticates against `${env.API_URI}/auth/login`, stores JWT + user metadata (`userId`, `username`, `userStatus`, `userCreatedAt`) in `auth_sessions`.
- **Network Stack**: No Axios or `@react-native-community/netinfo` installed in `app/package.json`. Existing HTTP client pattern in `authService.ts` uses native `fetch` with `AbortController` and explicit timeout (`10000ms`).
- **UI**: NativeWind v4 (`className`), Tailwind design tokens in `tailwind.config.js`, reusable modals in `app/src/framework/` (`DeleteModal.tsx`, `ModalInfo.tsx`).

### Backend API (`services/`)
- **Architecture**: Hexagonal (Ports & Adapters) with Java 21, Spring Boot 3, PostgreSQL, Flyway (`V1`–`V6`), JPA (`ddl-auto: none`), MapStruct, Springdoc OpenAPI.
- **Existing Endpoints**:
  - `GET/POST /api/v1/teams`, `GET/PUT/DELETE /api/v1/teams/{id}` (also `/teams`)
  - `GET/POST /api/v1/players`, `GET/PUT/DELETE /api/v1/players/{id}` (also `/players`)
  - `GET/POST /api/v1/games`, `GET/PUT/DELETE /api/v1/games/{id}` (also `/api/games`, `/games`)
  - `GET/POST /api/v1/player-stats`, `GET/PUT/DELETE /api/v1/player-stats/{id}` (also `/api/player-stats`, `/player-stats`)
  - `GET /actuator/health` (exposed for reachability checks)
- **Critical Gap**: None of `teams`, `players`, `games`, or `player_stats` currently have `version` or `updated_at` columns in PostgreSQL or in the domain/DTO models. Therefore, the backend cannot yet reliably detect whether a record changed in the cloud between offline editing and reconnect/login.
- **DTO Casing Quirk**: `TeamResponse` and `PlayerResponse` serialize in camelCase, while `GameResponse` and `PlayerStatsResponse` serialize in snake_case (`@JsonProperty`). The mobile remote API client must normalize both shapes cleanly.

---

## 2. Technical Decisions

### Decision 1: Optimistic Version Tracking on Backend (`version` + `updated_at`)
- **Decision**: Add `version BIGINT NOT NULL DEFAULT 1` and `updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP` to `teams`, `players`, `games`, and `player_stats` via a new immutable Flyway migration (`V7__add_sync_version_columns.sql`). Expose `version` and `updatedAt`/`updated_at` in domain models, persistence entities, and web DTOs. Support optional `expectedVersion` (or HTTP `If-Match` / `forceOverwrite` flag) on `PUT` updates and a lightweight batch snapshot endpoint (`GET /api/v1/sync/snapshot`) or per-resource fetches so the client can detect version conflicts.
- **Rationale**: Pure client-side timestamps are vulnerable to clock skew across mobile devices. Server-assigned monotonic `version` (incremented on every update, managed cleanly in the domain/application/JPA layer) provides deterministic conflict detection (`local.baseVersion !== cloud.version`).
- **Alternatives considered**:
  - *Comparing `updated_at` timestamps only*: Rejected due to device clock skew and sub-millisecond equality issues.
  - *Full content diffing on every field*: Rejected because it is fragile, verbose, and fails to catch delete/re-edit ABA scenarios.

### Decision 2: Client-Side Write-Through + Offline Pending Queue (Outbox Pattern)
- **Decision**: Introduce a new feature module `app/src/features/cloud-sync/` following the Feature-Based Architecture (`constitution.app.md`). Persist offline mutations in a dedicated SQLite table `sync_queue` (outbox) scoped by `user_id`, and add `cloud_id`, `version`, and `synced_at` metadata columns to the cached local tables (`teams`, `players`, `games`, `player_stats`).
  - **When online & backend reachable**: Send writes (`POST`/`PUT`/`DELETE`) directly to the backend REST API first. On `2xx`, update the local cache table with the confirmed server response (`cloud_id`, `version`, `synced_at`) without inserting anything into `sync_queue`.
  - **When offline or backend unreachable**: Apply the mutation optimistically to the local cache table (so the user sees their change immediately) and enqueue/coalesce the operation in `sync_queue` keyed by `(user_id, entity_type, local_id)`.
- **Rationale**: Directly satisfies FR-001, FR-002, FR-003, FR-014, and the edge case of multiple offline edits on the same record (coalescing: e.g., `CREATE` + `UPDATE` → single `CREATE` with latest payload; `CREATE` + `DELETE` → removed from queue; `UPDATE` + `UPDATE` → single `UPDATE` with latest payload and original `baseVersion`; `UPDATE` + `DELETE` → `DELETE`).
- **Alternatives considered**:
  - *Dirty flags on each table only*: Rejected because it cannot cleanly track `DELETE` operations (deleted rows disappear), cannot easily associate ownership by `user_id` for cross-account safety, and complicates partial-failure retries.

### Decision 3: Local-to-Cloud ID Mapping for Offline-Created Entities
- **Decision**: Keep SQLite `id` as the local primary key so existing UI navigation and foreign keys remain intact, while adding `cloud_id INTEGER NULL UNIQUE` (or `server_id`) to `teams`, `players`, `games`, and `player_stats`.
  - On online `CREATE`, persist the server-returned `id` in `cloud_id` and store the confirmed record in local cache.
  - On offline `CREATE`, leave `cloud_id = NULL`. When syncing, process entities in topological dependency order: `team` → `player` / `game` → `player_stat`. After creating a parent on the server, record its `cloud_id` and substitute parent `teamId`/`gameId`/`playerId` in dependent queued payloads before sending them.
- **Rationale**: Eliminates foreign key breakage when creating a team and immediately adding players/games offline.
- **Alternatives considered**:
  - *Replacing all integer PKs with client-generated UUIDs*: Rejected as a massive breaking rewrite of both `app/` (`useDB`, `match_cache`, navigation params) and `services/` (`BIGSERIAL` PKs across V2–V5).

### Decision 4: Connectivity & Backend Reachability Detection
- **Decision**: Create a `reachabilityService` in `app/src/features/cloud-sync/services/reachabilityService.ts` that combines:
  1. Effective backend probe: `GET ${env.API_URI}/actuator/health` with a short timeout (e.g., `4000ms`), distinguishing:
     - `offline` (network failure / DNS / `TypeError` when no connectivity)
     - `unreachable` (timeout, HTTP `5xx`, or connection refused)
     - `online` (HTTP `200` with service healthy)
  2. Foreground/background listener via React Native `AppState` and a lightweight periodic retry loop (e.g., every `5s` while `sync_queue` is non-empty and state is not `online`) so automatic sync triggers within `< 10s` (SC-005).
  3. Immediate failure classification on any CRUD API call: if a write fails due to network/timeout/`5xx`, immediately transition status to `offline`/`unreachable` and fall back to `sync_queue`.
- **Rationale**: Does not require adding native-linked dependencies to Expo if not yet installed, works reliably in Jest unit tests and Expo managed workflow, and directly fulfills the spec requirement that reachability must verify actual communication with the backend, not just the OS Wi-Fi/cellular indicator. (Optionally, `@react-native-community/netinfo` can be added as an optimization hint, but is not strictly required.)
- **Alternatives considered**:
  - *Relying only on OS network indicator*: Explicitly rejected by the spec assumptions because a device can have Wi-Fi while the backend is down.

### Decision 5: Post-Login Check & Conflict Resolution Modal
- **Decision**: Add a `syncGateStatus` state machine in `useSyncStore` (`idle` → `checking` → `clear` | `decision_required` | `syncing` | `error`).
  - Immediately after `useAuthStore` finishes login (or session restoration), before granting interactive access to `ClubManage`, run `checkPostLoginSync(userId)`.
  - If `sync_queue` has **0** pending items for `userId`: refresh read-only cache from cloud (if reachable) and set `syncGateStatus = "clear"` with **no modal** shown (SC-003).
  - If `sync_queue` has **>= 1** pending items for `userId`: compare each pending item's `baseVersion` against the current cloud snapshot (`GET /api/v1/sync/snapshot` or resource fetches), set `syncGateStatus = "decision_required"`, and present a blocking `SyncDecisionModal` with two options:
    1. **Sincronizar datos locales** → confirmation step explaining that local changes will be uploaded and overwrite the corresponding cloud versions → Confirmar / Volver atrás.
    2. **Descartar datos locales** → confirmation step explaining that unsynchronized local changes will be permanently deleted and replaced with cloud data → Confirmar / Volver atrás.
  - On **auto-sync during active session**: attempt to push pending items with `expectedVersion = baseVersion`. If the server returns `409 Conflict` (cloud version changed since `baseVersion`), **pause** the conflicting items (keep them in `sync_queue` marked `status = 'conflict'`), commit any non-conflicting accepted items individually (FR-010, FR-013), and open the same `SyncDecisionModal` for the conflicts (Clarification #1).
  - If the user confirms **Sincronizar** in the modal, resend with `forceOverwrite = true` so local changes prevail as specified in the Assumptions.
- **Rationale**: Satisfies all four clarifications from Session 2026-12-19, FR-004 through FR-013, and preserves a single reusable modal component for both post-login and active-session conflicts.

### Decision 6: Subtle Persistent Status Indicator
- **Decision**: Add a compact `SyncStatusBanner` component rendered at the top of `ClubManage` (inside the safe area, below or integrated with the header) showing non-blocking status:
  - `offline`: "Sin conexión — guardando en local"
  - `unreachable`: "Servidor inaccesible — guardando en local"
  - `pending`: "{N} cambio(s) pendiente(s) de sincronizar"
  - `syncing`: "Sincronizando cambios..."
  - Hidden when `online` and `pendingCount === 0` (clean state).
- **Rationale**: Satisfies FR-015 and Clarification #4 without disruptive popups or blocking user workflows during a live match.

### Decision 7: Multi-Account Isolation
- **Decision**: Every row in `sync_queue` MUST store `owner_user_id INTEGER NOT NULL`. Post-login checks, auto-sync, and discard actions strictly filter by `owner_user_id = currentUser.id`. On logout, pending items belonging to that user are NOT deleted from `sync_queue` so they remain recoverable on that user's next login, while the clean read-only cache can be refreshed on next user's login.
- **Rationale**: Satisfies FR-014 and the edge case for multiple accounts sharing one mobile device.

### Decision 8: Backend Sync Snapshot & Conflict Semantics
- **Decision**: Add one minimal new endpoint on the backend:
  - `GET /api/v1/sync/snapshot` — returns the authenticated user's full cloud dataset (`teams`, `players`, `games`, `player_stats`) with `version` and `updatedAt`/`updated_at`, plus a server timestamp. Reduces post-login comparison from 4+ sequential round-trips to a single fast request.
  - Enhance existing `PUT /api/v1/{resource}/{id}` endpoints to accept optional `expectedVersion` (via query param `?expectedVersion=<n>` or header `If-Match`) and return `409 Conflict` (RFC 7807 `ProblemDetail`) when the current server version differs from `expectedVersion` and `forceOverwrite` is not requested.
  - Preserve full backwards compatibility when `expectedVersion` is omitted.
- **Rationale**: Adheres to `constitution.services.md` (Hexagonal Architecture, OpenAPI docs, RFC 7807 ProblemDetail, Flyway migrations, zero breaking changes to existing specs `019`–`024`).

### Decision 9: Live Match (`match_cache`) Scope
- **Decision**: `match_cache` remains local-only transient recovery state during an in-progress match; committed `games` scores and `player_stats` mutations (when saving quarter scores, direct results, or finishing a match) go through the write-through + `sync_queue` layer like all other domain entities.
- **Rationale**: Avoids hammering the cloud API on every clock tick or live button tap while ensuring all finalized match results and stats follow the cloud-first contract.
