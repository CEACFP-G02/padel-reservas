package com.g02.padel.shared.exception;

/** The payment gateway failed to carry out an operation, e.g. a refund (answered as 502 Bad Gateway). */
public class PaymentGatewayException extends RuntimeException {

    public PaymentGatewayException(String message, Throwable cause) {
        super(message, cause);
    }
}
