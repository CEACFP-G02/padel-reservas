package com.g02.padel.credit;

import com.g02.padel.club.Club;
import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The four packs every new club starts with, at the prices V4 and V9 seeded (those migrations keep their literals). */
public final class DefaultCreditPacks {

    /** Price by pack size, in size order. */
    public static final Map<Integer, BigDecimal> PRICES;

    static {
        Map<Integer, BigDecimal> prices = new LinkedHashMap<>();
        prices.put(5, new BigDecimal("75.00"));
        prices.put(10, new BigDecimal("140.00"));
        prices.put(15, new BigDecimal("195.00"));
        prices.put(20, new BigDecimal("240.00"));
        PRICES = Collections.unmodifiableMap(prices);
    }

    private DefaultCreditPacks() {
    }

    /** New, unsaved packs of this club, one per size. */
    public static List<CreditPack> forClub(Club club) {
        return PRICES.entrySet().stream().map(price -> {
            CreditPack pack = new CreditPack();
            pack.setClub(club);
            pack.setSize(price.getKey());
            pack.setPrice(price.getValue());
            return pack;
        }).toList();
    }
}
