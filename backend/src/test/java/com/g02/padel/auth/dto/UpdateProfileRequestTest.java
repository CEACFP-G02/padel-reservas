package com.g02.padel.auth.dto;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import org.springframework.boot.test.json.JacksonTester;

/** PATCH /auth/me body (docs/api.md, "Update own profile"): parsed with the app's ObjectMapper, then validated. */
@JsonTest
class UpdateProfileRequestTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    @Autowired
    private JacksonTester<UpdateProfileRequest> json;

    private UpdateProfileRequest parse(String body) throws Exception {
        return json.parseObject(body);
    }

    private Set<String> invalidFields(String body) throws Exception {
        return validator.validate(parse(body)).stream()
                .map(ConstraintViolation::getPropertyPath)
                .map(Object::toString)
                .collect(Collectors.toSet());
    }

    @Test
    void tellsWhichFieldsWereSent() throws Exception {
        UpdateProfileRequest nameOnly = parse("{ \"name\": \"Ana\" }");
        UpdateProfileRequest clearPhone = parse("{ \"phone\": null }");
        UpdateProfileRequest empty = parse("{}");

        assertThat(nameOnly.hasName()).isTrue();
        assertThat(nameOnly.hasPhone()).isFalse();
        assertThat(clearPhone.hasPhone()).isTrue();
        assertThat(clearPhone.phone()).isNull();
        assertThat(clearPhone.hasName()).isFalse();
        assertThat(empty.hasName()).isFalse();
        assertThat(empty.hasPhone()).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"Al", "Ana López Ruiz", "  Ana  "})
    void acceptsANameOf2To80Characters(String name) throws Exception {
        assertThat(invalidFields("{ \"name\": \"%s\" }".formatted(name))).isEmpty();
    }

    @Test
    void acceptsANameOfExactly80Characters() throws Exception {
        assertThat(invalidFields("{ \"name\": \"%s\" }".formatted("a".repeat(80)))).isEmpty();
    }

    @Test
    void storesTheNameTrimmed() throws Exception {
        assertThat(parse("{ \"name\": \"  Ana López  \" }").name()).isEqualTo("Ana López");
    }

    @Test
    void rejectsANameTooShortTooLongBlankOrNull() throws Exception {
        assertThat(invalidFields("{ \"name\": \"A\" }")).containsExactly("name");
        assertThat(invalidFields("{ \"name\": \"%s\" }".formatted("a".repeat(81)))).containsExactly("name");
        assertThat(invalidFields("{ \"name\": \"   \" }")).containsExactly("name");
        assertThat(invalidFields("{ \"name\": \" A \" }")).containsExactly("name");
        assertThat(invalidFields("{ \"name\": null }")).containsExactly("name");
    }

    @ParameterizedTest
    @ValueSource(strings = {"+34600111222", "600111222", "700111222", "912345678", "+14155550123"})
    void acceptsAnE164OrSpanish9DigitPhone(String phone) throws Exception {
        assertThat(invalidFields("{ \"phone\": \"%s\" }".formatted(phone))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"abc", "60011", "500111222", "6001112223", "600 111 222", "+0600111222", "34600111222",
            "+3460"})
    void rejectsAnyOtherPhone(String phone) throws Exception {
        assertThat(invalidFields("{ \"phone\": \"%s\" }".formatted(phone))).containsExactly("phone");
    }

    @Test
    void aNullPhoneIsValidAndMeansClearIt() throws Exception {
        assertThat(invalidFields("{ \"phone\": null }")).isEmpty();
    }

    @Test
    void rejectsAnyOtherFieldSuchAsEmailOrRole() throws Exception {
        assertThat(invalidFields("{ \"name\": \"Ana\", \"email\": \"x@padel.test\" }")).containsExactly("onlyNameAndPhone");
        assertThat(invalidFields("{ \"role\": \"OWNER\" }")).containsExactly("onlyNameAndPhone");
        assertThat(invalidFields("{ \"phone\": \"600111222\", \"password\": \"s3cret-pass\" }"))
                .containsExactly("onlyNameAndPhone");
    }
}
