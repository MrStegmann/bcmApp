import { InferSelectModel, InferInsertModel } from "drizzle-orm";
import type {
  teams,
  players,
  games,
  playerStats,
} from "../db/schema";

type SyncMetaOptional<T> = Omit<T, "cloudId" | "version" | "syncedAt"> & {
  cloudId?: number | null;
  version?: number | null;
  syncedAt?: string | null;
};

export type Team = SyncMetaOptional<InferSelectModel<typeof teams>>;
export type NewTeam = InferInsertModel<typeof teams>;

export type Player = SyncMetaOptional<InferSelectModel<typeof players>>;
export type NewPlayer = InferInsertModel<typeof players>;

export type Game = SyncMetaOptional<InferSelectModel<typeof games>>;
export type NewGame = InferInsertModel<typeof games>;

export type PlayerStat = SyncMetaOptional<InferSelectModel<typeof playerStats>>;
export type NewPlayerStat = InferInsertModel<typeof playerStats>;

