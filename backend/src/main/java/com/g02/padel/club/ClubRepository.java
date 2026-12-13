package com.g02.padel.club;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClubRepository extends JpaRepository<Club, Long> {

    Optional<Club> findByIsDefaultTrue();

    /** The default club, which Flyway seeds: its absence is a broken database, not a user error. */
    default Club defaultClub() {
        return findByIsDefaultTrue().orElseThrow(() -> new IllegalStateException("There is no default club"));
    }
}
