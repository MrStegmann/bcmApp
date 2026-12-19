# Data Model: Sincronización en la Nube y Caché Local

**Feature Branch**: `025-cloud-sync-cache`  
**Date**: 2026-12-19

## 1. Backend Schema Changes (PostgreSQL — Flyway)

New immutable migration: `services/src/main/resources/db/migration/V7__add_sync_version_columns.sql`

Applies to all four synchronizable domain tables (`teams`, `players`, `games`, `player_stats`):

| Table | Column | Type | Constraints | Purpose |
|---|---|---|---|---|
| `teams` | `version` | `BIGINT` | `NOT NULL DEFAULT 1` | Monotonic optimistic version incremented on every update |
| `teams` | `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Server UTC timestamp of last modification |
| `players` | `version` | `BIGINT` | `NOT NULL DEFAULT 1` | Monotonic optimistic version incremented on every update |
| `players` | `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Server UTC timestamp of last modification |
| `games` | `version` | `BIGINT` | `NOT NULL DEFAULT 1` | Monotonic optimistic version incremented on every update |
| `games` | `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Server UTC timestamp of last modification |
| `player_stats` | `version` | `BIGINT` | `NOT NULL DEFAULT 1` | Monotonic optimistic version incremented on every update |
| `player_stats` | `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Server UTC timestamp of last modification |

**Rules**:
- On `INSERT`: `version = 1`, `updated_at = CURRENT_TIMESTAMP`.
- On `UPDATE`: `version = current.version + 1`, `updated_at = CURRENT_TIMESTAMP`.
- Existing records migrated via `V7` automatically receive `version = 1` and `updated_at = created_at` (or `CURRENT_TIMESTAMP` for `player_stats`).
- Domain models (`Team`, `Player`, `Game`, `PlayerStats`) remain pure Java 21 with zero JPA annotations (`constitution.services.md` Principle I).
- JPA `@Entity` classes map `version` and `updatedAt` (explicitly managed or via `@Version` + `@PreUpdate` inside the persistence adapter, never leaking into domain).

---

## 2. Mobile Local Schema Changes (SQLite — Drizzle ORM)

### 2.1 Sync Metadata Columns on Cached Domain Tables

Added to `teams`, `players`, `games`, and `player_stats` in `app/src/db/schema.ts` and migrated safely in `app/src/db/index.ts` (and Drizzle Kit migrations):

| Column | Type | Default / Null | Purpose |
|---|---|---|---|
| `cloud_id` | `INTEGER` | `NULL` (unique index where not null) | Remote PostgreSQL primary key; `NULL` only while created offline and not yet synced |
| `version` | `INTEGER` | `NULL` | Last confirmed server version number (used as `baseVersion` for conflict checks) |
| `synced_at` | `TEXT` | `NULL` | ISO-8601 UTC timestamp when this row was last confirmed clean from the cloud |

> **Note**: When all pending operations in `sync_queue` are processed, the rows in `teams`, `players`, `games`, and `player_stats` represent a **clean read-only cache** matching the cloud (`cloud_id IS NOT NULL`, `version` matches server, `synced_at` populated).

### 2.2 New Table: `sync_queue` (Offline Outbox)

