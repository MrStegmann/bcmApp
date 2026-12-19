package com.basketapp.bcmserver.infrastructure.adapter.in.web.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;

public record GameResponse(
        @JsonProperty("id") Long id,
        @JsonProperty("team_id") Long teamId,
        @JsonProperty("opponent") String opponent,
        @JsonProperty("round") String round,
        @JsonProperty("date") String date,
        @JsonProperty("status") String status,
        @JsonProperty("created_at") Instant createdAt,
        @JsonProperty("updated_at") Instant updatedAt,
        @JsonProperty("version") Long version,

        @JsonProperty("result_c1") int resultC1,
        @JsonProperty("result_c2") int resultC2,
        @JsonProperty("result_c3") int resultC3,
        @JsonProperty("result_c4") int resultC4,
        @JsonProperty("result_extra") int resultExtra,
        @JsonProperty("result_c1_opponent") int resultC1Opponent,
        @JsonProperty("result_c2_opponent") int resultC2Opponent,
        @JsonProperty("result_c3_opponent") int resultC3Opponent,
        @JsonProperty("result_c4_opponent") int resultC4Opponent,
        @JsonProperty("result_extra_opponent") int resultExtraOpponent,

        @JsonProperty("fouls_c1") int foulsC1,
        @JsonProperty("fouls_c2") int foulsC2,
        @JsonProperty("fouls_c3") int foulsC3,
        @JsonProperty("fouls_c4") int foulsC4,
        @JsonProperty("fouls_extra") int foulsExtra,
        @JsonProperty("fouls_c1_opponent") int foulsC1Opponent,
        @JsonProperty("fouls_c2_opponent") int foulsC2Opponent,
        @JsonProperty("fouls_c3_opponent") int foulsC3Opponent,
        @JsonProperty("fouls_c4_opponent") int foulsC4Opponent,
        @JsonProperty("fouls_extra_opponent") int foulsExtraOpponent
) {
    public GameResponse(
            Long id,
            Long teamId,
            String opponent,
            String round,
            String date,
            String status,
            Instant createdAt,
            int resultC1,
            int resultC2,
            int resultC3,
            int resultC4,
            int resultExtra,
            int resultC1Opponent,
            int resultC2Opponent,
            int resultC3Opponent,
            int resultC4Opponent,
            int resultExtraOpponent,
            int foulsC1,
            int foulsC2,
            int foulsC3,
            int foulsC4,
            int foulsExtra,
            int foulsC1Opponent,
            int foulsC2Opponent,
            int foulsC3Opponent,
            int foulsC4Opponent,
            int foulsExtraOpponent
    ) {
        this(id, teamId, opponent, round, date, status, createdAt, createdAt, 1L,
                resultC1, resultC2, resultC3, resultC4, resultExtra,
                resultC1Opponent, resultC2Opponent, resultC3Opponent, resultC4Opponent, resultExtraOpponent,
                foulsC1, foulsC2, foulsC3, foulsC4, foulsExtra,
                foulsC1Opponent, foulsC2Opponent, foulsC3Opponent, foulsC4Opponent, foulsExtraOpponent);
    }
}

