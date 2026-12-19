export type ReachabilityStatus = 'online' | 'offline' | 'unreachable';

export type SyncGateStatus =
  | 'idle'
  | 'checking'
  | 'clear'
  | 'decision_required'
  | 'syncing'
  | 'discarding'
  | 'error';

export type SyncModalStep = 'choose' | 'confirm_sync' | 'confirm_discard';

export type SyncEntityType = 'team' | 'player' | 'game' | 'player_stat';

export type SyncOperation = 'create' | 'update' | 'delete';

export type SyncQueueStatus = 'pending' | 'syncing' | 'conflict' | 'failed';

export interface SyncQueueEntry {
  id: number;
  ownerUserId: number;
  entityType: SyncEntityType;
  operation: SyncOperation;
  localId: number;
  cloudId: number | null;
  baseVersion: number | null;
  payloadJson: string | null;
  status: SyncQueueStatus;
  retryCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NormalizedTeamDto {
  id: number;
  name: string;
  category: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface NormalizedPlayerDto {
  id: number;
  teamId: number;
  firstName: string;
  lastName: string;
  number: string;
  jerseyName: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface NormalizedGameDto {
  id: number;
  teamId: number;
  opponent: string;
  round: string;
  date: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  resultC1: number;
  resultC2: number;
  resultC3: number;
  resultC4: number;
  resultExtra: number;
  resultC1Opponent: number;
  resultC2Opponent: number;
  resultC3Opponent: number;
  resultC4Opponent: number;
  resultExtraOpponent: number;
  foulsC1: number;
  foulsC2: number;
  foulsC3: number;
  foulsC4: number;
  foulsExtra: number;
  foulsC1Opponent: number;
  foulsC2Opponent: number;
  foulsC3Opponent: number;
  foulsC4Opponent: number;
  foulsExtraOpponent: number;
}

export interface NormalizedPlayerStatsDto {
  id: number;
  gameId: number;
  playerId: number;
  minutes: number;
  seconds: number;
  t1a: number;
  t1i: number;
  t2a: number;
  t2i: number;
  t3a: number;
  t3i: number;
  oreb: number;
  dreb: number;
  asis: number;
  rec: number;
  per: number;
  falt: number;
  valuation: number;
  updatedAt: string;
  version: number;
}

export interface SyncSnapshot {
  serverTime: string;
  teams: NormalizedTeamDto[];
  players: NormalizedPlayerDto[];
  games: NormalizedGameDto[];
  playerStats: NormalizedPlayerStatsDto[];
}

export class SyncConflictError extends Error {
  readonly status = 409;
  readonly expectedVersion: number | null;
  readonly currentVersion: number | null;
  readonly resourceType?: string;
  readonly resourceId?: number;

  constructor(
    message: string,
    expectedVersion: number | null = null,
    currentVersion: number | null = null,
    resourceType?: string,
    resourceId?: number,
  ) {
    super(message);
    this.name = 'SyncConflictError';
    this.expectedVersion = expectedVersion;
    this.currentVersion = currentVersion;
    this.resourceType = resourceType;
    this.resourceId = resourceId;
  }
}

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export class NetworkOfflineError extends Error {
  constructor(message = 'Sin conexión de red') {
    super(message);
    this.name = 'NetworkOfflineError';
  }
}

export class ServerUnreachableError extends Error {
  constructor(message = 'Servidor inaccesible') {
    super(message);
    this.name = 'ServerUnreachableError';
  }
}

export interface SyncBatchResult {
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  lastError: string | null;
}

export interface PostLoginCheckResult {
  hasPending: boolean;
  pendingCount: number;
  conflictCount: number;
  reachability: ReachabilityStatus;
}