Defined in `app/src/features/cloud-sync/db/schema.ts` and re-exported from `app/src/db/schema.ts`:

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Unique queue entry ID |
| `owner_user_id` | `INTEGER` | `NOT NULL` | Authenticated user ID that performed the offline change (FR-014) |
| `entity_type` | `TEXT` | `NOT NULL` | Enum: `'team' \| 'player' \| 'game' \| 'player_stat'` |
| `operation` | `TEXT` | `NOT NULL` | Enum: `'create' \| 'update' \| 'delete'` |
| `local_id` | `INTEGER` | `NOT NULL` | Local SQLite primary key in the target domain table |
| `cloud_id` | `INTEGER` | `NULL` | Known remote ID at the time of mutation (`NULL` for unsynced `create`) |
| `base_version` | `INTEGER` | `NULL` | Server `version` known locally before editing (for optimistic conflict check) |
| `payload_json` | `TEXT` | `NULL` | Serialized JSON payload for `create`/`update`; `NULL` for `delete` |
| `status` | `TEXT` | `NOT NULL DEFAULT 'pending'` | Enum: `'pending' \| 'syncing' \| 'conflict' \| 'failed'` |
| `retry_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Number of failed sync attempts |
| `last_error` | `TEXT` | `NULL` | Human-readable error message from the last failed attempt |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 timestamp when the change was first queued |
| `updated_at` | `TEXT` | `NOT NULL` | ISO-8601 timestamp of the latest coalesced edit |

**Indexes**:
- Unique composite index on `(owner_user_id, entity_type, local_id)` to guarantee at most one active coalesced entry per record per user.
- Index on `(owner_user_id, status)` for fast pending/conflict counts.

### 2.3 Coalescing Rules (Multiple Offline Edits on Same Record)

When enqueueing `(owner_user_id, entity_type, local_id, newOp, newPayload, baseVersion)`:

| Existing Entry `operation` | New `operation` | Resulting Queue Entry |
|---|---|---|
| *(none)* | `create` | Insert `create` with `newPayload`, `cloud_id = null`, `base_version = null` |
| *(none)* | `update` | Insert `update` with `newPayload`, `cloud_id`, `base_version` |
| *(none)* | `delete` | Insert `delete` with `payload_json = null`, `cloud_id`, `base_version` |
| `create` | `update` | Keep `create`, replace `payload_json` with merged `newPayload`, update `updated_at` |
| `create` | `delete` | **Delete queue row** (record never existed in cloud) |
| `update` | `update` | Keep `update`, preserve original `base_version`, replace `payload_json` with merged `newPayload` |
| `update` | `delete` | Change `operation` to `delete`, set `payload_json = null`, preserve original `base_version` |
| `delete` | *(any)* | Invalid state (deleted record cannot be edited); reject cleanly |

### 2.4 Dependency Order for Sync Processing

To preserve foreign key integrity when pushing offline-created hierarchies:
1. `team` (no parent FK)
2. `player` (references `team.cloud_id`)
3. `game` (references `team.cloud_id`)
4. `player_stat` (references `game.cloud_id` and `player.cloud_id`)

For `delete` operations, process in reverse order if needed (`player_stat` → `game`/`player` → `team`), although backend cascade deletes handle parent deletion cleanly.

---

## 3. State Transitions

### 3.1 Connectivity & Reachability State (`ReachabilityStatus`)

```text
  [online] ── network error / DNS ──► [offline]
     │                                    │
     └── timeout / HTTP 5xx ──────► [unreachable]
                                          │
  [offline] / [unreachable] ── probe /actuator/health 200 ──► [online]
```

### 3.2 Queue Entry Lifecycle (`sync_queue.status`)

```text
  pending ──► syncing ── 2xx accepted ──► [deleted from sync_queue; cache row updated]
     ▲           │
     │           ├── network / 5xx error ──► failed (kept for retry; treated as pending)
     │           │
     │           └── HTTP 409 Conflict ──► conflict (paused; triggers SyncDecisionModal)
     │
     └── user confirms "Sincronizar" (forceOverwrite=true) ──► syncing
     └── user confirms "Descartar" ──► [deleted from sync_queue; cache refreshed from cloud]
```

### 3.3 Post-Login / Conflict Gate State (`SyncGateStatus`)

```text
  idle ──(login success)──► checking
                               │
                 ┌─────────────┴─────────────┐
                 ▼                           ▼
         no pending rows             pending rows found
                 │                           │
                 ▼                           ▼
               clear                 decision_required ◄──(409 during auto-sync)
                 │                           │
                 │           ┌───────────────┴───────────────┐
                 │           ▼                               ▼
                 │     confirm_sync                   confirm_discard
                 │   (confirmation step)            (confirmation step)
                 │           │                               │
                 │           ├── cancel ──► decision_required
                 │           ▼                               ▼
                 │        syncing                        discarding
                 │           │                               │
                 └───────────┴─────── success ───────────────┘
```

## 4. Transient Zustand State (`useSyncStore`)

- `reachability: "online" | "offline" | "unreachable"`
- `gateStatus: "idle" | "checking" | "clear" | "decision_required" | "syncing" | "discarding" | "error"`
- `pendingCount: number` (scoped to active `user.id`)
- `conflictCount: number` (scoped to active `user.id`)
- `isAutoSyncing: boolean`
- `lastSyncAt: string | null`
- `lastError: string | null`
- `modalStep: "choose" | "confirm_sync" | "confirm_discard"`
