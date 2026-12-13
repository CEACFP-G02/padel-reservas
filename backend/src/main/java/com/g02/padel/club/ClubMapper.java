package com.g02.padel.club;

import com.g02.padel.club.dto.ClubResponse;

public final class ClubMapper {

    private ClubMapper() {
    }

    public static ClubResponse toResponse(Club club) {
        return new ClubResponse(club.getId(), club.getName(), club.isActive());
    }
}
