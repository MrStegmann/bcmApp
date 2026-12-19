# Tasks: Sincronización en la Nube y Caché Local

**Input**: Design documents from `specs/025-cloud-sync-cache/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/sync-api-contract.md](./contracts/sync-api-contract.md), [contracts/local-sync-ui-contract.md](./contracts/local-sync-ui-contract.md)

**Tests**: Included per project constitutions — `constitution.app.md` (Principle I: TDD First with Jest + React Native Testing Library) and `constitution.services.md` (Principle V: Automated Testing with JUnit 5 + Mockito + `@WebMvcTest`). Write tests FIRST and verify they FAIL before implementing production code.

**Organization**: Tasks are grouped by user story (`US1`–`US3`) to enable independent implementation, testing, and incremental delivery across `services/` (Spring Boot 3 + PostgreSQL) and `app/` (React Native/Expo + SQLite/Drizzle).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]`, `[US2]`, `[US3]`) — omitted in Setup, Foundational, and Polish phases
- All descriptions include exact repository-relative file paths

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the feature module skeleton, shared TypeScript contracts, and backend migration/exception files.

- [ ] T001 Create `app/src/features/cloud-sync/` directory structure (`db/`, `services/`, `store/`, `hooks/`, `components/`, `__tests__/`) and initial barrel export in `app/src/features/cloud-sync/index.ts`
- [ ] T002 [P] Define shared sync types (`ReachabilityStatus`, `SyncGateStatus`, `SyncModalStep`, `SyncEntityType`, `SyncOperation`, `SyncQueueEntry`, `SyncQueueStatus`, `SyncSnapshot`, normalized DTOs, and `SyncConflictError`) in `app/src/features/cloud-sync/types.ts`
- [ ] T003 [P] Create immutable Flyway migration adding `version BIGINT NOT NULL DEFAULT 1` and `updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP` to `teams`, `players`, `games`, and `player_stats` in `services/src/main/resources/db/migration/V7__add_sync_version_columns.sql`
- [ ] T004 [P] Create domain exception for optimistic version mismatch (`expectedVersion`, `currentVersion`, `resourceType`, `resourceId`) in `services/src/main/java/com/basketapp/bcmserver/domain/exception/SyncConflictException.java`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Backend optimistic versioning + snapshot endpoint (`services/`) and mobile local cache metadata + `sync_queue` schema (`app/`). MUST be completed before any user story phase.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Backend Versioning & Snapshot Foundation (`services/`)

