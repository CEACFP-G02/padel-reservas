package com.g02.padel.club.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Partial update (PATCH): null fields are left unchanged. */
public record UpdateClubRequest(
        @Size(max = 100) @Pattern(regexp = ".*\\S.*", message = "must not be blank") String name,
        Boolean active
) {
}
