package com.g02.padel.club;

import com.g02.padel.club.dto.ClubResponse;
import com.g02.padel.club.dto.PublicClubResponse;
import java.util.List;

public final class ClubMapper {

    private ClubMapper() {
    }

    public static ClubResponse toResponse(Club club) {
        return new ClubResponse(club.getId(), club.getName(), club.isActive());
    }

    public static PublicClubResponse toPublicResponse(Club club) {
        return new PublicClubResponse(club.getId(), club.getName());
    }

    /** The active clubs a user belongs to, by name: the ones they can use as the active club. */
    public static List<PublicClubResponse> activeClubsOf(ClubRepository clubRepository, String email) {
        return clubRepository.findByMemberEmail(email).stream()
                .filter(Club::isActive)
                .map(ClubMapper::toPublicResponse)
                .toList();
    }
}