- [ ] T005 [P] Add pure Java `version` (`Long`) and `updatedAt` (`Instant`) fields, getters, and constructors to `Team`, `Player`, `Game`, and `PlayerStats` in `services/src/main/java/com/basketapp/bcmserver/domain/model/Team.java`, `services/src/main/java/com/basketapp/bcmserver/domain/model/Player.java`, `services/src/main/java/com/basketapp/bcmserver/domain/model/Game.java`, and `services/src/main/java/com/basketapp/bcmserver/domain/model/PlayerStats.java`
- [ ] T006 [P] Add `version` and `updated_at` JPA column mappings (with `@PrePersist`/`@PreUpdate` timestamp handling and version initialization) to `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/TeamJpaEntity.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/PlayerJpaEntity.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/GameJpaEntity.java`, and `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/PlayerStatsJpaEntity.java`
- [ ] T007 Update MapStruct persistence mappers for `version` and `updatedAt` in `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/mapper/TeamPersistenceMapper.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/mapper/PlayerPersistenceMapper.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/mapper/GamePersistenceMapper.java`, and `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/out/persistence/mapper/PlayerStatsPersistenceMapper.java`
- [ ] T008 [P] Add optional `Long expectedVersion` field to `UpdateTeamCommand`, `UpdatePlayerCommand`, `UpdateGameCommand`, and `UpdatePlayerStatsCommand` in `services/src/main/java/com/basketapp/bcmserver/application/port/in/UpdateTeamCommand.java`, `services/src/main/java/com/basketapp/bcmserver/application/port/in/UpdatePlayerCommand.java`, `services/src/main/java/com/basketapp/bcmserver/application/port/in/UpdateGameCommand.java`, and `services/src/main/java/com/basketapp/bcmserver/application/port/in/UpdatePlayerStatsCommand.java`
- [ ] T009 Implement optimistic version check (throw `SyncConflictException` when `expectedVersion != null && !expectedVersion.equals(current.version)`) and version increment (`current.version + 1`) on updates in `services/src/main/java/com/basketapp/bcmserver/application/service/TeamService.java`, `services/src/main/java/com/basketapp/bcmserver/application/service/PlayerService.java`, `services/src/main/java/com/basketapp/bcmserver/application/service/GameService.java`, and `services/src/main/java/com/basketapp/bcmserver/application/service/PlayerStatsService.java`
- [ ] T010 [P] Create inbound port `services/src/main/java/com/basketapp/bcmserver/application/port/in/GetSyncSnapshotUseCase.java` and orchestration service `services/src/main/java/com/basketapp/bcmserver/application/service/SyncSnapshotService.java` returning current `teams`, `players`, `games`, `playerStats`, and UTC `serverTime`
- [ ] T011 [P] Add `version` and `updatedAt` (`@JsonProperty("updated_at")` on Game/PlayerStats) to `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/dto/TeamResponse.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/dto/PlayerResponse.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/dto/GameResponse.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/dto/PlayerStatsResponse.java`, and create `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/dto/SyncSnapshotResponse.java`
- [ ] T012 Update web mappers for `version` and `updatedAt` in `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/mapper/TeamWebMapper.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/mapper/PlayerWebMapper.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/mapper/GameWebMapper.java`, and `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/mapper/PlayerStatsWebMapper.java`
- [ ] T013 [P] Handle `SyncConflictException` as HTTP `409 Conflict` RFC 7807 `ProblemDetail` (with `expectedVersion` and `currentVersion` properties) in `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/exception/GlobalExceptionHandler.java`
- [ ] T014 Add optional `@RequestParam(required = false) Long expectedVersion` (documented with Springdoc OpenAPI annotations) on `PUT` endpoints in `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/TeamController.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/PlayerController.java`, `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/GameController.java`, and `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/PlayerStatsController.java`
- [ ] T015 Create `GET /api/v1/sync/snapshot` controller (JWT-protected, OpenAPI-annotated) in `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/SyncController.java`
- [ ] T016 [P] Write unit tests for `SyncSnapshotService` and optimistic version conflict/increment rules in `services/src/test/java/com/basketapp/bcmserver/application/SyncSnapshotServiceTest.java`, `services/src/test/java/com/basketapp/bcmserver/application/TeamServiceTest.java`, `services/src/test/java/com/basketapp/bcmserver/application/PlayerServiceTest.java`, `services/src/test/java/com/basketapp/bcmserver/application/GameServiceTest.java`, and `services/src/test/java/com/basketapp/bcmserver/application/PlayerStatsServiceTest.java`
- [ ] T017 [P] Write `@WebMvcTest` tests for `GET /api/v1/sync/snapshot` (200 & 401) and `PUT ?expectedVersion=` `409 Conflict` `ProblemDetail` responses in `services/src/test/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/SyncControllerTest.java` and `services/src/test/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/TeamControllerTest.java`

### Mobile Local Schema & Core Sync Store Foundation (`app/`)

- [ ] T018 [P] Define Drizzle `sync_queue` table schema with unique composite index `(owner_user_id, entity_type, local_id)` and status index `(owner_user_id, status)` in `app/src/features/cloud-sync/db/schema.ts`
- [ ] T019 Add `cloudId` (`cloud_id`), `version`, and `syncedAt` (`synced_at`) columns to `teams`, `players`, `games`, and `player_stats` and re-export `syncQueue` in `app/src/db/schema.ts`
- [ ] T020 Update SQLite initialization in `app/src/db/index.ts` to create `sync_queue` table/indexes and run idempotent `ALTER TABLE` migrations adding `cloud_id`, `version`, and `synced_at` to `teams`, `players`, `games`, and `player_stats`
- [ ] T021 [P] Write Jest TDD tests for `syncQueueRepository` (CRUD, `owner_user_id` scoping, coalescing rules: `create+update`, `create+delete`, `update+update` preserving `base_version`, `update+delete`, rejecting edit after `delete`) in `app/src/features/cloud-sync/__tests__/db/syncQueueRepository.test.ts`
- [ ] T022 Implement `syncQueueRepository` with typed Drizzle queries and coalescing logic in `app/src/features/cloud-sync/db/syncQueueRepository.ts`

