package com.basketapp.bcmserver.application.port.in;

/**
 * Command carrying validated data to update an existing Team.
 */
public record UpdateTeamCommand(
        Long id,
        String name,
        String category,
        Long expectedVersion
) {
    public UpdateTeamCommand(Long id, String name, String category) {
        this(id, name, category, null);
    }
}

