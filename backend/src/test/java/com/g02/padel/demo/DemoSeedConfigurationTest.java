package com.g02.padel.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.user.UserRepository;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

/** The demo history never runs unless {@code app.seed-demo=true}. */
class DemoSeedConfigurationTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(DemoSeedConfiguration.class)
            .withBean(UserRepository.class, () -> mock(UserRepository.class))
            .withBean(ClubRepository.class, () -> mock(ClubRepository.class))
            .withBean(ClubMembershipRepository.class, () -> mock(ClubMembershipRepository.class))
            .withBean(CourtRepository.class, () -> mock(CourtRepository.class))
            .withBean(ScheduleRepository.class, () -> mock(ScheduleRepository.class))
            .withBean(BookingRepository.class, () -> mock(BookingRepository.class))
            .withBean(CourtDaySlotCalculator.class, () -> mock(CourtDaySlotCalculator.class))
            .withBean(PasswordEncoder.class, () -> mock(PasswordEncoder.class))
            .withBean(Clock.class, Clock::systemDefaultZone)
            .withBean(TransactionTemplate.class, () -> mock(TransactionTemplate.class));

    @Test
    void isOffByDefault() {
        runner.run(context -> assertThat(context).doesNotHaveBean(DemoHistorySeeder.class)
                .doesNotHaveBean(ApplicationRunner.class));
        runner.withPropertyValues("app.seed-demo=false")
                .run(context -> assertThat(context).doesNotHaveBean(DemoHistorySeeder.class));
    }

    @Test
    void registersTheSeederAndItsStartupRunnerWhenEnabled() {
        runner.withPropertyValues("app.seed-demo=true").run(context -> assertThat(context)
                .hasSingleBean(DemoHistorySeeder.class)
                .hasSingleBean(ApplicationRunner.class));
    }
}
