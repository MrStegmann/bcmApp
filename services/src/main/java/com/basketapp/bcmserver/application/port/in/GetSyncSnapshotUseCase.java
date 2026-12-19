package com.basketapp.bcmserver.application.port.in;

import com.basketapp.bcmserver.domain.model.Game;
import com.basketapp.bcmserver.domain.model.Player;
import com.basketapp.bcmserver.domain.model.PlayerStats;
import com.basketapp.bcmserver.domain.model.Team;

import java.time.Instant;
import java.util.List;

/**
 * Inbound port for retrieving a full cloud snapshot of all synchronizable entities.
 */
public interface GetSyncSnapshotUseCase {

    SyncSnapshotResult getSnapshot();

    record SyncSnapshotResult(
            Instant serverTime,
            List<Team> teams,
            List<Player> players,
            List<Game> games,
            List<PlayerStats> playerStats
    ) {}
}
