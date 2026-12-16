package com.g02.padel.club;

/**
 * The club a request is about, from its {@code X-Club-Id} header. Declared as a controller parameter, it is already
 * validated: see {@link ActiveClubResolver}.
 */
public record ActiveClub(Long id) {
}
