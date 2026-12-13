package com.g02.padel.club;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.g02.padel.court.Court;
import com.g02.padel.credit.CreditPack;
import com.g02.padel.credit.CreditPackRepository;
import com.g02.padel.credit.CreditTransaction;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.shared.enums.CreditTransactionType;
import com.g02.padel.user.User;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Credit is bought, spent and refunded within one club. Ana is a member of two, with 5 credits in Barcelona only. */
@WithMockUser(username = ClubIntegrationSupport.CLIENT, roles = "CLIENT")
class CreditClubIsolationIntegrationTest extends ClubIntegrationSupport {

    private static final LocalDate DATE = LocalDate.now().plusDays(10);

    @Autowired
    private CreditPackRepository packs;
    @Autowired
    private CreditTransactionRepository transactions;
    @Autowired
    private ObjectMapper mapper;

    private Club barcelona;
    private Club valencia;
    private Court valenciaCourt;
    private CreditPack valenciaPack;
    private User ana;

    @BeforeEach
    void setUp() {
        barcelona = clubs.defaultClub();
        valencia = newClub(true);
        valenciaCourt = openCourt(valencia, "16.00");
        valenciaPack = new CreditPack();
        valenciaPack.setClub(valencia);
        valenciaPack.setSize(10);
        valenciaPack.setPrice(new BigDecimal("99.00"));
        valenciaPack = packs.save(valenciaPack);
        ana = newClient(CLIENT, barcelona, valencia);
        giveCredits(barcelona, 5);
    }

    @Test
    void barcelonaCreditCannotPayInValencia() throws Exception {
        in(valencia, bookValencia(null)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message")
                .value("paymentMethodId is required to pay the 1 slot not covered by credits"));

        in(valencia, bookValencia(addCard())).andExpect(status().isCreated())
                .andExpect(jsonPath("$.payment.creditsUsed").value(0))
                .andExpect(jsonPath("$.payment.amountCharged").value(16.00));
        balanceIs(barcelona, 5);
        balanceIs(valencia, 0);
    }

    @Test
    void aBookingSpendsAndItsRefundReturnsTheCreditOfTheCourtsClub() throws Exception {
        giveCredits(valencia, 3);

        String created = in(valencia, bookValencia(null)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.payment.creditsUsed").value(1))
                .andReturn().getResponse().getContentAsString();
        balanceIs(valencia, 2);
        balanceIs(barcelona, 5);

        in(valencia, delete("/api/v1/bookings/" + mapper.readTree(created).get("id").asLong()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refund.credits").value(1));
        balanceIs(valencia, 3);
        balanceIs(barcelona, 5);
        in(valencia, get("/api/v1/credit/transactions"))
                .andExpect(jsonPath("$.content[*].type").value(contains("REFUND", "CONSUMPTION", "PURCHASE")));
        in(barcelona, get("/api/v1/credit/transactions"))
                .andExpect(jsonPath("$.content[*].type").value(contains("PURCHASE")));
    }

    @Test
    void aPackIsBoughtInItsOwnClubAndItsCreditsStayThere() throws Exception {
        String purchase = "{ \"packId\": %d, \"paymentMethodId\": %d }".formatted(valenciaPack.getId(), addCard());

        in(barcelona, json(post("/api/v1/credit/purchases"), purchase)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Credit pack " + valenciaPack.getId() + " not found"));
        in(valencia, json(post("/api/v1/credit/purchases"), purchase)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.balance").value(10))
                .andExpect(jsonPath("$.transaction.amount").value(99.00));

        balanceIs(valencia, 10);
        balanceIs(barcelona, 5);
    }

    @Test
    void withoutHeaderCreditIsThatOfTheDefaultClub() throws Exception {
        giveCredits(valencia, 3);

        mvc.perform(get("/api/v1/credit/balance")).andExpect(jsonPath("$.balance").value(5));
    }

    @Test
    void aNonMemberSeesNoCreditOfTheClub() throws Exception {
        Club other = newClub(true);

        in(other, get("/api/v1/credit/balance")).andExpect(status().isNotFound());
        in(other, get("/api/v1/credit/transactions")).andExpect(status().isNotFound());
        in(other, get("/api/v1/credit-packs")).andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = OWNER, roles = "OWNER")
    void packsAreListedAndPricedPerClub() throws Exception {
        String url = "/api/v1/credit-packs/" + valenciaPack.getId();

        in(valencia, get("/api/v1/credit-packs"))
                .andExpect(jsonPath("$[*].id").value(contains(valenciaPack.getId().intValue())));
        in(barcelona, get("/api/v1/credit-packs")).andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[*].id").value(not(hasItem(valenciaPack.getId().intValue()))));

        in(barcelona, json(patch(url), "{ \"price\": 1.00 }")).andExpect(status().isNotFound());
        assertThat(valenciaPack.getPrice()).isEqualByComparingTo("99.00");
        in(valencia, json(patch(url), "{ \"price\": 89.00 }")).andExpect(status().isOk())
                .andExpect(jsonPath("$.price").value(89.00));
    }

    private void balanceIs(Club club, int credits) throws Exception {
        in(club, get("/api/v1/credit/balance")).andExpect(status().isOk())
                .andExpect(jsonPath("$.balance").value(credits));
    }

    private MockHttpServletRequestBuilder bookValencia(Long cardId) {
        return json(post("/api/v1/bookings"), """
                { "courtId": %d, "date": "%s", "slots": [ { "start": "08:00", "end": "09:00" } ], "paymentMethodId": %s }
                """.formatted(valenciaCourt.getId(), DATE, cardId));
    }

    private Long addCard() throws Exception {
        String card = mvc.perform(json(post("/api/v1/payment-methods"), """
                        { "cardNumber": "4242 4242 4242 4242", "expiry": "%s", "holder": "Ana" }
                        """.formatted(YearMonth.now().plusYears(2))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return mapper.readTree(card).get("id").asLong();
    }

    private void giveCredits(Club club, int credits) {
        CreditTransaction purchase = new CreditTransaction();
        purchase.setUser(ana);
        purchase.setClub(club);
        purchase.setType(CreditTransactionType.PURCHASE);
        purchase.setCredits(credits);
        purchase.setAmount(new BigDecimal("0.00"));
        purchase.setPackSize(credits);
        purchase.setCreatedAt(LocalDateTime.now(ZoneOffset.UTC).minusDays(1));
        transactions.save(purchase);
    }
}