**Checkpoint**: Backend versioning/snapshot API and mobile local cache metadata + `sync_queue` outbox are ready. User story implementation can now begin.

---

## Phase 3: User Story 1 - Guardado Directo en la Nube con Respaldo Local (Priority: P1) 🎯 MVP

**Goal**: Authenticated writes go directly to the backend REST API when online and reachable (updating read-only local cache without creating `sync_queue` entries); when offline or backend is unreachable, changes persist locally in SQLite cache and `sync_queue` while a subtle, non-blocking `SyncStatusBanner` shows current status.

**Independent Test**: Perform team/player/game/stat creates, edits, and deletes while online+reachable (verify backend receives them and `sync_queue` stays empty) and while offline or with backend unreachable (verify `SyncStatusBanner` appears, changes persist locally, and `sync_queue` captures them).

### Tests for User Story 1 (TDD — Write FIRST, ensure FAIL)

- [ ] T023 [P] [US1] Write Jest tests for `reachabilityService` (`/actuator/health` `200` → `online`, network `TypeError` → `offline`, timeout/`5xx` → `unreachable`, failure classifier) in `app/src/features/cloud-sync/__tests__/services/reachabilityService.test.ts`
- [ ] T024 [P] [US1] Write Jest tests for `remoteApiClient` (JWT header injection, camelCase/snake_case DTO normalization for Teams/Players/Games/PlayerStats, `409 Conflict` parsing into `SyncConflictError`, idempotent `404` on `DELETE`, network error propagation) in `app/src/features/cloud-sync/__tests__/services/remoteApiClient.test.ts`
- [ ] T025 [P] [US1] Write Jest tests for write-through and offline/unreachable fallback in `cloudSyncService` (online write updates cache with `cloud_id`/`version`/`synced_at` and leaves `sync_queue` empty; offline/unreachable write stores locally and enqueues in `sync_queue`) in `app/src/features/cloud-sync/__tests__/services/cloudSyncService.writeThrough.test.ts`
- [ ] T026 [P] [US1] Write Jest component tests for `SyncStatusBanner` visibility and copy across `online` (hidden when 0 pending), `offline`, `unreachable`, `pending`, and `isAutoSyncing` states in `app/src/features/cloud-sync/__tests__/components/SyncStatusBanner.test.tsx`

### Implementation for User Story 1

- [ ] T027 [P] [US1] Implement `reachabilityService` with `4000ms` `AbortController` probe to `${env.API_URI}/actuator/health` and error classifier (`offline` vs `unreachable`) in `app/src/features/cloud-sync/services/reachabilityService.ts`
- [ ] T028 [P] [US1] Implement `remoteApiClient` with native `fetch` + `AbortController`, JWT Bearer auth, full CRUD for `teams`/`players`/`games`/`player-stats`, `GET /api/v1/sync/snapshot`, and camelCase normalization in `app/src/features/cloud-sync/services/remoteApiClient.ts`
- [ ] T029 [US1] Implement `useSyncStore` base Zustand state (`reachability`, `pendingCount`, `conflictCount`, `isAutoSyncing`, `lastSyncAt`, `lastError`, `refreshCounts`, `setReachability`) in `app/src/features/cloud-sync/store/useSyncStore.ts`
- [ ] T030 [US1] Implement write-through CRUD + read-only cache refresh + offline/unreachable `sync_queue` fallback in `app/src/features/cloud-sync/services/cloudSyncService.ts` (depends on T022, T027, T028, T029)
- [ ] T031 [US1] Integrate `cloudSyncService` write-through and cache fallback into `app/src/store/ClubStore.ts` (preserving public store method signatures)
- [ ] T032 [P] [US1] Integrate `cloudSyncService` write-through and cache fallback into `app/src/store/PlayerStore.ts` (preserving public store method signatures)
- [ ] T033 [P] [US1] Integrate `cloudSyncService` write-through and cache fallback into `app/src/store/GameStore.ts` (including committed `games`, quarter scores, and `player_stats` writes while keeping `match_cache` local-only)
- [ ] T034 [US1] Build NativeWind `SyncStatusBanner` component in `app/src/features/cloud-sync/components/SyncStatusBanner.tsx` and render it non-blockingly at the top of `app/src/page/ClubManage.tsx`

