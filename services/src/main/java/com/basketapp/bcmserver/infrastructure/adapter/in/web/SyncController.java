package com.basketapp.bcmserver.infrastructure.adapter.in.web;

import com.basketapp.bcmserver.application.port.in.GetSyncSnapshotUseCase;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.dto.SyncSnapshotResponse;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.GameWebMapper;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.PlayerStatsWebMapper;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.PlayerWebMapper;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.TeamWebMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller providing a single-round-trip cloud snapshot for mobile cache synchronization.
 */
@RestController
@RequestMapping("/api/v1/sync")
@Tag(name = "Sync", description = "Cloud synchronization snapshot endpoint")
@SecurityRequirement(name = "bearerAuth")
public class SyncController {

    private final GetSyncSnapshotUseCase getSyncSnapshotUseCase;
    private final TeamWebMapper teamWebMapper;
    private final PlayerWebMapper playerWebMapper;
    private final GameWebMapper gameWebMapper;
    private final PlayerStatsWebMapper playerStatsWebMapper;

    public SyncController(
            GetSyncSnapshotUseCase getSyncSnapshotUseCase,
            TeamWebMapper teamWebMapper,
            PlayerWebMapper playerWebMapper,
            GameWebMapper gameWebMapper,
            PlayerStatsWebMapper playerStatsWebMapper
    ) {
        this.getSyncSnapshotUseCase = getSyncSnapshotUseCase;
        this.teamWebMapper = teamWebMapper;
        this.playerWebMapper = playerWebMapper;
        this.gameWebMapper = gameWebMapper;
        this.playerStatsWebMapper = playerStatsWebMapper;
    }

    @GetMapping("/snapshot")
    @Operation(
            summary = "Get cloud synchronization snapshot",
            description = "Returns the current state of all teams, players, games, and player stats with version metadata and server UTC timestamp."
    )
    @ApiResponses({
            @ApiResponse(
                    responseCode = "200",
                    description = "Snapshot retrieved successfully",
                    content = @Content(mediaType = MediaType.APPLICATION_JSON_VALUE, schema = @Schema(implementation = SyncSnapshotResponse.class))
            ),
            @ApiResponse(
                    responseCode = "401",
                    description = "Missing, invalid, or expired bearer token",
                    content = @Content(mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = ProblemDetail.class))
            )
    })
    public ResponseEntity<SyncSnapshotResponse> getSnapshot() {
        var result = getSyncSnapshotUseCase.getSnapshot();
        var response = new SyncSnapshotResponse(
                result.serverTime(),
                teamWebMapper.toResponseList(result.teams()),
                playerWebMapper.toResponseList(result.players()),
                gameWebMapper.toResponseList(result.games()),
                playerStatsWebMapper.toResponseList(result.playerStats())
        );
        return ResponseEntity.ok(response);
    }
}
