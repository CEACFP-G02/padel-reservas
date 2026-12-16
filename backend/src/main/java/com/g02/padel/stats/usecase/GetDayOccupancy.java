package com.g02.padel.stats.usecase;

import com.g02.padel.availability.CourtDaySlotCalculator;
import com.g02.padel.availability.SlotState;
import com.g02.padel.availability.SlotStatus;
import com.g02.padel.court.Court;
import com.g02.padel.court.CourtRepository;
import com.g02.padel.schedule.ScheduleRepository;
import com.g02.padel.stats.dto.CourtSlot;
import com.g02.padel.stats.dto.CourtSlotStatus;
import com.g02.padel.stats.dto.DayOccupancyResponse;
import com.g02.padel.stats.dto.SlotOccupancy;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC: occupancy of one day, row by row across every active court of a club. Rows are the union of all courts' slot
 * boundaries, so courts with different opening ranges or slot lengths line up; each court shows the state of its
 * schedule slot containing the row ({@code CLOSED} where it has none). Totals count each court's own slots once.
 */
@Service
public class GetDayOccupancy {

    private final CourtRepository courtRepository;
    private final ScheduleRepository scheduleRepository;
    private final CourtDaySlotCalculator calculator;

    public GetDayOccupancy(CourtRepository courtRepository, ScheduleRepository scheduleRepository,
                           CourtDaySlotCalculator calculator) {
        this.courtRepository = courtRepository;
        this.scheduleRepository = scheduleRepository;
        this.calculator = calculator;
    }

    @Transactional(readOnly = true)
    public DayOccupancyResponse execute(Long clubId, LocalDate date) {
        List<CourtStates> courts = courtRepository.findByClubIdAndActiveTrue(clubId).stream()
                .sorted(Comparator.comparing(Court::getId))
                .map(court -> new CourtStates(court, scheduleRepository.findByCourtId(court.getId())
                        .map(schedule -> calculator.statesOf(schedule, date))
                        .orElse(List.of())))
                .toList();

        TreeSet<LocalTime> boundaries = new TreeSet<>();
        courts.forEach(c -> c.states().forEach(s -> {
            boundaries.add(s.start());
            boundaries.add(s.end());
        }));

        List<SlotOccupancy> rows = new ArrayList<>();
        LocalTime start = null;
        for (LocalTime end : boundaries) {
            if (start != null) {
                SlotOccupancy row = row(courts, start, end);
                if (row.courts().stream().anyMatch(c -> c.status() != CourtSlotStatus.CLOSED)) {
                    rows.add(row);
                }
            }
            start = end;
        }

        long available = courts.stream().flatMap(c -> c.states().stream())
                .filter(s -> s.status() != SlotStatus.BLOCKED).count();
        long booked = courts.stream().flatMap(c -> c.states().stream())
                .filter(s -> s.status() == SlotStatus.BOOKED).count();
        return new DayOccupancyResponse(date, available, booked, rows);
    }

    private static SlotOccupancy row(List<CourtStates> courts, LocalTime start, LocalTime end) {
        List<CourtSlot> states = courts.stream()
                .map(c -> new CourtSlot(c.court().getId(), c.court().getName(), c.statusIn(start, end)))
                .toList();
        int open = (int) states.stream()
                .filter(s -> s.status() == CourtSlotStatus.FREE || s.status() == CourtSlotStatus.BOOKED).count();
        int booked = (int) states.stream().filter(s -> s.status() == CourtSlotStatus.BOOKED).count();
        return new SlotOccupancy(start, end, open, booked, states);
    }

    private record CourtStates(Court court, List<SlotState> states) {

        /** The state of the schedule slot containing {@code [start, end)}, or CLOSED. */
        CourtSlotStatus statusIn(LocalTime start, LocalTime end) {
            return states.stream()
                    .filter(s -> !s.start().isAfter(start) && !s.end().isBefore(end))
                    .findFirst()
                    .map(s -> CourtSlotStatus.valueOf(s.status().name()))
                    .orElse(CourtSlotStatus.CLOSED);
        }
    }
}