**Checkpoint**: User Story 1 (MVP) is independently functional — online writes persist directly to the cloud with clean cache, offline/unreachable writes queue safely locally, and `SyncStatusBanner` reflects live status.

---

## Phase 4: User Story 2 - Detección y Decisión Post-Login ante Datos Locales No Sincronizados (Priority: P1)

**Goal**: After login, check user-scoped `sync_queue` entries against cloud versions via `GET /api/v1/sync/snapshot`. Clean cache enters normally without any modal. Pending unsynchronized data blocks access with `SyncDecisionModal` requiring a two-step confirmation explaining consequences for either **Sincronizar datos locales** or **Descartar datos locales**, with full multi-account isolation (`owner_user_id`).

**Independent Test**: Log in with empty `sync_queue` (no modal, cloud data loads); log in with pending local edits (blocking modal appears, both options show consequence confirmation step, "Volver atrás" preserves data untouched, confirming Sync pushes in dependency order and clears accepted items, confirming Discard removes pending entries and refreshes cache from cloud); switch accounts to verify User A's pending changes are never visible to User B.

### Tests for User Story 2 (TDD — Write FIRST, ensure FAIL)

- [ ] T035 [P] [US2] Write Jest tests for `checkPostLoginSync`, `confirmSyncLocal` (topological order `team`→`player`/`game`→`player_stat`, `cloud_id` substitution, `forceOverwrite` omitting `expectedVersion`, individual commit on partial failure), `confirmDiscardLocal`, and multi-account `owner_user_id` isolation in `app/src/features/cloud-sync/__tests__/services/cloudSyncService.postLogin.test.ts`
- [ ] T036 [P] [US2] Write Jest tests for `useSyncStore` gate state machine (`idle`→`checking`→`clear`|`decision_required`→`syncing`|`discarding`→`clear`|`error` and `modalStep` transitions) in `app/src/features/cloud-sync/__tests__/store/useSyncStore.test.ts`
- [ ] T037 [P] [US2] Write Jest component tests for `SyncDecisionModal` (blocking `onRequestClose` no-op, initial choice, mandatory `confirm_sync` consequences copy, mandatory `confirm_discard` consequences copy, "Volver atrás" without mutation, partial failure retry banner) in `app/src/features/cloud-sync/__tests__/components/SyncDecisionModal.test.tsx`

### Implementation for User Story 2

- [ ] T038 [US2] Implement `checkPostLoginSync(userId)`, `pushQueueItems` (topological dependency order + `cloud_id` mapping + per-item confirmation + partial failure retention), `confirmSyncLocal(userId)`, and `confirmDiscardLocal(userId)` in `app/src/features/cloud-sync/services/cloudSyncService.ts`
- [ ] T039 [US2] Extend `useSyncStore` with `gateStatus`, `modalStep`, `checkPostLogin(userId)`, `openDecisionModal()`, `setModalStep(step)`, `confirmSyncLocal()`, and `confirmDiscardLocal()` in `app/src/features/cloud-sync/store/useSyncStore.ts`
- [ ] T040 [US2] Build blocking NativeWind `SyncDecisionModal` with two-step confirmation (`choose`, `confirm_sync`, `confirm_discard`), explicit consequence copy (FR-007, FR-008), back/cancel navigation (FR-009), and partial-failure error state in `app/src/features/cloud-sync/components/SyncDecisionModal.tsx`
- [ ] T041 [US2] Ensure logout in `app/src/features/auth/store/useAuthStore.ts` preserves `sync_queue` rows scoped to `owner_user_id` and resets transient `useSyncStore` gate state without discarding pending offline work
- [ ] T042 [US2] Wire post-login `checkPostLogin(user.id)` check into `app/App.tsx` (after auth login/session restoration succeeds) and render `SyncDecisionModal` in `app/src/page/ClubManage.tsx` (and/or root gate in `app/App.tsx` so access is blocked until `gateStatus === "clear"`)
- [ ] T043 [P] [US2] Add Jest integration test verifying `App.tsx` gates navigation on `SyncDecisionModal` when pending rows exist and proceeds silently when cache is clean in `app/src/features/cloud-sync/__tests__/integration/postLoginGate.test.tsx`
- [ ] T044 [P] [US2] Update `app/src/__tests__/store/ClubStore.test.ts`, `app/src/__tests__/store/PlayerStore.test.ts`, and `app/src/__tests__/store/GameStore.test.ts` to verify existing store tests pass with mocked cloud-sync adapter

