package com.g02.padel.user.dto;

import com.g02.padel.shared.enums.Role;

/** User as returned by auth: register, {@code user} in login and {@code PATCH /auth/me}. */
public record UserResponse(
        Long id,
        String name,
        String email,
        String phone,
        Role role
) {
}
