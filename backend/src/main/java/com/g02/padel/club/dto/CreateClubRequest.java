package com.g02.padel.club.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Create body: a new club is always active and never the default one. */
public record CreateClubRequest(
        @NotBlank @Size(max = 100) String name
) {
}
