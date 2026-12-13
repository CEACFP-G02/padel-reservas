package com.g02.padel.shared.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationState;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Runs the Flyway migrations against a real PostgreSQL and boots the context with
 * {@code ddl-auto=validate}: the context only starts if the JPA entities match the migrated schema.
 */
@SpringBootTest
@Testcontainers
class FlywayPostgresIntegrationTest {

    private static final String DEFAULT_CLUB = "(SELECT id FROM club WHERE is_default)";

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    void appliesEveryMigrationSuccessfully() {
        MigrationInfo[] applied = flyway.info().applied();

        assertThat(applied).isNotEmpty();
        assertThat(applied).allSatisfy(m -> assertThat(m.getState()).isEqualTo(MigrationState.SUCCESS));
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(Arrays.stream(applied).map(m -> m.getVersion().getVersion()))
                .containsExactly("1", "2", "3", "4", "5", "6", "7", "8", "9");
    }

    @Test
    void createsTheDomainTables() {
        List<String> tables = jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);

        assertThat(tables).contains(
                "app_user", "court", "schedule", "opening_hours", "booking", "booking_slot", "court_block",
                "credit_pack", "payment_method", "credit_transaction", "club", "club_membership");
    }

    @Test
    void storesMoneyAsDecimal8Scale2() {
        assertMoneyColumn("booking", "total_price");
        assertMoneyColumn("booking_slot", "price");
        assertMoneyColumn("credit_pack", "price");
    }

    @Test
    void seedsTheFourCreditPacks() {
        assertFourPacks("Barcelona");
        assertFourPacks("Valencia");
    }

    private void assertFourPacks(String club) {
        List<Map<String, Object>> packs = jdbc.queryForList("SELECT pack_size, price FROM credit_pack "
                + "WHERE club_id = (SELECT id FROM club WHERE name = ?) ORDER BY pack_size", club);

        assertThat(packs).extracting(row -> row.get("pack_size")).containsExactly(5, 10, 15, 20);
        assertThat(packs).extracting(row -> ((BigDecimal) row.get("price")).toPlainString())
                .containsExactly("75.00", "140.00", "195.00", "240.00");
    }

    @Test
    void onlyAllowsTheFourPackSizesOnceEachAndNonNegativePrices() {
        assertThatThrownBy(() -> jdbc.update("INSERT INTO credit_pack (club_id, pack_size, price) "
                + "SELECT id, 7, 10.00 FROM club WHERE is_default"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO credit_pack (club_id, pack_size, price) "
                + "SELECT id, 5, 10.00 FROM club WHERE is_default"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE credit_pack SET price = -1 WHERE pack_size = 5"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void storesOnlyTheSafeCardFieldsOfAPaymentMethod() {
        List<String> columns = jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'payment_method'", String.class);

        assertThat(columns).containsExactlyInAnyOrder("id", "user_id", "brand", "last4", "exp_month", "exp_year",
                "gateway_token", "is_default", "active", "created_at");
    }

    @Test
    void storesAnAuditableCreditLedger() {
        List<String> columns = jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'credit_transaction'",
                String.class);
        assertThat(columns).containsExactlyInAnyOrder("id", "user_id", "type", "credits", "amount", "pack_size",
                "payment_method_id", "charge_reference", "created_at", "booking_id", "club_id");

        var amount = jdbc.queryForMap("""
                SELECT data_type, numeric_precision, numeric_scale, is_nullable FROM information_schema.columns
                WHERE table_name = 'credit_transaction' AND column_name = 'amount'""");
        // Money of a purchase; empty for a consumption.
        assertThat(amount).containsEntry("data_type", "numeric").containsEntry("numeric_precision", 8)
                .containsEntry("numeric_scale", 2).containsEntry("is_nullable", "YES");
    }

    @Test
    void recordsHowABookingWasPaid() {
        List<String> columns = jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'booking'", String.class);
        assertThat(columns).contains("credits_used", "amount_charged", "payment_method_id", "charge_reference");
        var amount = jdbc.queryForMap("""
                SELECT data_type, numeric_precision, numeric_scale, is_nullable FROM information_schema.columns
                WHERE table_name = 'booking' AND column_name = 'amount_charged'""");
        // Null: an owner manual booking, or one made before payments existed.
        assertThat(amount).containsEntry("data_type", "numeric").containsEntry("numeric_precision", 8)
                .containsEntry("numeric_scale", 2).containsEntry("is_nullable", "YES");
    }

    @Test
    void recordsTheRefundOfACancelledBooking() {
        List<String> columns = jdbc.queryForList(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'booking'", String.class);
        assertThat(columns).contains("refunded_credits", "refunded_amount", "refund_reference", "refunded_at");
        var amount = jdbc.queryForMap("""
                SELECT data_type, numeric_precision, numeric_scale, is_nullable FROM information_schema.columns
                WHERE table_name = 'booking' AND column_name = 'refunded_amount'""");
        // Null until a paid booking is cancelled.
        assertThat(amount).containsEntry("data_type", "numeric").containsEntry("numeric_precision", 8)
                .containsEntry("numeric_scale", 2).containsEntry("is_nullable", "YES");
    }

    @Test
    void persistsRefundTransactionsAndTheLedgerSumIsTheBalance() {
        inRolledBackTransaction(() -> {
            long booking = aBooking("v8-ledger@padel.test");
            long user = jdbc.queryForObject("SELECT user_id FROM booking WHERE id = ?", Long.class, booking);
            jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, amount, pack_size, club_id) "
                    + "VALUES (?, 'PURCHASE', 5, 20.00, 5, " + DEFAULT_CLUB + ")", user);
            jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, booking_id, club_id) "
                    + "VALUES (?, 'CONSUMPTION', -2, ?, " + DEFAULT_CLUB + ")", user, booking);
            jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, booking_id, club_id) "
                    + "VALUES (?, 'REFUND', 2, ?, " + DEFAULT_CLUB + ")", user, booking);
            jdbc.update("UPDATE booking SET status = 'CANCELLED', refunded_credits = 2, refunded_amount = 0.00, "
                    + "refunded_at = CURRENT_TIMESTAMP WHERE id = ?", booking);

            assertThat(jdbc.queryForObject("SELECT SUM(credits) FROM credit_transaction WHERE user_id = ?",
                    Long.class, user)).isEqualTo(5);
            assertThat(jdbc.queryForObject("SELECT credits FROM credit_transaction WHERE type = 'REFUND' "
                    + "AND booking_id = ?", Integer.class, booking)).isEqualTo(2);
        });
    }

    @Test
    void aRefundMustAddCredits() {
        inRolledBackTransaction(() -> {
            long booking = aBooking("v8-positive@padel.test");
            long user = jdbc.queryForObject("SELECT user_id FROM booking WHERE id = ?", Long.class, booking);

            assertThatThrownBy(() -> jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, booking_id, club_id) "
                    + "VALUES (?, 'REFUND', 0, ?, " + DEFAULT_CLUB + ")", user, booking))
                    .isInstanceOf(DataIntegrityViolationException.class);
        });
    }

    @Test
    void aRefundMustReferenceTheBooking() {
        inRolledBackTransaction(() -> {
            long booking = aBooking("v8-booking@padel.test");
            long user = jdbc.queryForObject("SELECT user_id FROM booking WHERE id = ?", Long.class, booking);

            assertThatThrownBy(() -> jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, club_id) "
                    + "VALUES (?, 'REFUND', 1, " + DEFAULT_CLUB + ")", user))
                    .isInstanceOf(DataIntegrityViolationException.class);
        });
    }

    @Test
    void stillRejectsAnUnknownTransactionType() {
        inRolledBackTransaction(() -> {
            long booking = aBooking("v8-type@padel.test");
            long user = jdbc.queryForObject("SELECT user_id FROM booking WHERE id = ?", Long.class, booking);

            assertThatThrownBy(() -> jdbc.update("INSERT INTO credit_transaction (user_id, type, credits, club_id) "
                    + "VALUES (?, 'BONUS', 1, " + DEFAULT_CLUB + ")", user))
                    .isInstanceOf(DataIntegrityViolationException.class);
        });
    }

    /** A client with a booking on a fresh court; returns the booking id. */
    private long aBooking(String email) {
        jdbc.update("INSERT INTO app_user (email, password_hash, name, role) VALUES (?, 'x', 'V8', 'CLIENT')", email);
        long user = jdbc.queryForObject("SELECT id FROM app_user WHERE email = ?", Long.class, email);
        jdbc.update("INSERT INTO court (name, type, club_id) VALUES (?, 'GLASS', " + DEFAULT_CLUB + ")", "V8 " + email);
        long court = jdbc.queryForObject("SELECT id FROM court WHERE name = ?", Long.class, "V8 " + email);
        jdbc.update("INSERT INTO booking (court_id, user_id, date, status, total_price) "
                + "VALUES (?, ?, CURRENT_DATE, 'CONFIRMED', 16.00)", court, user);
        return jdbc.queryForObject("SELECT id FROM booking WHERE user_id = ?", Long.class, user);
    }

    private void inRolledBackTransaction(Runnable work) {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            status.setRollbackOnly();
            work.run();
        });
    }

    private void assertMoneyColumn(String table, String name) {
        var column = jdbc.queryForMap("""
                SELECT data_type, numeric_precision, numeric_scale, is_nullable FROM information_schema.columns
                WHERE table_name = ? AND column_name = ?""", table, name);

        assertThat(column).containsEntry("is_nullable", "NO").containsEntry("data_type", "numeric")
                .containsEntry("numeric_precision", 8)
                .containsEntry("numeric_scale", 2);
    }
}
