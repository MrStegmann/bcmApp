# API Contract: Cloud Sync & Optimistic Versioning

**Feature Branch**: `025-cloud-sync-cache`  
**Date**: 2026-12-19  
**Base URL**: `${env.API_URI}`  
**Auth**: Stateless JWT Bearer token (`Authorization: Bearer <token>`) required on all endpoints except `/actuator/health`.

## 1. Reachability Probe

### `GET /actuator/health`
- **Auth**: Public (already exposed by Spring Boot Actuator).
- **Timeout on client**: `4000ms`.
- **Responses**:
  - `200 OK`: `{ "status": "UP", ... }` → client sets `reachability = "online"`.
  - Timeout / `5xx` / connection refused → client sets `reachability = "unreachable"`.
  - Network/DNS failure (`TypeError` in `fetch`) → client sets `reachability = "offline"`.

---

## 2. Cloud Snapshot (Post-Login Comparison & Cache Refresh)

### `GET /api/v1/sync/snapshot`
Returns the full current state of all synchronizable domain entities along with their server `version` and `updatedAt` timestamps so the mobile client can compare pending local changes or refresh its read-only cache in a single request.

- **Auth**: Required (`Authorization: Bearer <token>`).
- **Response `200 OK`** (`application/json`):

```json
{
  "serverTime": "2026-12-19T18:10:00Z",
  "teams": [
    {
      "id": 1,
      "name": "Cadete Femenino A",
      "category": "U16 Federado",
      "createdAt": "2026-10-30T10:00:00Z",
      "updatedAt": "2026-12-19T17:00:00Z",
      "version": 2
    }
  ],
  "players": [
    {
      "id": 10,
      "teamId": 1,
      "firstName": "Lucía",
      "lastName": "Gómez",
      "number": "7",
      "jerseyName": "GÓMEZ",
      "createdAt": "2026-10-31T10:00:00Z",
      "updatedAt": "2026-12-19T17:05:00Z",
      "version": 1
    }
  ],
  "games": [
    {
      "id": 5,
      "team_id": 1,
      "opponent": "CB Rivales",
      "round": "3",
      "date": "2026-12-20",
      "status": "pending",
      "created_at": "2026-12-10T09:00:00Z",
      "updated_at": "2026-12-19T17:10:00Z",
      "version": 3,
      "result_c1": 0,
      "result_c2": 0,
      "result_c3": 0,
      "result_c4": 0,
      "result_extra": 0,
      "result_c1_opponent": 0,
      "result_c2_opponent": 0,
      "result_c3_opponent": 0,
      "result_c4_opponent": 0,
      "result_extra_opponent": 0,
      "fouls_c1": 0,
      "fouls_c2": 0,
      "fouls_c3": 0,
      "fouls_c4": 0,
      "fouls_extra": 0,
      "fouls_c1_opponent": 0,
      "fouls_c2_opponent": 0,
      "fouls_c3_opponent": 0,
      "fouls_c4_opponent": 0,
      "fouls_extra_opponent": 0
    }
  ],
  "playerStats": [
    {
      "id": 99,
      "game_id": 5,
      "player_id": 10,
      "minutes": 20,
      "seconds": 30,
      "t1a": 2,
      "t1i": 2,
      "t2a": 4,
      "t2i": 6,
      "t3a": 1,
      "t3i": 3,
      "oreb": 2,
      "dreb": 4,
      "asis": 5,
      "rec": 1,
      "per": 2,
      "falt": 2,
      "valuation": 17,
      "updated_at": "2026-12-19T17:15:00Z",
      "version": 1
    }
  ]
}
```

- **Error Responses** (RFC 7807 `ProblemDetail`):
  - `401 Unauthorized`: Missing, invalid, or expired JWT.

---

## 3. Existing Resource Endpoints — Versioning Extensions

Applies to:
- `/api/v1/teams` (`TeamResponse`)
- `/api/v1/players` (`PlayerResponse`)
- `/api/v1/games` (`GameResponse`)
- `/api/v1/player-stats` (`PlayerStatsResponse`)

### Additions to Responses (`GET`, `POST`, `PUT`)
- `TeamResponse` & `PlayerResponse`: add `version: Long` and `updatedAt: Instant`.
- `GameResponse` & `PlayerStatsResponse`: add `version: Long` (`@JsonProperty("version")`) and `updatedAt: Instant` (`@JsonProperty("updated_at")`).

### Optimistic Concurrency on `PUT /api/v1/{resource}/{id}`
- **Optional Query Parameter**: `expectedVersion` (`Long`, positive).
  - If **omitted**: backwards-compatible direct update (also used when the user explicitly confirms **Sincronizar datos locales** with `forceOverwrite` semantics).
  - If **provided** and equals current persisted `version`: update succeeds, increments `version = version + 1`, sets `updated_at = now()`, returns `200 OK` with updated resource.
  - If **provided** and **differs** from current persisted `version`: server rejects update with `409 Conflict` (`application/problem+json`):

```json
{
  "type": "about:blank",
  "title": "Sync Version Conflict",
  "status": 409,
  "detail": "Resource version mismatch: expected 1, current 3.",
  "instance": "/api/v1/teams/1",
  "expectedVersion": 1,
  "currentVersion": 3
}
```

### Delete Semantics (`DELETE /api/v1/{resource}/{id}`)
- `204 No Content`: deletion succeeded.
- `404 Not Found` during queue sync of a `DELETE`: treated as idempotent success by the mobile client (record is already gone in the cloud).

## 4. Client Normalization Rules
Because `TeamResponse`/`PlayerResponse` use camelCase while `GameResponse`/`PlayerStatsResponse` use snake_case, `app/src/features/cloud-sync/services/remoteApiClient.ts` MUST normalize all responses into the app's canonical Drizzle/TypeScript camelCase shapes (`teamId`, `gameId`, `playerId`, `createdAt`, `updatedAt`, `resultC1`, etc.) before writing to SQLite or returning to stores.
