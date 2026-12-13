package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;

/** Persistence slice: the club and membership mappings against the Flyway schema. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
class ClubRepositoryTest {

    @Autowired
    private ClubRepository clubs;
    @Autowired
    private ClubMembershipRepository memberships;
    @Autowired
    private UserRepository users;

    @Test
    void theDefaultClubIsBarcelona() {
        assertThat(clubs.findByIsDefaultTrue()).hasValueSatisfying(club -> {
            assertThat(club.getId()).isNotNull();
            assertThat(club.getName()).isEqualTo("Barcelona");
            assertThat(club.isActive()).isTrue();
            assertThat(club.isDefault()).isTrue();
            assertThat(club.getCreatedAt()).isNotNull();
        });
        assertThat(clubs.defaultClub().getName()).isEqualTo("Barcelona");
    }

    @Test
    void failsClearlyWithoutADefaultClub() {
        clubs.defaultClub().setDefault(false);

        assertThatThrownBy(() -> clubs.defaultClub())
                .hasRootCauseInstanceOf(IllegalStateException.class)
                .hasMessageContaining("There is no default club");
    }

    @Test
    void aClientJoinsSeveralClubsButEachOnlyOnce() {
        User ana = client();
        Club valencia = clubs.findAll().stream().filter(c -> !c.isDefault()).findFirst().orElseThrow();
        memberships.save(ClubMembership.of(ana, clubs.defaultClub()));
        memberships.saveAndFlush(ClubMembership.of(ana, valencia));

        assertThat(memberships.findByUserId(ana.getId())).extracting(m -> m.getClub().getName())
                .containsExactlyInAnyOrder("Barcelona", "Valencia");
        assertThatThrownBy(() -> memberships.saveAndFlush(ClubMembership.of(ana, valencia)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deletesOnlyTheMembershipOfThatUserInThatClub() {
        User ana = client();
        User bob = client();
        Club valencia = clubs.findAll().stream().filter(c -> !c.isDefault()).findFirst().orElseThrow();
        memberships.save(ClubMembership.of(ana, valencia));
        memberships.save(ClubMembership.of(ana, clubs.defaultClub()));
        memberships.save(ClubMembership.of(bob, clubs.defaultClub()));

        memberships.deleteByUserIdAndClubId(ana.getId(), clubs.defaultClub().getId());

        assertThat(memberships.findByUserId(ana.getId())).singleElement()
                .satisfies(m -> assertThat(m.getClub().getName()).isEqualTo("Valencia"));
        assertThat(memberships.findByUserId(bob.getId())).hasSize(1);
    }

    private User client() {
        User user = new User();
        user.setEmail(UUID.randomUUID() + "@padel.test");
        user.setPasswordHash("x");
        user.setName("Club Client");
        user.setRole(Role.CLIENT);
        return users.save(user);
    }
}
