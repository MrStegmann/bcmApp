package com.basketapp.bcmserver.infrastructure.adapter.in.web.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;

/**
 * Full cloud snapshot response for mobile cache synchronization and post-login conflict checks.
 */
@Schema(description = "Full cloud snapshot of all synchronizable domain entities")
public record SyncSnapshotResponse(
        @Schema(description = "Current server UTC timestamp", example = "2026-12-19T18:10:00Z")
        Instant serverTime,

        @Schema(description = "All teams with optimistic version metadata")
        List<TeamResponse> teams,

        @Schema(description = "All players with optimistic version metadata")
        List<PlayerResponse> players,

        @Schema(description = "All games with optimistic version metadata")
        List<GameResponse> games,

        @Schema(description = "All player stats with optimistic version metadata")
        List<PlayerStatsResponse> playerStats
) {}
