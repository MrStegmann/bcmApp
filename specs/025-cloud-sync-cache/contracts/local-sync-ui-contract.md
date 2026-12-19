# UI & Store Contract: Sync Decision Modal & Status Banner

**Feature Branch**: `025-cloud-sync-cache`  
**Date**: 2026-12-19

## 1. `SyncDecisionModal` Component

**Location**: `app/src/features/cloud-sync/components/SyncDecisionModal.tsx`  
**Trigger**: Rendered when `useSyncStore.gateStatus === "decision_required"` (either immediately after login when pending local changes exist, or during active session when auto-sync receives `409 Conflict`).  
**Blocking Behavior**: `visible={true}`, `onRequestClose` is a no-op (Android back button cannot dismiss without choosing and confirming an action).

### Step 1 — Initial Choice (`modalStep === "choose"`)
- **Title**: "Datos locales sin sincronizar"
- **Body**: Explains clearly how many unsynchronized local changes were found (e.g., "{N} cambio(s) pendiente(s)" / "{C} conflicto(s) con la nube").
- **Actions**:
  1. Primary button: **"Sincronizar datos locales"** → transitions `modalStep` to `"confirm_sync"`.
  2. Secondary/destructive button: **"Descartar datos locales"** → transitions `modalStep` to `"confirm_discard"`.

### Step 2A — Confirm Sync (`modalStep === "confirm_sync"`)
- **Title**: "¿Estás seguro de sincronizar?"
- **Consequences Explanation (Mandatory — FR-007)**: Explicitly states that local pending changes will be uploaded to the cloud and will update or overwrite the existing cloud versions for the affected records.
- **Actions**:
  1. Confirm button: **"Confirmar sincronización"** → calls `confirmSyncLocal()` (pushes queued items with overwrite allowed, confirms accepted items individually, keeps only failed items pending).
  2. Back button: **"Volver atrás"** → returns to `modalStep === "choose"` without modifying any local or cloud data (FR-009).

### Step 2B — Confirm Discard (`modalStep === "confirm_discard"`)
- **Title**: "¿Estás seguro de descartar?"
- **Consequences Explanation (Mandatory — FR-008)**: Explicitly states that unsynchronized local changes will be permanently and irreversibly deleted and replaced by the current data from the cloud.
- **Actions**:
  1. Confirm button: **"Confirmar descarte"** → calls `confirmDiscardLocal()` (deletes active user's `sync_queue` entries, refreshes read-only cache from cloud snapshot).
  2. Back button: **"Volver atrás"** → returns to `modalStep === "choose"` without modifying any local or cloud data (FR-009).

### Error / Partial Failure State
- If `confirmSyncLocal()` loses connectivity mid-flight:
  - Accepted items are removed from `sync_queue` and their cache rows updated.
  - Failed items stay intact in `sync_queue`.
  - Modal displays a clear non-destructive error banner indicating how many changes could not be synced and allows retrying.

---

## 2. `SyncStatusBanner` Component

**Location**: `app/src/features/cloud-sync/components/SyncStatusBanner.tsx`  
**Placement**: Top of `ClubManage` (non-blocking, compact single-line bar using NativeWind utility classes).

| Condition | Visibility | Label / Tone |
|---|---|---|
| `reachability === "online"` && `pendingCount === 0` && `!isAutoSyncing` | Hidden | — |
| `isAutoSyncing === true` | Visible | "Sincronizando cambios..." (info/primary accent + subtle spinner) |
| `reachability === "offline"` | Visible | "Sin conexión — guardando en local ({pendingCount} pendiente(s))" (amber/warning) |
| `reachability === "unreachable"` | Visible | "Servidor inaccesible — guardando en local ({pendingCount} pendiente(s))" (amber/warning) |
| `reachability === "online"` && `pendingCount > 0` && `!isAutoSyncing` | Visible | "{pendingCount} cambio(s) pendiente(s) de sincronizar" (neutral/info) |

---

## 3. Store Write-Through Contract

Existing Zustand stores (`ClubStore`, `PlayerStore`, `GameStore`) keep their public method signatures unchanged to minimize churn in UI pages:
- `fetchTeams`, `fetchPlayers`, `fetchGames`, `fetchGamePlayerStats`:
  - Attempt cloud read when reachable, update read-only SQLite cache, return fresh list.
  - Fall back to local SQLite cache seamlessly when offline or unreachable (overlaying any local pending mutations so the UI stays consistent).
- `create*`, `update*`, `delete*`, `savePlayerStat`, `batchSavePlayerStats`, `saveQuarterScores`:
  - Delegate to `cloudSyncRepository` which enforces write-through when online+reachable and automatic fallback to `sync_queue` when offline or unreachable.
