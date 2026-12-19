package com.basketapp.bcmserver.application;

import com.basketapp.bcmserver.application.port.in.GetSyncSnapshotUseCase;
import com.basketapp.bcmserver.application.port.out.GameRepositoryPort;
import com.basketapp.bcmserver.application.port.out.PlayerRepositoryPort;
import com.basketapp.bcmserver.application.port.out.PlayerStatsRepositoryPort;
import com.basketapp.bcmserver.application.port.out.TeamRepositoryPort;
import com.basketapp.bcmserver.application.service.SyncSnapshotService;
import com.basketapp.bcmserver.domain.model.Game;
import com.basketapp.bcmserver.domain.model.GameStatus;
import com.basketapp.bcmserver.domain.model.Player;
import com.basketapp.bcmserver.domain.model.PlayerStats;
import com.basketapp.bcmserver.domain.model.Team;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SyncSnapshotServiceTest {

    @Mock
    private TeamRepositoryPort teamRepository;

    @Mock
    private PlayerRepositoryPort playerRepository;

    @Mock
    private GameRepositoryPort gameRepository;

    @Mock
    private PlayerStatsRepositoryPort playerStatsRepository;

    private SyncSnapshotService syncSnapshotService;

    @BeforeEach
    void setUp() {
        syncSnapshotService = new SyncSnapshotService(
                teamRepository,
                playerRepository,
                gameRepository,
                playerStatsRepository
        );
    }

    @Test
    @DisplayName("Should return full snapshot containing all entities and UTC serverTime")
    void shouldReturnFullSnapshot() {
        Instant now = Instant.now();
        Team team = Team.reconstitute(1L, "Cadete A", "U16", now, 2L, now);
        Player player = Player.reconstitute(10L, 1L, "Lucía", "Gómez", "7", "GÓMEZ", now, 1L, now);
        Game game = Game.reconstitute(
                5L, 1L, "CB Rivales", "3", "2026-12-20", GameStatus.PENDING, now,
                0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                3L, now
        );
        PlayerStats stats = PlayerStats.reconstitute(
                99L, 5L, 10L, 20, 30, 2, 2, 4, 6, 1, 3, 2, 4, 5, 1, 2, 2, 17, 1L, now
        );

        when(teamRepository.findAll()).thenReturn(List.of(team));
        when(playerRepository.findAll()).thenReturn(List.of(player));
        when(gameRepository.findAll()).thenReturn(List.of(game));
        when(playerStatsRepository.findAll()).thenReturn(List.of(stats));

        GetSyncSnapshotUseCase.SyncSnapshotResult result = syncSnapshotService.getSnapshot();

        assertNotNull(result.serverTime());
        assertEquals(1, result.teams().size());
        assertEquals(2L, result.teams().get(0).getVersion());
        assertEquals(1, result.players().size());
        assertEquals(1, result.games().size());
        assertEquals(3L, result.games().get(0).getVersion());
        assertEquals(1, result.playerStats().size());

        verify(teamRepository).findAll();
        verify(playerRepository).findAll();
        verify(gameRepository).findAll();
        verify(playerStatsRepository).findAll();
    }
}
