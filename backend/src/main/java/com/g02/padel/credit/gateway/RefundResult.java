package com.g02.padel.credit.gateway;

/** Outcome of a refund; {@code reference} identifies it at the gateway. */
public record RefundResult(String reference) {
}
