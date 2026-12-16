package com.g02.padel.court.usecase;

import static com.g02.padel.court.usecase.CourtFixtures.court;
import static org.assertj.core.api.Assertions.assertThat;

import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.court.dto.CourtResponse;
import com.g02.padel.shared.enums.CourtType;
import com.g02.padel.shared.enums.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;

/** Persistence slice: the filters and paging run as real queries against the Flyway schema. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
@Import(ListCourtsUseCase.class)
class ListCourtsUseCaseTest {

    private static final PageRequest BY_NAME = PageRequest.of(0, 20, Sort.by("name"));

    @Autowired
    private CourtRepository courtRepository;

    @Autowired
    private ClubRepository clubs;

    @Autowired
    private ListCourtsUseCase listCourts;

    @BeforeEach
    void setUp() {
        courtRepository.deleteAllInBatch();
        save(court(null, "A glass indoor", CourtType.GLASS, true, true));
        save(court(null, "B glass outdoor", CourtType.GLASS, false, true));
        save(court(null, "C wall", CourtType.WALL, false, true));
        save(court(null, "D glass inactive", CourtType.GLASS, false, false));
    }

    private void save(Court court) {
        court.setClub(clubs.defaultClub());
        courtRepository.save(court);
    }

    @Test
    void ownerSeesEveryCourtWithoutFilters() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), null, null, Role.OWNER, BY_NAME).map(CourtResponse::name))
                .containsExactly("A glass indoor", "B glass outdoor", "C wall", "D glass inactive");
    }

    @Test
    void filtersByType() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), CourtType.WALL, null, Role.OWNER, BY_NAME).map(CourtResponse::name))
                .containsExactly("C wall");
    }

    @Test
    void ownerFiltersByActive() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), null, false, Role.OWNER, BY_NAME).map(CourtResponse::name))
                .containsExactly("D glass inactive");
    }

    @Test
    void combinesFilters() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), CourtType.GLASS, true, Role.OWNER, BY_NAME).map(CourtResponse::name))
                .containsExactly("A glass indoor", "B glass outdoor");
    }

    @Test
    void pagesTheResult() {
        var page = listCourts.execute(clubs.defaultClub().getId(), null, null, Role.OWNER, PageRequest.of(1, 3, Sort.by("name")));

        assertThat(page.getTotalElements()).isEqualTo(4);
        assertThat(page.getTotalPages()).isEqualTo(2);
        assertThat(page.map(CourtResponse::name)).containsExactly("D glass inactive");
    }

    @Test
    void clientSeesOnlyActiveCourts() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), null, null, Role.CLIENT, BY_NAME).map(CourtResponse::name))
                .containsExactly("A glass indoor", "B glass outdoor", "C wall");
    }

    @Test
    void clientCannotRevealInactiveCourtsWithTheActiveFilter() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), null, false, Role.CLIENT, BY_NAME)).isEmpty();
    }

    @Test
    void clientFiltersStillApplyOnTopOfActiveOnly() {
        assertThat(listCourts.execute(clubs.defaultClub().getId(), CourtType.GLASS, null, Role.CLIENT, BY_NAME).map(CourtResponse::name))
                .containsExactly("A glass indoor", "B glass outdoor");
    }

    @Test
    void clientPageTotalsExcludeInactiveCourts() {
        var page = listCourts.execute(clubs.defaultClub().getId(), null, null, Role.CLIENT, PageRequest.of(0, 2, Sort.by("name")));

        assertThat(page.getTotalElements()).isEqualTo(3);
        assertThat(page.getTotalPages()).isEqualTo(2);
    }
}