**Checkpoint**: User Stories 1 and 2 are both independently functional and verified — post-login detection, double confirmation with explicit consequences, partial failure handling, and multi-account isolation are complete.

---

## Phase 5: User Story 3 - Sincronización Automática al Recuperar Conexión en la Sesión Activa (Priority: P2)

**Goal**: When connectivity and backend reachability recover during an active session before closing the app, automatically sync pending `sync_queue` entries in the background (within `< 10s`) without blocking the UI; if a `409 Conflict` is returned, pause the conflicting items (committing non-conflicting accepted items individually) and open `SyncDecisionModal`.

**Independent Test**: Make changes while offline or backend-down, restore connectivity/backend without closing the app, verify auto-sync starts within 10 seconds and clears `sync_queue`. Repeat after modifying the same record on the backend so `version` advances, and verify auto-sync pauses the conflicting item and triggers `SyncDecisionModal` instead of silently overwriting.

### Tests for User Story 3 (TDD — Write FIRST, ensure FAIL)

- [ ] T045 [P] [US3] Write Jest tests for `autoSyncPending` (sends `expectedVersion = baseVersion`, commits accepted non-conflicting entries individually, marks `409 Conflict` entries as `status = 'conflict'` and pauses them, keeps failed network/`5xx` items pending without data loss) in `app/src/features/cloud-sync/__tests__/services/cloudSyncService.autoSync.test.ts`
- [ ] T046 [P] [US3] Write Jest hook tests for `useCloudSyncLifecycle` (`AppState` foreground transition triggers reachability check + auto-sync, periodic `5s` retry while `pendingCount > 0`, stops polling when queue empty or unauthenticated, pauses on `conflictCount > 0`) in `app/src/features/cloud-sync/__tests__/hooks/useCloudSyncLifecycle.test.ts`

### Implementation for User Story 3

- [ ] T047 [US3] Implement `autoSyncPending(userId)` in `app/src/features/cloud-sync/services/cloudSyncService.ts` passing `expectedVersion`, committing accepted items individually, marking `409` responses as `conflict`, and retaining network-failed items intact
- [ ] T048 [US3] Add `runAutoSync(userId)` action to `app/src/features/cloud-sync/store/useSyncStore.ts` that toggles `isAutoSyncing` (without blocking the UI) and transitions `gateStatus` to `decision_required` when conflicts are detected
- [ ] T049 [US3] Implement `useCloudSyncLifecycle` hook combining `AppState` listener and `5s` periodic reachability probe/auto-sync loop (meeting `< 10s` SC-005 target) in `app/src/features/cloud-sync/hooks/useCloudSyncLifecycle.ts`
- [ ] T050 [US3] Wire `useCloudSyncLifecycle` into `app/App.tsx` for active authenticated sessions
- [ ] T051 [P] [US3] Add Jest test covering conflict-pause flow during active session (non-conflicting item synced + conflicting item opens `SyncDecisionModal`) in `app/src/features/cloud-sync/__tests__/integration/autoSyncConflict.test.tsx`

**Checkpoint**: All three user stories (US1, US2, US3) are independently functional and complete.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final exports, contract verification, full test runs, and quickstart validation across both sub-projects.

