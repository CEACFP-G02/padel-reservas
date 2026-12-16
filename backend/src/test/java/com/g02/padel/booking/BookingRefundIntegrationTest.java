package com.g02.padel.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.credit.CreditTransaction;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.credit.gateway.MockPaymentGateway;
import com.g02.padel.schedule.OpeningHours;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.enums.CourtType;
import com.g02.padel.shared.enums.CreditTransactionType;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/**
 * DELETE /bookings/{id} refunds what the booking paid (docs/api.md, "Cancel"), through the real use case, ledger,
 * mocked gateway and database. NOT @Transactional, like ClientBookingPaymentIntegrationTest: each request commits
 * or rolls back for real, so a failed refund leaving nothing behind is observed as in production.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@WithMockUser(username = BookingRefundIntegrationTest.PAYER, roles = "CLIENT")
class BookingRefundIntegrationTest {

    static final String PAYER = "booking-refund-it-client@padel.test";
    private static final String OWNER = "booking-refund-it-owner@padel.test";
    private static final LocalDate DATE = LocalDate.now().plusDays(10);
    private static final String EXPIRY = YearMonth.now().plusYears(2).toString();

    @Autowired
    private MockMvc mvc;
    @Autowired
    private ObjectMapper json;
    @Autowired
    private UserRepository users;
    @Autowired
    private ClubRepository clubs;
    @Autowired
    private ClubMembershipRepository memberships;
    @Autowired
    private CourtRepository courts;
    @Autowired
    private ScheduleRepository schedules;
    @Autowired
    private CreditTransactionRepository transactions;
    @Autowired
    private JdbcTemplate jdbc;
    @SpyBean
    private MockPaymentGateway gateway;

    private User payer;
    private Court court;

    @BeforeEach
    void setUp() {
        payer = newUser(PAYER, Role.CLIENT);
        newUser(OWNER, Role.OWNER);
        court = new Court();
        court.setClub(clubs.defaultClub());
        court.setName("Court " + UUID.randomUUID());
        court.setType(CourtType.GLASS);
        court = courts.save(court);
        Schedule schedule = new Schedule();
        schedule.setCourt(court);
        schedule.setSlotMinutes(60);
        schedule.setPrice(new BigDecimal("16.50"));
        OpeningHours hours = new OpeningHours();
        hours.setDayOfWeek(DATE.getDayOfWeek());
        hours.setOpenTime(LocalTime.of(8, 0));
        hours.setCloseTime(LocalTime.of(12, 0));
        schedule.addOpeningHours(hours);
        schedules.save(schedule);
    }

    @AfterEach
    void cleanUp() {
        String ids = "SELECT id FROM app_user WHERE email IN ('" + PAYER + "', '" + OWNER + "')";
        jdbc.update("DELETE FROM credit_transaction WHERE user_id IN (" + ids + ")");
        jdbc.update("DELETE FROM booking_slot WHERE booking_id IN (SELECT id FROM booking WHERE court_id = ?)",
                court.getId());
        jdbc.update("DELETE FROM booking WHERE court_id = ?", court.getId());
        jdbc.update("DELETE FROM payment_method WHERE user_id IN (" + ids + ")");
        jdbc.update("DELETE FROM opening_hours WHERE schedule_id IN (SELECT id FROM schedule WHERE court_id = ?)",
                court.getId());
        jdbc.update("DELETE FROM schedule WHERE court_id = ?", court.getId());
        jdbc.update("DELETE FROM court WHERE id = ?", court.getId());
        jdbc.update("DELETE FROM club_membership WHERE user_id IN (" + ids + ")");
        jdbc.update("DELETE FROM app_user WHERE id IN (" + ids + ")");
    }

    @Test
    void cancellingACreditsOnlyBookingGivesTheCreditsBackAsARefundTransaction() throws Exception {
        giveCredits(3);
        long id = book(null, "10:00", "11:00", "11:00", "12:00");
        balanceIs(1);

        mvc.perform(delete("/api/v1/bookings/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.refund.credits").value(2))
                .andExpect(jsonPath("$.refund.amount").value(0.00))
                .andExpect(jsonPath("$.refund.reference").doesNotExist())
                .andExpect(jsonPath("$.refund.refundedAt").isNotEmpty());

        balanceIs(3);
        mvc.perform(get("/api/v1/credit/transactions"))
                .andExpect(jsonPath("$.content[0].type").value("REFUND"))
                .andExpect(jsonPath("$.content[0].credits").value(2))
                .andExpect(jsonPath("$.content[0].amount").doesNotExist());
        verify(gateway, never()).refund(any(), any());
        assertThat(refundRowsOf(id)).isEqualTo(1);
        assertThat(ledgerSum()).isEqualTo(3);
    }

    @Test
    void cancellingAMixedPaymentRefundsTheCreditsAndTheExactCardAmount() throws Exception {
        giveCredits(1);
        long card = addCard();
        String created = mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON)
                        .content(body(card, "10:00", "11:00", "11:00", "12:00")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode booking = json.readTree(created);
        long id = booking.get("id").asLong();
        String charge = booking.get("payment").get("chargeReference").asText();

        mvc.perform(delete("/api/v1/bookings/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refund.credits").value(1))
                .andExpect(jsonPath("$.refund.amount").value(16.50))
                .andExpect(jsonPath("$.refund.reference").value(org.hamcrest.Matchers.startsWith("re_mock_")));

        verify(gateway).refund(charge, new BigDecimal("16.50"));
        balanceIs(1);
        String stored = jdbc.queryForObject("SELECT refund_reference FROM booking WHERE id = ?", String.class, id);
        assertThat(stored).startsWith("re_mock_");
        assertThat(jdbc.queryForObject("SELECT refunded_amount FROM booking WHERE id = ?", BigDecimal.class, id))
                .isEqualByComparingTo("16.50");
    }

    @Test
    void theRefundIsVisibleWhenReadingTheBookingAndInMyBookings() throws Exception {
        giveCredits(1);
        long id = book(null, "10:00", "11:00");
        mvc.perform(delete("/api/v1/bookings/" + id)).andExpect(status().isOk());

        mvc.perform(get("/api/v1/bookings/" + id))
                .andExpect(jsonPath("$.refund.credits").value(1));
        mvc.perform(get("/api/v1/me/bookings"))
                .andExpect(jsonPath("$.content[0].id").value(id))
                .andExpect(jsonPath("$.content[0].refund.credits").value(1));
    }

    @Test
    void aGatewayFailureIs502AndRollsEverythingBack() throws Exception {
        giveCredits(1);
        long card = addCard();
        long id = json.readTree(mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON)
                        .content(body(card, "10:00", "11:00", "11:00", "12:00")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
        doThrow(new IllegalStateException("gateway down")).when(gateway).refund(any(), any());

        mvc.perform(delete("/api/v1/bookings/" + id))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.message").value("Refund failed: the booking was not cancelled"));

        mvc.perform(get("/api/v1/bookings/" + id))
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.refund").doesNotExist());
        balanceIs(0);
        assertThat(refundRowsOf(id)).isZero();
        assertThat(jdbc.queryForObject("SELECT refunded_at FROM booking WHERE id = ?", Object.class, id)).isNull();
    }

    @Test
    void cancellingTwiceRefundsOnlyOnce() throws Exception {
        giveCredits(1);
        long id = book(null, "10:00", "11:00");

        mvc.perform(delete("/api/v1/bookings/" + id)).andExpect(status().isOk());
        mvc.perform(delete("/api/v1/bookings/" + id))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Booking " + id + " is CANCELLED"));

        assertThat(refundRowsOf(id)).isEqualTo(1);
        balanceIs(1);
    }

    @Test
    void anOwnerManualBookingPaidNothingSoItsCancellationRefundsNothing() throws Exception {
        giveCredits(2);
        String created = mvc.perform(post("/api/v1/bookings").with(user(OWNER).roles("OWNER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, "10:00", "11:00").replace(" }", ", \"clientId\": " + payer.getId() + " }")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        mvc.perform(delete("/api/v1/bookings/" + id).with(user(OWNER).roles("OWNER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.refund").doesNotExist());

        assertThat(refundRowsOf(id)).isZero();
        verify(gateway, never()).refund(any(), any());
        balanceIs(2);
    }

    @Test
    void theOwnerCancellingAClientsBookingRefundsTheClient() throws Exception {
        giveCredits(2);
        long id = book(null, "10:00", "11:00");

        mvc.perform(delete("/api/v1/bookings/" + id).with(user(OWNER).roles("OWNER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refund.credits").value(1));

        balanceIs(2);
    }

    @Test
    void reschedulingAPaidBookingNeverMovesMoney() throws Exception {
        giveCredits(1);
        long id = book(null, "10:00", "11:00");

        mvc.perform(patch("/api/v1/bookings/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, "08:00", "09:00", "09:00", "10:00")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("The new slots cost 33.00 but the booking paid 16.50: "
                        + "rescheduling cannot charge or refund money"));
        mvc.perform(patch("/api/v1/bookings/" + id).contentType(MediaType.APPLICATION_JSON)
                        .content(body(null, "08:00", "09:00")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slots[0].start").value("08:00"))
                .andExpect(jsonPath("$.totalPrice").value(16.50));

        balanceIs(0);
        verify(gateway, never()).refund(any(), any());
    }

    private long refundRowsOf(long bookingId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM credit_transaction WHERE type = 'REFUND' AND booking_id = ?",
                Long.class, bookingId);
    }

    private long ledgerSum() {
        return jdbc.queryForObject("SELECT COALESCE(SUM(credits), 0) FROM credit_transaction WHERE user_id = ?",
                Long.class, payer.getId());
    }

    private void balanceIs(long credits) throws Exception {
        mvc.perform(get("/api/v1/credit/balance").with(user(PAYER).roles("CLIENT")))
                .andExpect(jsonPath("$.balance").value(credits));
        assertThat(ledgerSum()).isEqualTo(credits);
    }

    private long book(Long paymentMethodId, String... times) throws Exception {
        String response = mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON)
                        .content(body(paymentMethodId, times)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response).get("id").asLong();
    }

    private String body(Long paymentMethodId, String... times) {
        StringBuilder slots = new StringBuilder();
        for (int i = 0; i < times.length; i += 2) {
            slots.append(i == 0 ? "" : ", ")
                    .append("{ \"start\": \"%s\", \"end\": \"%s\" }".formatted(times[i], times[i + 1]));
        }
        return "{ \"courtId\": %d, \"date\": \"%s\", \"slots\": [ %s ]%s }".formatted(court.getId(), DATE, slots,
                paymentMethodId == null ? "" : ", \"paymentMethodId\": " + paymentMethodId);
    }

    private long addCard() throws Exception {
        String response = mvc.perform(post("/api/v1/payment-methods").contentType(MediaType.APPLICATION_JSON)
                        .content("{ \"cardNumber\": \"4242 4242 4242 4242\", \"expiry\": \"" + EXPIRY
                                + "\", \"holder\": \"Ana López\" }"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response).get("id").asLong();
    }

    /** Credits as if a pack had been bought (the purchase flow itself is covered by CreditIntegrationTest). */
    private void giveCredits(int credits) {
        CreditTransaction purchase = new CreditTransaction();
        purchase.setUser(payer);
        purchase.setClub(clubs.defaultClub());
        purchase.setType(CreditTransactionType.PURCHASE);
        purchase.setCredits(credits);
        purchase.setAmount(new BigDecimal("0.00"));
        purchase.setPackSize(credits);
        transactions.save(purchase);
    }

    private User newUser(String email, Role role) {
        User user = new User();
        user.setEmail(email);
        user.setName("User " + email);
        user.setPasswordHash("x");
        user.setRole(role);
        user = users.save(user);
        if (role == Role.CLIENT) {
            memberships.save(ClubMembership.of(user, clubs.defaultClub()));
        }
        return user;
    }
}
