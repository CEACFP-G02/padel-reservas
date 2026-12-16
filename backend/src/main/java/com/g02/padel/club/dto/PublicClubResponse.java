package com.g02.padel.club.dto;

/** A club as anyone may see it: an active one, so without its {@code active} flag. */
public record PublicClubResponse(
        Long id,
        String name
) {
}
