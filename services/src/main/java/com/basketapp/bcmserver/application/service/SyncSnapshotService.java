package com.basketapp.bcmserver.application.service;

import com.basketapp.bcmserver.application.port.in.GetSyncSnapshotUseCase;
import com.basketapp.bcmserver.application.port.out.GameRepositoryPort;
import com.basketapp.bcmserver.application.port.out.PlayerRepositoryPort;
import com.basketapp.bcmserver.application.port.out.PlayerStatsRepositoryPort;
import com.basketapp.bcmserver.application.port.out.TeamRepositoryPort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * Application service that aggregates a consistent read-only snapshot for mobile cache sync.
 */
@Service
@Transactional(readOnly = true)
public class SyncSnapshotService implements GetSyncSnapshotUseCase {

    private final TeamRepositoryPort teamRepository;
    private final PlayerRepositoryPort playerRepository;
    private final GameRepositoryPort gameRepository;
    private final PlayerStatsRepositoryPort playerStatsRepository;

    public SyncSnapshotService(
            TeamRepositoryPort teamRepository,
            PlayerRepositoryPort playerRepository,
            GameRepositoryPort gameRepository,
            PlayerStatsRepositoryPort playerStatsRepository
    ) {
        this.teamRepository = teamRepository;
        this.playerRepository = playerRepository;
        this.gameRepository = gameRepository;
        this.playerStatsRepository = playerStatsRepository;
    }

    @Override
    public SyncSnapshotResult getSnapshot() {
        return new SyncSnapshotResult(
                Instant.now(),
                teamRepository.findAll(),
                playerRepository.findAll(),
                gameRepository.findAll(),
                playerStatsRepository.findAll()
        );
    }
}
