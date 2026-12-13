package com.g02.padel.club;

public final class ClubFixtures {

    private ClubFixtures() {
    }

    /** The default club, as unit tests stub it. */
    public static Club barcelona() {
        Club club = new Club();
        club.setId(1L);
        club.setName("Barcelona");
        club.setDefault(true);
        return club;
    }
}
