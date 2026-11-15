package com.g02.padel.booking;

import com.g02.padel.court.Court;
import com.g02.padel.credit.PaymentMethod;
import com.g02.padel.shared.enums.BookingStatus;
import com.g02.padel.shared.exception.ConflictException;
import com.g02.padel.user.User;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Entity
@Table(name = "booking")
@Getter
@Setter
@NoArgsConstructor
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "court_id", nullable = false)
    private Court court;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    private LocalDate date;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private BookingStatus status = BookingStatus.CONFIRMED;

    @Column(name = "total_price", nullable = false, precision = 8, scale = 2)
    private BigDecimal totalPrice = new BigDecimal("0.00");

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "cancelled_at")
    private LocalDateTime cancelledAt;

    /** Credits a client's booking consumed; null when not paid in the app (owner manual booking). */
    @Column(name = "credits_used")
    private Integer creditsUsed;

    /** Money charged to the card for the slots credits did not cover; null when not paid in the app. */
    @Column(name = "amount_charged", precision = 8, scale = 2)
    private BigDecimal amountCharged;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_method_id")
    private PaymentMethod paymentMethod;

    @Column(name = "charge_reference", length = 100)
    private String chargeReference;

    /** Credits given back when this booking was cancelled; null until a paid booking is cancelled. */
    @Column(name = "refunded_credits")
    private Integer refundedCredits;

    /** Money refunded to the card when this booking was cancelled; null until a paid booking is cancelled. */
    @Column(name = "refunded_amount", precision = 8, scale = 2)
    private BigDecimal refundedAmount;

    /** The gateway's reference of the money refund; null when no money was refunded. */
    @Column(name = "refund_reference", length = 100)
    private String refundReference;

    /** UTC; null until a paid booking is cancelled. */
    @Column(name = "refunded_at")
    private LocalDateTime refundedAt;

    @OneToMany(mappedBy = "booking", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("startTime")
    private List<BookingSlot> slots = new ArrayList<>();

    /** Adds a priced slot; the total is always the sum of the slot price snapshots. */
    public void addSlot(BookingSlot slot) {
        slots.add(slot);
        slot.setBooking(this);
        totalPrice = slots.stream().map(BookingSlot::getPrice).reduce(new BigDecimal("0.00"), BigDecimal::add);
    }

    /**
     * Moves a confirmed booking to {@code newDate} with {@code newSlots}, replacing the old ones. Rescheduling never
     * moves money: a booking paid in the app only moves to slots that cost what it paid.
     *
     * @throws IllegalArgumentException a paid booking whose new slots cost something else (400)
     */
    public void reschedule(LocalDate newDate, List<BookingSlot> newSlots) {
        requireConfirmed();
        BigDecimal newTotal = newSlots.stream().map(BookingSlot::getPrice)
                .reduce(new BigDecimal("0.00"), BigDecimal::add);
        if (paidInTheApp() && newTotal.compareTo(totalPrice) != 0) {
            throw new IllegalArgumentException("The new slots cost " + newTotal + " but the booking paid "
                    + totalPrice + ": rescheduling cannot charge or refund money");
        }
        date = newDate;
        slots.clear();
        newSlots.forEach(this::addSlot);
    }

    /** Soft-cancel: the booking is kept with status CANCELLED, freeing its slots. */
    public void cancel(LocalDateTime now) {
        requireConfirmed();
        status = BookingStatus.CANCELLED;
        cancelledAt = now;
    }

    /** A client's booking paid with credits and/or the card; an OWNER manual booking was not. */
    public boolean paidInTheApp() {
        return creditsUsed != null;
    }

    public LocalDateTime startsAt() {
        return date.atTime(slots.stream().map(BookingSlot::getStartTime).min(Comparator.naturalOrder())
                .orElseThrow());
    }

    /** @throws ConflictException unless the booking is CONFIRMED */
    public void requireConfirmed() {
        if (status != BookingStatus.CONFIRMED) {
            throw new ConflictException("Booking " + id + " is " + status);
        }
    }
}
