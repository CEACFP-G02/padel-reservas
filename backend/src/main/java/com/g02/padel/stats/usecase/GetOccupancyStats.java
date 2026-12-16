package com.g02.padel.stats.usecase;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.availability.SlotStatus;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.courtblock.CourtBlock;
import com.g02.padel.courtblock.CourtBlockRepository;
import com.g02.padel.schedule.Schedule;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.stats.BookedSlotsRepository;
import com.g02.padel.stats.DailyBookedSlots;
import com.g02.padel.stats.dto.OccupancyItem;
import com.g02.padel.stats.dto.OccupancyStatsResponse;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC: occupancy (booked / available slots) per day or month over a range, for every active court of a club or one of
 * them. Available slots are computed arithmetically from each court's current schedule — slots per weekday × how many
 * of that weekday fall in the period — minus the slots blocked in the period; booked slots come from one grouped
 * query.
 */
@Service
public class GetOccupancyStats {

    static final int MAX_MONTHS = 24;

    private final CourtRepository courtRepository;
    private final ScheduleRepository scheduleRepository;
    private final CourtBlockRepository courtBlockRepository;
    private final BookedSlotsRepository bookedSlotsRepository;
    private final CourtDaySlotCalculator calculator;

    public GetOccupancyStats(CourtRepository courtRepository, ScheduleRepository scheduleRepository,
                             CourtBlockRepository courtBlockRepository, BookedSlotsRepository bookedSlotsRepository,
                             CourtDaySlotCalculator calculator) {
        this.courtRepository = courtRepository;
        this.scheduleRepository = scheduleRepository;
        this.courtBlockRepository = courtBlockRepository;
        this.bookedSlotsRepository = bookedSlotsRepository;
        this.calculator = calculator;
    }

    /**
     * @throws IllegalArgumentException a bad {@code groupBy}, {@code from > to} or a range over 24 months (400)
     * @throws NotFoundException        a {@code courtId} that is not in the club (404)
     */
    @Transactional(readOnly = true)
    public OccupancyStatsResponse execute(Long clubId, LocalDate from, LocalDate to, String groupBy, Long courtId) {
        Grouping grouping = Grouping.of(groupBy);
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("from must not be after to");
        }
        if (to.isAfter(from.plusMonths(MAX_MONTHS).minusDays(1))) {
            throw new IllegalArgumentException("The range must not exceed " + MAX_MONTHS + " months");
        }
        List<Court> courts = courtId == null
                ? courtRepository.findByClubIdAndActiveTrue(clubId)
                : List.of(courtRepository.findByIdAndClubId(courtId, clubId)
                        .orElseThrow(() -> NotFoundException.of("Court", courtId)));

        List<Period> periods = grouping.periods(from, to);
        for (Court court : courts) {
            Optional<Schedule> schedule = scheduleRepository.findByCourtId(court.getId());
            schedule.ifPresent(s -> addAvailable(periods, s, from, to));
        }
        List<DailyBookedSlots> booked = courtId == null
                ? bookedSlotsRepository.countActiveCourtsPerDate(clubId, from, to)
                : bookedSlotsRepository.countCourtPerDate(courtId, from, to);
        for (DailyBookedSlots day : booked) {
            periods.stream().filter(p -> p.contains(day.date())).forEach(p -> p.booked += day.slots());
        }

        return new OccupancyStatsResponse(grouping.name().toLowerCase(), from, to,
                periods.stream().map(Period::toItem).toList());
    }

    /** Adds a court's schedule slots of each period, minus the slots its blocks remove. */
    private void addAvailable(List<Period> periods, Schedule schedule, LocalDate from, LocalDate to) {
        int[] slotsPerWeekday = new int[7];
        for (DayOfWeek day : DayOfWeek.values()) {
            slotsPerWeekday[day.ordinal()] = calculator.slotCount(schedule, day);
        }
        for (Period period : periods) {
            for (DayOfWeek day : DayOfWeek.values()) {
                period.available += (long) slotsPerWeekday[day.ordinal()] * countOf(day, period.start, period.end);
            }
        }
        courtBlockRepository.findByCourtIdAndDateBetween(schedule.getCourt().getId(), from, to).stream()
                .map(CourtBlock::getDate)
                .distinct()
                .forEach(date -> {
                    long blocked = calculator.statesOf(schedule, date).stream()
                            .filter(s -> s.status() == SlotStatus.BLOCKED)
                            .count();
                    periods.stream().filter(p -> p.contains(date)).forEach(p -> p.available -= blocked);
                });
    }

    /** How many {@code day}s fall in {@code [start, end]}, without iterating the days. */
    static long countOf(DayOfWeek day, LocalDate start, LocalDate end) {
        long days = ChronoUnit.DAYS.between(start, end) + 1;
        int offset = Math.floorMod(day.getValue() - start.getDayOfWeek().getValue(), 7);
        return days / 7 + (offset < days % 7 ? 1 : 0);
    }

    private enum Grouping {
        DAY, MONTH;

        static Grouping of(String value) {
            if ("day".equals(value)) {
                return DAY;
            }
            if ("month".equals(value)) {
                return MONTH;
            }
            throw new IllegalArgumentException("groupBy must be day or month");
        }

        /** Every period of the range, in order; months are clipped to the range. */
        List<Period> periods(LocalDate from, LocalDate to) {
            List<Period> periods = new ArrayList<>();
            if (this == DAY) {
                for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
                    periods.add(new Period(date.toString(), date, date));
                }
                return periods;
            }
            for (YearMonth month = YearMonth.from(from); !month.isAfter(YearMonth.from(to)); month = month.plusMonths(1)) {
                LocalDate start = month.atDay(1).isBefore(from) ? from : month.atDay(1);
                LocalDate end = month.atEndOfMonth().isAfter(to) ? to : month.atEndOfMonth();
                periods.add(new Period(month.toString(), start, end));
            }
            return periods;
        }
    }

    /** A period being accumulated. */
    private static final class Period {
        private final String label;
        private final LocalDate start;
        private final LocalDate end;
        private long available;
        private long booked;

        Period(String label, LocalDate start, LocalDate end) {
            this.label = label;
            this.start = start;
            this.end = end;
        }

        boolean contains(LocalDate date) {
            return !date.isBefore(start) && !date.isAfter(end);
        }

        OccupancyItem toItem() {
            double occupancy = available <= 0 ? 0.0
                    : BigDecimal.valueOf(booked).divide(BigDecimal.valueOf(available), 3, RoundingMode.HALF_UP)
                    .min(BigDecimal.ONE).doubleValue();
            return new OccupancyItem(label, available, booked, occupancy);
        }
    }
}
