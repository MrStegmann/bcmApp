package com.basketapp.bcmserver.infrastructure.adapter.in.web;

import com.basketapp.bcmserver.application.port.in.GetSyncSnapshotUseCase;
import com.basketapp.bcmserver.application.port.out.TokenProviderPort;
import com.basketapp.bcmserver.domain.model.Team;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.dto.TeamResponse;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.exception.GlobalExceptionHandler;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.GameWebMapper;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.PlayerStatsWebMapper;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.PlayerWebMapper;
import com.basketapp.bcmserver.infrastructure.adapter.in.web.mapper.TeamWebMapper;
import com.basketapp.bcmserver.infrastructure.config.AuthenticatedUser;
import com.basketapp.bcmserver.infrastructure.config.SecurityConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SyncController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class SyncControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private GetSyncSnapshotUseCase getSyncSnapshotUseCase;

    @MockBean
    private TeamWebMapper teamWebMapper;

    @MockBean
    private PlayerWebMapper playerWebMapper;

    @MockBean
    private GameWebMapper gameWebMapper;

    @MockBean
    private PlayerStatsWebMapper playerStatsWebMapper;

    @MockBean
    private TokenProviderPort tokenProviderPort;

    private UsernamePasswordAuthenticationToken mockAuth() {
        AuthenticatedUser principal = new AuthenticatedUser(1L, "coach_john");
        return new UsernamePasswordAuthenticationToken(principal, null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
    }

    @Test
    @DisplayName("Should return 200 OK with full snapshot payload for authenticated user")
    void shouldReturnSnapshotWhenAuthenticated() throws Exception {
        Instant now = Instant.parse("2026-12-19T18:10:00Z");
        Team team = Team.reconstitute(1L, "Cadete A", "U16", now, 2L, now);
        TeamResponse teamResponse = new TeamResponse(1L, "Cadete A", "U16", now, now, 2L);

        when(getSyncSnapshotUseCase.getSnapshot()).thenReturn(
                new GetSyncSnapshotUseCase.SyncSnapshotResult(now, List.of(team), List.of(), List.of(), List.of())
        );
        when(teamWebMapper.toResponseList(List.of(team))).thenReturn(List.of(teamResponse));
        when(playerWebMapper.toResponseList(List.of())).thenReturn(List.of());
        when(gameWebMapper.toResponseList(List.of())).thenReturn(List.of());
        when(playerStatsWebMapper.toResponseList(List.of())).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/sync/snapshot")
                        .with(authentication(mockAuth())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.serverTime").value("2026-12-19T18:10:00Z"))
                .andExpect(jsonPath("$.teams[0].id").value(1L))
                .andExpect(jsonPath("$.teams[0].version").value(2L))
                .andExpect(jsonPath("$.players").isArray())
                .andExpect(jsonPath("$.games").isArray())
                .andExpect(jsonPath("$.playerStats").isArray());
    }

    @Test
    @DisplayName("Should return 401 Unauthorized when token is missing")
    void shouldReturn401WhenUnauthenticated() throws Exception {
        mockMvc.perform(get("/api/v1/sync/snapshot"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }
}
