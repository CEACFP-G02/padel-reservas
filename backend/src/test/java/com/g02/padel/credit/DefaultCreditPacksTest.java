package com.g02.padel.credit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;

import com.g02.padel.club.Club;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

class DefaultCreditPacksTest {

    @Test
    void theDefaultPricesBySize() {
        assertThat(DefaultCreditPacks.PRICES).containsExactly(
                entry(5, new BigDecimal("75.00")),
                entry(10, new BigDecimal("140.00")),
                entry(15, new BigDecimal("195.00")),
                entry(20, new BigDecimal("240.00")));
    }

    @Test
    void forClubBuildsOneUnsavedPackPerSizeInThatClub() {
        Club club = new Club();

        List<CreditPack> packs = DefaultCreditPacks.forClub(club);

        assertThat(packs).extracting(CreditPack::getSize).containsExactly(5, 10, 15, 20);
        assertThat(packs).extracting(CreditPack::getPrice).containsExactlyElementsOf(DefaultCreditPacks.PRICES.values());
        assertThat(packs).allSatisfy(pack -> {
            assertThat(pack.getClub()).isSameAs(club);
            assertThat(pack.getId()).isNull();
        });
    }
}