- [ ] T052 [P] Complete public barrel exports (`types`, `syncQueueRepository`, `reachabilityService`, `remoteApiClient`, `cloudSyncService`, `useSyncStore`, `useCloudSyncLifecycle`, `SyncDecisionModal`, `SyncStatusBanner`) in `app/src/features/cloud-sync/index.ts`
- [ ] T053 [P] Verify OpenAPI schema docs and RFC 7807 `409 Conflict` annotations in `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/SyncController.java` and `services/src/main/java/com/basketapp/bcmserver/infrastructure/adapter/in/web/exception/GlobalExceptionHandler.java`
- [ ] T054 Run full backend Maven test suite (`./mvnw test` from `services/`) and verify all Flyway `V7`, snapshot, and optimistic concurrency tests pass
- [ ] T055 Run mobile TypeScript check (`npx tsc --noEmit`) and full Jest test suite (`npm test`) from `app/` and fix any strict TS or regression issues
- [ ] T056 Run quickstart end-to-end validation scenarios documented in `specs/025-cloud-sync-cache/quickstart.md` (online write-through, offline fallback + banner, reconnect auto-sync `< 10s`, clean post-login, post-login decision + double confirmation, active-session `409` conflict pause, and multi-account isolation)
- [ ] T057 [P] Update feature documentation / comments if any implementation detail diverged from `specs/025-cloud-sync-cache/contracts/sync-api-contract.md` or `specs/025-cloud-sync-cache/contracts/local-sync-ui-contract.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — can start immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 — **BLOCKS** all user stories. Backend (`T005`–`T017`) and Mobile DB (`T018`–`T022`) can run in parallel.
- **Phase 3 (US1 — P1 MVP)**: Depends on Phase 2 completion.
- **Phase 4 (US2 — P1)**: Depends on Phase 2 and reuses `cloudSyncService`, `remoteApiClient`, `useSyncStore` from US1 (`T028`–`T030`).
- **Phase 5 (US3 — P2)**: Depends on Phase 2 and reuses `cloudSyncService`, `useSyncStore`, `SyncDecisionModal` from US1/US2.
- **Phase 6 (Polish)**: Depends on completion of all desired user stories.

### Within Each User Story

1. Write tests FIRST (TDD Red) — verify they fail.
2. Implement services/stores before UI components and page/app integrations.
3. Verify tests pass (Green) and refactor before moving to the next phase.

### Parallel Opportunities

- **Phase 1**: `T002`, `T003`, `T004` in parallel.
- **Phase 2**:
  - Backend models/entities/commands/DTOs: `T005`, `T006`, `T008`, `T010`, `T011`, `T013` in parallel.
  - Backend tests: `T016`, `T017` in parallel once implementation tasks complete.
  - Mobile DB schema (`T018`) and repository tests (`T021`) in parallel with backend tasks!
- **Phase 3 (US1)**:
  - All test files (`T023`, `T024`, `T025`, `T026`) in parallel.
  - `reachabilityService` (`T027`) and `remoteApiClient` (`T028`) in parallel.
  - `PlayerStore` (`T032`) and `GameStore` (`T033`) in parallel once `cloudSyncService` (`T030`) is ready.
- **Phase 4 (US2)**:
  - All test files (`T035`, `T036`, `T037`) in parallel.
  - Integration/regression tests (`T043`, `T044`) in parallel after wiring.
- **Phase 5 (US3)**:
  - Test files (`T045`, `T046`) in parallel.
- **Phase 6**:
  - `T052`, `T053`, `T057` in parallel; `T054` (`services/`) and `T055` (`app/`) can run in parallel.

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + User Story 1)

1. Complete **Phase 1 (Setup)** and **Phase 2 (Foundational)** (`V7` migration, snapshot endpoint, optional `expectedVersion`, mobile `sync_queue` schema & repository).
2. Complete **Phase 3 (User Story 1)** — write-through cloud persistence, offline/unreachable fallback, and `SyncStatusBanner`.
3. **STOP and VALIDATE**: Confirm online writes hit backend with 0 `sync_queue` rows and offline/unreachable writes queue safely locally.

### Incremental Delivery

1. **MVP**: Setup + Foundational + US1 (cloud source of truth + offline safety net + status banner).
2. **Release 2**: Add US2 (post-login version comparison + blocking `SyncDecisionModal` with double confirmation + multi-account isolation).
3. **Release 3**: Add US3 (automatic background sync on reconnect `< 10s` + `409` conflict pause).
4. **Final**: Run Phase 6 polish and full quickstart validation across `services/` and `app/`.
