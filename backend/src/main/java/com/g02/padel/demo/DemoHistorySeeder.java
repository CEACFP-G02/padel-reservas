package com.g02.padel.demo;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.availability.SlotState;
import com.g02.padel.booking.Booking;
import com.g02.padel.booking.BookingRepository;
import com.g02.padel.booking.BookingSlot;
import com.g02.padel.club.ClubMembership;
import com.g02.padel.club.ClubMembershipRepository;
import com.g02.padel.club.ClubRepository;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.enums.Role;
import com.g02.padel.user.User;
import com.g02.padel.user.UserRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionOperations;

/**
 * Demo only (enabled by {@code app.seed-demo=true}, see {@link DemoSeedConfiguration}): fills the last 24 months, up
 * to yesterday, with CONFIRMED one-slot bookings of the demo client {@value #DEMO_EMAIL} over every active court with
 * a schedule of the default club. Only free slots are booked (schedule − blocks − existing bookings), at the schedule
 * price. Idempotent: nothing happens when the demo client already has bookings.
 */
public class DemoHistorySeeder {

    static final String DEMO_EMAIL = "demo@padel.test";
    static final int MONTHS = 24;

    private static final Logger log = LoggerFactory.getLogger(DemoHistorySeeder.class);

    private final UserRepository userRepository;
    private final ClubRepository clubRepository;
    private final ClubMembershipRepository membershipRepository;
    private final CourtRepository courtRepository;
    private final ScheduleRepository scheduleRepository;
    private final BookingRepository bookingRepository;
    private final CourtDaySlotCalculator calculator;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final TransactionOperations transactions;
    private final DemoBookingPlanner planner;

    public DemoHistorySeeder(UserRepository userRepository, ClubRepository clubRepository,
                             ClubMembershipRepository membershipRepository, CourtRepository courtRepository,
                             ScheduleRepository scheduleRepository, BookingRepository bookingRepository,
                             CourtDaySlotCalculator calculator, PasswordEncoder passwordEncoder, Clock clock,
                             TransactionOperations transactions, DemoBookingPlanner planner) {
        this.userRepository = userRepository;
        this.clubRepository = clubRepository;
        this.membershipRepository = membershipRepository;
        this.courtRepository = courtRepository;
        this.scheduleRepository = scheduleRepository;
        this.bookingRepository = bookingRepository;
        this.calculator = calculator;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.transactions = transactions;
        this.planner = planner;
    }

    /** Creates the demo history once; returns how many bookings were created (0 when already seeded). */
    public int seed() {
        User demo = userRepository.findByEmail(DEMO_EMAIL).orElseGet(
                () -> transactions.execute(status -> createDemoClient()));
        if (demo.getId() != null && bookingRepository.existsByUserId(demo.getId())) {
            log.info("Demo history already present for {}: nothing seeded", DEMO_EMAIL);
            return 0;
        }

        LocalDate today = LocalDate.now(clock);
        LocalDate from = today.minusMonths(MONTHS);
        LocalDate to = today.minusDays(1);
        int created = 0;
        // One transaction per month keeps the persistence context small.
        for (YearMonth month = YearMonth.from(from); !month.isAfter(YearMonth.from(to)); month = month.plusMonths(1)) {
            LocalDate start = month.atDay(1).isBefore(from) ? from : month.atDay(1);
            LocalDate end = month.atEndOfMonth().isAfter(to) ? to : month.atEndOfMonth();
            Integer saved = transactions.execute(status -> seedDays(demo, start, end));
            created += saved == null ? 0 : saved;
        }
        log.info("Demo history: created {} bookings for {} from {} to {}", created, DEMO_EMAIL, from, to);
        return created;
    }

    private int seedDays(User demo, LocalDate start, LocalDate end) {
        Long clubId = clubRepository.defaultClub().getId();
        List<Schedule> schedules = courtRepository.findByClubIdAndActiveTrue(clubId).stream()
                .map(Court::getId)
                .map(scheduleRepository::findByCourtId)
                .flatMap(Optional::stream)
                .toList();
        List<Booking> bookings = new ArrayList<>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            for (Schedule schedule : schedules) {
                for (SlotState slot : planner.pick(date, calculator.statesOf(schedule, date))) {
                    bookings.add(booking(demo, schedule, date, slot));
                }
            }
        }
        if (!bookings.isEmpty()) {
            bookingRepository.saveAll(bookings);
        }
        return bookings.size();
    }

    private Booking booking(User demo, Schedule schedule, LocalDate date, SlotState slot) {
        Booking booking = new Booking();
        booking.setCourt(schedule.getCourt());
        booking.setUser(demo);
        booking.setDate(date);
        booking.setStatus(BookingStatus.CONFIRMED);
        booking.setCreatedAt(planner.bookedAt(date));
        booking.addSlot(BookingSlot.of(slot.start(), slot.end(), schedule.getPrice()));
        return booking;
    }

    /** A member of the default club with a random password: it is not meant to log in. */
    private User createDemoClient() {
        User user = new User();
        user.setEmail(DEMO_EMAIL);
        user.setName("Cliente Demo");
        user.setRole(Role.CLIENT);
        user.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        User saved = userRepository.save(user);
        membershipRepository.save(ClubMembership.of(saved, clubRepository.defaultClub()));
        return saved;
    }
}
