package com.g02.padel.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.credit.CreditTransaction;
import com.g02.padel.credit.CreditTransactionRepository;
import com.g02.padel.credit.PaymentMethod;
import com.g02.padel.credit.PaymentMethodRepository;
import com.g02.padel.shared.enums.CardBrand;
import com.g02.padel.shared.enums.CreditTransactionType;
import com.g02.padel.shared.enums.Role;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** Create → get → patch → delete through the real use cases and database. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "owner@padel.test", roles = "OWNER")
class UserCrudIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private ObjectMapper json;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ClubMembershipRepository memberships;
    @Autowired
    private ClubRepository clubs;
    @Autowired
    private PaymentMethodRepository cards;
    @Autowired
    private CreditTransactionRepository transactions;

    @Test
    void ownerManagesAClientThroughItsLifecycle() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 8);
        String created = mvc.perform(post("/api/v1/users").contentType(MediaType.APPLICATION_JSON).content("""
                        { "name": "Ana %s", "email": "Ana.%s@Padel.test", "password": "s3cret-pass", "role": "OWNER" }
                        """.formatted(tag, tag)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("ana." + tag + "@padel.test"))
                .andExpect(jsonPath("$.phone").isEmpty())
                .andExpect(jsonPath("$.active").value(true))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();
        assertThat(userRepository.findById(id).orElseThrow().getRole()).isEqualTo(Role.CLIENT);
        assertThat(memberships.findByUserId(id)).singleElement()
                .satisfies(m -> assertThat(m.getClub().getName()).isEqualTo("Barcelona"));

        mvc.perform(get("/api/v1/users").param("search", tag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(id));

        mvc.perform(patch("/api/v1/users/" + id).contentType(MediaType.APPLICATION_JSON).content("{ \"phone\": \"600000000\" }"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Ana " + tag))
                .andExpect(jsonPath("$.phone").value("600000000"));

        mvc.perform(delete("/api/v1/users/" + id)).andExpect(status().isNoContent());

        mvc.perform(get("/api/v1/users/" + id)).andExpect(status().isNotFound());
        assertThat(memberships.findByUserId(id)).isEmpty();
    }

    @Test
    void creatingAClientWhoAlreadyExistsReturnsThatClientUnchanged() throws Exception {
        String body = """
                { "name": "Ana", "email": "dup.%s@padel.test", "password": "s3cret-pass" }
                """.formatted(UUID.randomUUID());
        String first = mvc.perform(post("/api/v1/users").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();

        mvc.perform(post("/api/v1/users").contentType(MediaType.APPLICATION_JSON)
                        .content(body.replace("dup.", "DUP.").replace("Ana", "Other")))
                .andExpect(status().isCreated())
                .andExpect(content().json(first, true));
        assertThat(memberships.findByUserId(json.readTree(first).get("id").asLong())).hasSize(1);
    }

    @Test
    void creatingAClientWithTheEmailOfAnOwnerIsAConflict() throws Exception {
        User owner = saved(Role.OWNER);

        mvc.perform(post("/api/v1/users").contentType(MediaType.APPLICATION_JSON).content("""
                        { "name": "Ana", "email": "%s", "password": "s3cret-pass" }
                        """.formatted(owner.getEmail())))
                .andExpect(status().isConflict());
    }

    @Test
    void aClientWithOnlyASavedCardIsDeactivatedAndKept() throws Exception {
        User client = member();
        PaymentMethod card = new PaymentMethod();
        card.setUser(client);
        card.setBrand(CardBrand.VISA);
        card.setLast4("4242");
        card.setExpMonth(12);
        card.setExpYear(2099);
        card.setGatewayToken("tok_" + UUID.randomUUID());
        card.setActive(false);
        cards.save(card);

        isDeactivatedWhenDeleted(client);
    }

    @Test
    void aClientWithOnlyCreditIsDeactivatedAndKept() throws Exception {
        User client = member();
        CreditTransaction purchase = new CreditTransaction();
        purchase.setUser(client);
        purchase.setClub(clubs.defaultClub());
        purchase.setType(CreditTransactionType.PURCHASE);
        purchase.setCredits(5);
        purchase.setAmount(new BigDecimal("75.00"));
        purchase.setPackSize(5);
        transactions.save(purchase);

        isDeactivatedWhenDeleted(client);
    }

    private void isDeactivatedWhenDeleted(User client) throws Exception {
        mvc.perform(delete("/api/v1/users/" + client.getId())).andExpect(status().isNoContent());
        userRepository.flush();

        mvc.perform(get("/api/v1/users/" + client.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
        mvc.perform(patch("/api/v1/users/" + client.getId()).contentType(MediaType.APPLICATION_JSON)
                        .content("{ \"active\": true }"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));
    }

    private User member() {
        User client = saved(Role.CLIENT);
        memberships.save(ClubMembership.of(client, clubs.defaultClub()));
        return client;
    }

    private User saved(Role role) {
        User user = new User();
        user.setName("Someone");
        user.setEmail(UUID.randomUUID() + "@padel.test");
        user.setPasswordHash("$2a$hash");
        user.setRole(role);
        return userRepository.save(user);
    }

    @Test
    void ownerAccountsAreNotClients() throws Exception {
        var owner = new User();
        owner.setName("Olga");
        owner.setEmail("olga." + UUID.randomUUID() + "@padel.test");
        owner.setPasswordHash("$2a$hash");
        owner.setRole(Role.OWNER);
        long id = userRepository.save(owner).getId();

        mvc.perform(get("/api/v1/users/" + id)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/users/" + id)).andExpect(status().isNotFound());
    }
}
