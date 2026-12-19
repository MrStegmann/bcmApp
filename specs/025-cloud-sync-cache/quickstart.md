# Quickstart Validation Guide: Sincronización en la Nube y Caché Local

**Feature Branch**: `025-cloud-sync-cache`  
**Date**: 2026-12-19

## Prerequisites

- Docker Desktop running (for PostgreSQL + Testcontainers in `services/`).
- Java 21 + Maven (`services/`).
- Node.js + npm (`app/`).
- Running backend API accessible via `EXPO_PUBLIC_API_URI` in `app/`.

## 1. Backend Verification (`services/`)

Start backing services and run the test suite (includes Flyway `V7`, version conflict `409` checks, and `GET /api/v1/sync/snapshot`):

```powershell
# From services/
docker compose up -d
./mvnw test
```

Verify the snapshot endpoint manually with a valid JWT token:

```powershell
# 1. Health probe (must return 200 UP)
Invoke-RestMethod -Uri "http://localhost:8080/actuator/health"

# 2. Snapshot (replace <TOKEN> with login JWT)
Invoke-RestMethod -Uri "http://localhost:8080/api/v1/sync/snapshot" -Headers @{ Authorization = "Bearer <TOKEN>" }
```

Expected:
- `serverTime`, `teams`, `players`, `games`, `playerStats` returned with `version >= 1` and `updatedAt`/`updated_at`.
- Calling `PUT /api/v1/teams/{id}?expectedVersion=999` returns HTTP `409 Conflict` with RFC 7807 `ProblemDetail`.

## 2. Mobile App Verification (`app/`)

Run TypeScript check and Jest TDD suite (covers `sync_queue` coalescing, write-through/offline fallback, reachability transitions, post-login gate, `SyncDecisionModal` double confirmation, `SyncStatusBanner`, and multi-account isolation):

```powershell
# From app/
npx tsc --noEmit
npm test
```

## 3. End-to-End Scenarios Checklist

1. **Online write-through (US1 / SC-001)**
   - Log in with backend running and network enabled.
   - Create a team, player, and game.
   - Verify rows exist on backend (`GET /api/v1/sync/snapshot`) and `sync_queue` in SQLite has `0` rows.

2. **Offline write fallback & status banner (US1 / FR-015 / SC-002)**
   - Disable network (or stop backend container while keeping Wi-Fi on).
   - Verify `SyncStatusBanner` appears subtly showing offline/unreachable state.
   - Create/edit a team or game. Verify change persists locally in SQLite and `sync_queue` count increases.

3. **Auto-sync on reconnect within active session (US3 / SC-005)**
   - Restore network / restart backend container without closing the app.
   - Within 10 seconds, verify `SyncStatusBanner` transitions to `"Sincronizando cambios..."` and then clears.
   - Verify `sync_queue` has `0` rows and backend snapshot contains the changes.

4. **Post-login clean path (US2 / SC-003)**
   - With `sync_queue` empty, log out and log back in.
   - Verify no modal appears and app loads cloud data into read-only cache.

5. **Post-login pending decision + double confirmation (US2 / SC-004)**
   - Go offline, modify a team, then force-close the app.
   - Restore backend, relaunch app and log in.
   - Verify blocking `SyncDecisionModal` appears with **Sincronizar datos locales** and **Descartar datos locales**.
   - Tap either option → verify confirmation screen explains consequences and **Volver atrás** returns cleanly without modifying data.
   - Confirm **Sincronizar** → verify cloud updated and local cache clean.
   - Repeat with **Descartar** → verify pending changes deleted and local cache refreshed from cloud.

6. **Active-session conflict pause (US3 / Clarification #1)**
   - Edit a team offline (`base_version = 1`).
   - Update the same team directly on the backend (so server `version = 2`).
   - Reconnect in the active session → verify auto-sync pauses the conflict (does not silently overwrite) and opens `SyncDecisionModal`.

7. **Multi-account isolation (FR-014)**
   - Create offline pending change as User A and log out.
   - Log in as User B → verify no modal for User A's data appears and User B's cloud data loads cleanly.
   - Log back in as User A → verify User A's pending change is still detected.

## Reference Documents
- [data-model.md](./data-model.md)
- [contracts/sync-api-contract.md](./contracts/sync-api-contract.md)
- [contracts/local-sync-ui-contract.md](./contracts/local-sync-ui-contract.md)
