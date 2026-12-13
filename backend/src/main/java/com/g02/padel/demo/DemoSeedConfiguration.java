package com.g02.padel.demo;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.user.UserRepository;
import java.time.Clock;
import java.util.Random;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

/** Demo history on startup, only with {@code app.seed-demo=true}. Never enable it in production. */
@Configuration
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
public class DemoSeedConfiguration {

    /** Fixed seed: the same database gets the same demo history. */
    private static final long SEED = 42L;

    @Bean
    DemoHistorySeeder demoHistorySeeder(UserRepository users, ClubRepository clubs,
                                        ClubMembershipRepository memberships, CourtRepository courts,
                                        ScheduleRepository schedules,
                                        BookingRepository bookings, CourtDaySlotCalculator calculator,
                                        PasswordEncoder passwordEncoder, Clock clock,
                                        TransactionTemplate transactions) {
        return new DemoHistorySeeder(users, clubs, memberships, courts, schedules, bookings, calculator,
                passwordEncoder, clock, transactions,
                new DemoBookingPlanner(new DemoOccupancyModel(), new Random(SEED)));
    }

    @Bean
    ApplicationRunner seedDemoHistory(DemoHistorySeeder seeder) {
        return args -> seeder.seed();
    }
}
