package com.g02.padel.auth.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;

/**
 * Partial self-profile update (PATCH /auth/me, docs/api.md "Update own profile"). A field left out is not changed;
 * {@code "phone": null} clears the phone, so the request remembers which fields were sent (a record cannot tell
 * an explicit null from a missing field). Any other field (email, role, password…) is collected and rejected.
 */
public final class UpdateProfileRequest {

    /** E.164 ({@code +} and 8–15 digits) or a Spanish 9-digit number starting with 6–9. */
    public static final String PHONE_PATTERN = "\\+[1-9]\\d{7,14}|[6-9]\\d{8}";

    @Size(min = 2, max = 80)
    private String name;

    @Pattern(regexp = PHONE_PATTERN, message = "must be an E.164 or a Spanish 9-digit phone number")
    private String phone;

    private boolean nameSent;
    private boolean phoneSent;
    private final Set<String> otherFields = new TreeSet<>();

    public UpdateProfileRequest() {
    }

    /** A request sending the non-null fields. */
    public UpdateProfileRequest(String name, String phone) {
        if (name != null) {
            setName(name);
        }
        if (phone != null) {
            setPhone(phone);
        }
    }

    /** Stored trimmed. An explicit null cannot clear the name: it is kept as "" so {@code @Size} rejects it. */
    @JsonSetter("name")
    public void setName(String name) {
        this.name = name == null ? "" : name.strip();
        this.nameSent = true;
    }

    @JsonSetter("phone")
    public void setPhone(String phone) {
        this.phone = phone == null ? null : phone.strip();
        this.phoneSent = true;
    }

    @JsonAnySetter
    public void setOtherField(String field, Object value) {
        otherFields.add(field);
    }

    public String name() {
        return name;
    }

    public String phone() {
        return phone;
    }

    public boolean hasName() {
        return nameSent;
    }

    public boolean hasPhone() {
        return phoneSent;
    }

    @JsonIgnore
    @AssertTrue(message = "only name and phone can be updated here")
    public boolean isOnlyNameAndPhone() {
        return otherFields.isEmpty();
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof UpdateProfileRequest that
                && nameSent == that.nameSent && phoneSent == that.phoneSent
                && Objects.equals(name, that.name) && Objects.equals(phone, that.phone)
                && otherFields.equals(that.otherFields);
    }

    @Override
    public int hashCode() {
        return Objects.hash(name, phone, nameSent, phoneSent, otherFields);
    }

    @Override
    public String toString() {
        return "UpdateProfileRequest[name=" + (nameSent ? name : "-") + ", phone=" + (phoneSent ? phone : "-")
                + (otherFields.isEmpty() ? "" : ", other=" + otherFields) + "]";
    }
}
