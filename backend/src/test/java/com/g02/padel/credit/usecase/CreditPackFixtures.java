package com.g02.padel.credit.usecase;

import static com.g02.padel.club.ClubFixtures.barcelona;

import com.g02.padel.credit.CreditPack;
import java.math.BigDecimal;

public final class CreditPackFixtures {

    private CreditPackFixtures() {
    }

    /** A pack of Barcelona (club 1). */
    public static CreditPack pack(Long id, int size, String price) {
        CreditPack pack = new CreditPack();
        pack.setId(id);
        pack.setClub(barcelona());
        pack.setSize(size);
        pack.setPrice(new BigDecimal(price));
        return pack;
    }
}
