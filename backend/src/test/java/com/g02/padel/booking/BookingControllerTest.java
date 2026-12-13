package com.g02.padel.booking;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.g02.padel.booking.dto.BookingCreatedResponse;
import com.g02.padel.booking.dto.BookingPaymentResponse;
import com.g02.padel.booking.dto.BookingRefundResponse;
import com.g02.padel.booking.dto.BookingResponse;
import com.g02.padel.booking.dto.BookingSlotResponse;
import com.g02.padel.booking.dto.CreateBookingRequest;
import com.g02.padel.booking.dto.RescheduleBookingRequest;
import com.g02.padel.booking.dto.TimeSlotRequest;
import com.g02.padel.booking.usecase.CancelBookingUseCase;
import com.g02.padel.booking.usecase.CreateBookingUseCase;
import com.g02.padel.booking.usecase.GetBookingUseCase;
import com.g02.padel.booking.usecase.GetMyBookingsUseCase;
import com.g02.padel.booking.usecase.ListBookingsUseCase;
import com.g02.padel.booking.usecase.RescheduleBookingUseCase;
import com.g02.padel.club.ActiveClub;
import com.g02.padel.club.ResolveActiveClub;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.shared.exception.NotFoundException;
import com.g02.padel.shared.exception.PaymentDeclinedException;
import com.g02.padel.shared.exception.PaymentGatewayException;
import com.g02.padel.shared.exception.SlotNotAvailableException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** HTTP contract of /api/v1/bookings (docs/api.md#bookings--apiv1bookings), use cases mocked. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@WithMockUser(username = "ana@padel.test", roles = "CLIENT")
class BookingControllerTest {

    /** The active club. */
    private static final Long CLUB = 10L;

    static final LocalDate DATE = LocalDate.now().plusDays(7);
    static final String CREATE_BODY = """
            { "courtId": 3, "date": "%s", "slots": [ { "start": "07:00", "end": "08:00" } ], "clientId": 42 }
            """.formatted(DATE);
    static final BookingResponse BOOKING = new BookingResponse(5001L, 3L, "Court 3", 42L, "Demo Client", DATE,
            BookingStatus.CONFIRMED, new BigDecimal("16.00"), Instant.parse("2026-05-30T10:15:00Z"),
            List.of(new BookingSlotResponse(LocalTime.of(7, 0), LocalTime.of(8, 0), new BigDecimal("16.00"))));
    static final String BOOKING_JSON = """
            {
              "id": 5001,
              "courtId": 3,
              "courtName": "Court 3",
              "userId": 42,
              "userName": "Demo Client",
              "date": "%s",
              "status": "CONFIRMED",
              "totalPrice": 16.00,
              "createdAt": "2026-05-30T10:15:00Z",
              "slots": [ { "start": "07:00", "end": "08:00", "price": 16.00 } ]
            }
            """.formatted(DATE);

    @Autowired
    MockMvc mvc;

    @MockBean
    CreateBookingUseCase createBooking;
    @MockBean
    ListBookingsUseCase listBookings;
    @MockBean
    GetBookingUseCase getBooking;
    @MockBean
    GetMyBookingsUseCase getMyBookings;
    @MockBean
    CancelBookingUseCase cancelBooking;
    @MockBean
    RescheduleBookingUseCase rescheduleBooking;

    @MockBean
    private ResolveActiveClub resolveActiveClub;

    @BeforeEach
    void theActiveClub() {
        when(resolveActiveClub.execute(any(), any(), any())).thenReturn(new ActiveClub(CLUB));
    }

    @Test
    void createReturns201WithTheDocsShape() throws Exception {
        var request = new CreateBookingRequest(3L, DATE,
                List.of(new TimeSlotRequest(LocalTime.of(7, 0), LocalTime.of(8, 0))), 42L, null);
        when(createBooking.execute(CLUB, "ana@padel.test", request)).thenReturn(new BookingCreatedResponse(BOOKING, null));

        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY))
                .andExpect(status().isCreated())
                .andExpect(content().json(BOOKING_JSON, true));
    }

    @Test
    void aClientsCreateAlsoSaysHowItWasPaid() throws Exception {
        var request = new CreateBookingRequest(3L, DATE,
                List.of(new TimeSlotRequest(LocalTime.of(7, 0), LocalTime.of(8, 0))), null, 7L);
        when(createBooking.execute(CLUB, "ana@padel.test", request)).thenReturn(new BookingCreatedResponse(BOOKING,
                new BookingPaymentResponse(0, 1, new BigDecimal("16.00"), 7L, "ch_mock_1")));

        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content("""
                        { "courtId": 3, "date": "%s", "slots": [ { "start": "07:00", "end": "08:00" } ],
                          "paymentMethodId": 7 }
                        """.formatted(DATE)))
                .andExpect(status().isCreated())
                .andExpect(content().json(BOOKING_JSON.replaceFirst("\\}\\s*$", """
                        , "payment": { "creditsUsed": 0, "slotsChargedInMoney": 1, "amountCharged": 16.00,
                                       "paymentMethodId": 7, "chargeReference": "ch_mock_1" } }
                        """), true));
    }

    @Test
    void aDeclinedChargeIs402() throws Exception {
        when(createBooking.execute(eq(CLUB), eq("ana@padel.test"), any()))
                .thenThrow(new PaymentDeclinedException("Payment declined: the booking was not made"));

        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY))
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.status").value(402))
                .andExpect(jsonPath("$.message").value("Payment declined: the booking was not made"));
    }

    @Test
    void createValidatesTheBody() throws Exception {
        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content("""
                        { "date": "2020-01-01", "slots": [ { "start": "07:00" } ] }
                        """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.courtId").exists())
                .andExpect(jsonPath("$.fieldErrors.date").exists())
                .andExpect(jsonPath("$.fieldErrors['slots[0].end']").exists());
        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content("""
                        { "courtId": 3, "date": "%s", "slots": [] }
                        """.formatted(DATE)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.slots").exists());
        verify(createBooking, never()).execute(any(), any(), any());
    }

    @Test
    void aTakenSlotIs409() throws Exception {
        when(createBooking.execute(eq(CLUB), eq("ana@padel.test"), any()))
                .thenThrow(new SlotNotAvailableException("07:00-08:00 is not available on court 3"));

        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message").value("07:00-08:00 is not available on court 3"));
    }

    @Test
    void aPastOrClosedSlotIs400AndAMissingCourt404() throws Exception {
        when(createBooking.execute(eq(CLUB), eq("ana@padel.test"), any()))
                .thenThrow(new IllegalArgumentException("07:00-08:00 is outside the schedule of court 3"))
                .thenThrow(NotFoundException.of("Court", 3L));

        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("07:00-08:00 is outside the schedule of court 3"));
        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithAnonymousUser
    void anonymousCallersCannotBook() throws Exception {
        mvc.perform(post("/api/v1/bookings").contentType(MediaType.APPLICATION_JSON).content(CREATE_BODY))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void myBookingsIsAPageOfTheCallersBookings() throws Exception {
        when(getMyBookings.execute(eq(CLUB), eq("ana@padel.test"), eq(BookingStatus.CONFIRMED), eq(DATE), eq(DATE.plusDays(7)),
                any(Pageable.class))).thenReturn(new PageImpl<>(List.of(BOOKING), PageRequest.of(0, 20), 1));

        mvc.perform(get("/api/v1/me/bookings").param("status", "CONFIRMED")
                        .param("from", DATE.toString()).param("to", DATE.plusDays(7).toString()))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        { "content": [ %s ], "page": 0, "size": 20, "totalElements": 1, "totalPages": 1 }
                        """.formatted(BOOKING_JSON), true));
    }

    @Test
    @WithMockUser(username = "owner@padel.test", roles = "OWNER")
    void theOwnerListsEveryBookingButHasNoOwnList() throws Exception {
        when(listBookings.execute(eq(CLUB), eq(DATE), eq(3L), eq(42L), eq(BookingStatus.CONFIRMED), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(BOOKING), PageRequest.of(0, 20), 1));

        mvc.perform(get("/api/v1/bookings").param("date", DATE.toString()).param("courtId", "3")
                        .param("userId", "42").param("status", "CONFIRMED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(5001));
        mvc.perform(get("/api/v1/me/bookings")).andExpect(status().isForbidden());
    }

    @Test
    void aClientCannotListEveryBooking() throws Exception {
        mvc.perform(get("/api/v1/bookings")).andExpect(status().isForbidden());
        verify(listBookings, never()).execute(any(), any(), any(), any(), any(), any());
    }

    @Test
    void getOneReturnsTheBookingOr404() throws Exception {
        when(getBooking.execute(CLUB, 5001L, "ana@padel.test")).thenReturn(BOOKING);
        when(getBooking.execute(CLUB, 5002L, "ana@padel.test")).thenThrow(NotFoundException.of("Booking", 5002L));

        mvc.perform(get("/api/v1/bookings/5001")).andExpect(status().isOk()).andExpect(content().json(BOOKING_JSON, true));
        mvc.perform(get("/api/v1/bookings/5002")).andExpect(status().isNotFound());
    }

    static final BookingResponse CANCELLED_WITH_REFUND = new BookingResponse(5001L, 3L, "Court 3", 42L,
            "Demo Client", DATE, BookingStatus.CANCELLED, new BigDecimal("16.00"),
            Instant.parse("2026-05-30T10:15:00Z"),
            List.of(new BookingSlotResponse(LocalTime.of(7, 0), LocalTime.of(8, 0), new BigDecimal("16.00"))),
            new BookingRefundResponse(1, new BigDecimal("16.00"), "re_mock_1", Instant.parse("2026-06-01T08:00:00Z")));

    @Test
    void cancelIs200WithTheCancelledBookingAndItsRefund() throws Exception {
        when(cancelBooking.execute(CLUB, 5001L, "ana@padel.test")).thenReturn(CANCELLED_WITH_REFUND);

        mvc.perform(delete("/api/v1/bookings/5001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.refund.credits").value(1))
                .andExpect(jsonPath("$.refund.amount").value(16.00))
                .andExpect(jsonPath("$.refund.reference").value("re_mock_1"))
                .andExpect(jsonPath("$.refund.refundedAt").value("2026-06-01T08:00:00Z"));

        verify(cancelBooking).execute(CLUB, 5001L, "ana@padel.test");
    }

    @Test
    void aBookingWithoutARefundHasNoRefundObject() throws Exception {
        when(getBooking.execute(CLUB, 5001L, "ana@padel.test")).thenReturn(BOOKING);

        mvc.perform(get("/api/v1/bookings/5001")).andExpect(jsonPath("$.refund").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("refund"))));
    }

    @Test
    @WithMockUser(username = "owner@padel.test", roles = "OWNER")
    void theOwnerCancelsTooAndGetsTheRefundedBooking() throws Exception {
        when(cancelBooking.execute(CLUB, 5001L, "owner@padel.test")).thenReturn(CANCELLED_WITH_REFUND);

        mvc.perform(delete("/api/v1/bookings/5001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refund.reference").value("re_mock_1"));
    }

    @Test
    @WithAnonymousUser
    void cancellingAnonymouslyIs401AndNothingIsCancelled() throws Exception {
        mvc.perform(delete("/api/v1/bookings/5001")).andExpect(status().isUnauthorized());

        verify(cancelBooking, never()).execute(any(), any(), any());
    }

    @Test
    void aFailedRefundIs502WithTheDocsMessage() throws Exception {
        doThrow(new PaymentGatewayException("Refund failed: the booking was not cancelled",
                new IllegalStateException("down")))
                .when(cancelBooking).execute(CLUB, 5001L, "ana@padel.test");

        mvc.perform(delete("/api/v1/bookings/5001"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.status").value(502))
                .andExpect(jsonPath("$.error").value("Bad Gateway"))
                .andExpect(jsonPath("$.message").value("Refund failed: the booking was not cancelled"));
    }

    @Test
    void reschedulingAPaidBookingToAnotherTotalIs400WithTheDocsMessage() throws Exception {
        String message = "The new slots cost 33.00 but the booking paid 16.50: "
                + "rescheduling cannot charge or refund money";
        when(rescheduleBooking.execute(eq(CLUB), any(), any(), any())).thenThrow(new IllegalArgumentException(message));

        mvc.perform(patch("/api/v1/bookings/5001").contentType(MediaType.APPLICATION_JSON).content(
                        "{ \"date\": \"%s\", \"slots\": [ { \"start\": \"07:00\", \"end\": \"08:00\" } ] }"
                                .formatted(DATE)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(message));
    }

    @Test
    void cancellingTooLateIs409WithTheDocsMessage() throws Exception {
        doThrow(new ConflictException("Bookings can only be cancelled or changed at least 24 hours before they start"))
                .when(cancelBooking).execute(CLUB, 5001L, "ana@padel.test");

        mvc.perform(delete("/api/v1/bookings/5001"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error").value("Conflict"))
                .andExpect(jsonPath("$.message")
                        .value("Bookings can only be cancelled or changed at least 24 hours before they start"))
                .andExpect(jsonPath("$.path").value("/api/v1/bookings/5001"));
    }

    @Test
    void rescheduleReturnsTheMovedBooking() throws Exception {
        var request = new RescheduleBookingRequest(null, DATE,
                List.of(new TimeSlotRequest(LocalTime.of(7, 0), LocalTime.of(8, 0))));
        when(rescheduleBooking.execute(CLUB, 5001L, "ana@padel.test", request)).thenReturn(BOOKING);

        mvc.perform(patch("/api/v1/bookings/5001").contentType(MediaType.APPLICATION_JSON).content("""
                        { "date": "%s", "slots": [ { "start": "07:00", "end": "08:00" } ] }
                        """.formatted(DATE)))
                .andExpect(status().isOk())
                .andExpect(content().json(BOOKING_JSON, true));
    }

    @Test
    void reschedulingIntoATakenSlotIs409AndAnInvalidBodyIs400() throws Exception {
        when(rescheduleBooking.execute(eq(CLUB), eq(5001L), eq("ana@padel.test"), any()))
                .thenThrow(new SlotNotAvailableException("07:00-08:00 is not available on court 3"));

        mvc.perform(patch("/api/v1/bookings/5001").contentType(MediaType.APPLICATION_JSON).content("""
                        { "date": "%s", "slots": [ { "start": "07:00", "end": "08:00" } ] }
                        """.formatted(DATE)))
                .andExpect(status().isConflict());
        mvc.perform(patch("/api/v1/bookings/5001").contentType(MediaType.APPLICATION_JSON).content("""
                        { "slots": [] }
                        """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.date").exists())
                .andExpect(jsonPath("$.fieldErrors.slots").exists());
    }
}
