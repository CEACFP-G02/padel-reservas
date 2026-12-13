package com.g02.padel.stats;

import com.g02.padel.club.ActiveClub;
import com.g02.padel.stats.dto.DayOccupancyResponse;
import com.g02.padel.stats.dto.OccupancyStatsResponse;
import com.g02.padel.stats.usecase.GetDayOccupancy;
import com.g02.padel.stats.usecase.GetOccupancyStats;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/stats")
@PreAuthorize("hasRole('OWNER')")
public class StatsController {

    private final GetOccupancyStats getOccupancyStats;
    private final GetDayOccupancy getDayOccupancy;

    public StatsController(GetOccupancyStats getOccupancyStats, GetDayOccupancy getDayOccupancy) {
        this.getOccupancyStats = getOccupancyStats;
        this.getDayOccupancy = getDayOccupancy;
    }

    @GetMapping("/occupancy")
    public OccupancyStatsResponse occupancy(
            ActiveClub club,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam String groupBy,
            @RequestParam(required = false) Long courtId) {
        return getOccupancyStats.execute(club.id(), from, to, groupBy, courtId);
    }

    @GetMapping("/occupancy/day")
    public DayOccupancyResponse day(ActiveClub club,
                                    @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return getDayOccupancy.execute(club.id(), date);
    }
}
