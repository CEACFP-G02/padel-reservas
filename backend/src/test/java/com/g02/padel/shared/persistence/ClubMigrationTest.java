package com.g02.padel.shared.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * V9 over a database that already has data, on PostgreSQL (production) and H2 (the other tests): everything moves to
 * the default club. Also covers the constraints that {@code ddl-auto=validate} does not check.
 */
@Testcontainers
class ClubMigrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    /** Each call gives a new empty database. */
    enum Engine {
        POSTGRESQL {
            @Override
            DriverManagerDataSource newDatabase() {
                String name = "v9_" + UUID.randomUUID().toString().replace("-", "");
                new JdbcTemplate(new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(),
                        POSTGRES.getPassword())).execute("CREATE DATABASE " + name);
                String url = "jdbc:postgresql://" + POSTGRES.getHost() + ":"
                        + POSTGRES.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT) + "/" + name;
                return new DriverManagerDataSource(url, POSTGRES.getUsername(), POSTGRES.getPassword());
            }
        },
        H2 {
            @Override
            DriverManagerDataSource newDatabase() {
                return new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=PostgreSQL;"
                        + "DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1", "sa", "");
            }
        };

        abstract DriverManagerDataSource newDatabase();
    }

    private JdbcTemplate jdbc;

    @ParameterizedTest
    @EnumSource
    void createsBarcelonaAsTheOnlyDefaultClubAndValencia(Engine engine) {
        migrateWithExistingData(engine);

        assertThat(jdbc.queryForList("SELECT name FROM club WHERE active ORDER BY name", String.class))
                .containsExactly("Barcelona", "Valencia");
        assertThat(jdbc.queryForList("SELECT name FROM club WHERE is_default", String.class))
                .containsExactly("Barcelona");
        assertThat(count("club WHERE created_at IS NULL")).isZero();
    }

    @ParameterizedTest
    @EnumSource
    void movesEveryCourtAndCreditTransactionToBarcelonaAndLeavesValenciaEmpty(Engine engine) {
        migrateWithExistingData(engine);

        assertThat(count("court WHERE club_id = " + club("Barcelona"))).isEqualTo(2);
        // The owner's transaction (made before being promoted) moves too.
        assertThat(count("credit_transaction WHERE club_id = " + club("Barcelona"))).isEqualTo(2);
        assertThat(count("booking")).isEqualTo(1);
        assertThat(count("court WHERE club_id = " + club("Valencia"))).isZero();
        assertThat(count("credit_transaction WHERE club_id = " + club("Valencia"))).isZero();
        assertThat(count("club_membership WHERE club_id = " + club("Valencia"))).isZero();
    }

    @ParameterizedTest
    @EnumSource
    void keepsThePacksOfBarcelonaAsTheyWereAndSeedsTheDefaultOnesInValencia(Engine engine) {
        jdbc = new JdbcTemplate(engine.newDatabase());
        migrateTo("8");
        jdbc.update("UPDATE credit_pack SET price = 130.50 WHERE pack_size = 10");
        List<Long> ids = jdbc.queryForList("SELECT id FROM credit_pack ORDER BY pack_size", Long.class);

        migrateTo("9");

        assertThat(jdbc.queryForList("SELECT id FROM credit_pack WHERE club_id = ? ORDER BY pack_size", Long.class,
                club("Barcelona"))).isEqualTo(ids);
        assertThat(prices("Barcelona")).containsExactly("75.00", "130.50", "195.00", "240.00");
        assertThat(jdbc.queryForList("SELECT pack_size FROM credit_pack WHERE club_id = ? ORDER BY pack_size",
                Integer.class, club("Valencia"))).containsExactly(5, 10, 15, 20);
        assertThat(prices("Valencia")).containsExactly("75.00", "140.00", "195.00", "240.00");
    }

    @ParameterizedTest
    @EnumSource
    void makesEveryClientButNoOwnerAMemberOfBarcelona(Engine engine) {
        migrateWithExistingData(engine);

        assertThat(jdbc.queryForList("SELECT u.email FROM club_membership m JOIN app_user u ON u.id = m.user_id "
                + "WHERE m.club_id = ? ORDER BY u.email", String.class, club("Barcelona")))
                .containsExactly("ana@padel.test", "demo@padel.test", "inactive@padel.test");
        assertThat(count("club_membership")).isEqualTo(3);
    }

    @ParameterizedTest
    @EnumSource
    void courtNamesAreUniqueWithinAClubOnly(Engine engine) {
        migrateWithExistingData(engine);

        insertCourt("Court 1", club("Valencia"));

        assertThatThrownBy(() -> insertCourt("Court 1", club("Valencia")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @EnumSource
    void packSizesAreUniqueWithinAClubOnlyAndStillLimitedToTheFourSizes(Engine engine) {
        migrateWithExistingData(engine);
        jdbc.update("INSERT INTO club (name) VALUES ('Madrid')");

        insertPack(5, club("Madrid"));

        assertThatThrownBy(() -> insertPack(5, club("Madrid"))).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertPack(7, club("Madrid"))).isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @EnumSource
    void aClientCanJoinSeveralClubsButEachOnlyOnce(Engine engine) {
        migrateWithExistingData(engine);

        insertMembership(user("ana@padel.test"), club("Valencia"));

        assertThatThrownBy(() -> insertMembership(user("ana@padel.test"), club("Valencia")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @EnumSource
    void theClubIsMandatoryAndMustExist(Engine engine) {
        migrateWithExistingData(engine);
        long ana = user("ana@padel.test");

        for (Long invalid : new Long[] {null, 999_999L}) {
            assertThatThrownBy(() -> insertCourt("Court 9", invalid))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("UPDATE credit_pack SET club_id = ?", invalid))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("UPDATE credit_transaction SET club_id = ?", invalid))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> insertMembership(ana, invalid))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
        assertThatThrownBy(() -> insertMembership(999_999L, club("Valencia")))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO club (name) VALUES ('Barcelona')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** Two courts, an owner and three clients, two purchases and a booking, all created before V9. */
    private void migrateWithExistingData(Engine engine) {
        jdbc = new JdbcTemplate(engine.newDatabase());
        migrateTo("8");
        jdbc.update("INSERT INTO app_user (email, password_hash, name, role, active) VALUES "
                + "('owner@padel.test', 'x', 'Owner', 'OWNER', TRUE), ('ana@padel.test', 'x', 'Ana', 'CLIENT', TRUE), "
                + "('inactive@padel.test', 'x', 'Old', 'CLIENT', FALSE), "
                + "('demo@padel.test', 'x', 'Demo', 'CLIENT', TRUE)");
        jdbc.update("INSERT INTO court (name, type, active) VALUES ('Court 1', 'GLASS', TRUE), "
                + "('Court 2', 'WALL', FALSE)");
        jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, amount, pack_size) "
                + "SELECT id, 'PURCHASE', 5, 75.00, 5 FROM app_user WHERE name IN ('Owner', 'Ana')");
        jdbc.update("INSERT INTO booking (court_id, user_id, date, status, total_price) SELECT c.id, u.id, "
                + "CURRENT_DATE, 'CONFIRMED', 16.00 FROM court c, app_user u WHERE c.name = 'Court 1' AND u.name = 'Ana'");
        migrateTo("9");
    }

    private void migrateTo(String version) {
        Flyway.configure().dataSource(jdbc.getDataSource()).locations("classpath:db/migration").target(version)
                .load().migrate();
    }

    private void insertCourt(String name, Long clubId) {
        jdbc.update("INSERT INTO court (name, type, club_id) VALUES (?, 'GLASS', ?)", name, clubId);
    }

    private void insertPack(int size, Long clubId) {
        jdbc.update("INSERT INTO credit_pack (pack_size, price, club_id) VALUES (?, 10.00, ?)", size, clubId);
    }

    private void insertMembership(Long userId, Long clubId) {
        jdbc.update("INSERT INTO club_membership (user_id, club_id) VALUES (?, ?)", userId, clubId);
    }

    private Long club(String name) {
        return jdbc.queryForObject("SELECT id FROM club WHERE name = ?", Long.class, name);
    }

    private Long user(String email) {
        return jdbc.queryForObject("SELECT id FROM app_user WHERE email = ?", Long.class, email);
    }

    private long count(String from) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + from, Long.class);
    }

    private List<String> prices(String clubName) {
        return jdbc.queryForList("SELECT price FROM credit_pack WHERE club_id = ? ORDER BY pack_size",
                BigDecimal.class, club(clubName)).stream().map(BigDecimal::toPlainString).toList();
    }
}
