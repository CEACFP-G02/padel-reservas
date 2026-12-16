package com.g02.padel.club;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ClubRepository extends JpaRepository<Club, Long> {

    Optional<Club> findByIsDefaultTrue();

    List<Club> findAllByOrderByNameAsc();

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    List<Club> findByActiveTrueOrderByNameAsc();

    /** The clubs a client belongs to, by name. */
    @Query("SELECT c FROM ClubMembership m JOIN m.club c WHERE m.user.email = :email ORDER BY c.name")
    List<Club> findByMemberEmail(@Param("email") String email);

    /** The default club, which Flyway seeds: its absence is a broken database, not a user error. */
    default Club defaultClub() {
        return findByIsDefaultTrue().orElseThrow(() -> new IllegalStateException("There is no default club"));
    }
}
