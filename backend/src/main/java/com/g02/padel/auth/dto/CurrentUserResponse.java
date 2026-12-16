package com.g02.padel.auth.dto;

import com.g02.padel.club.dto.PublicClubResponse;
import com.g02.padel.shared.enums.Role;
import java.util.List;

/** The caller of {@code GET /auth/me}, with the active clubs they belong to. */
public record CurrentUserResponse(
        Long id,
        String name,
        String email,
        String phone,
        Role role,
        List<PublicClubResponse> clubs
) {
}
