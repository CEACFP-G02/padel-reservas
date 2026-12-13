package com.g02.padel.club;

import com.g02.padel.shared.security.CurrentRole;
import org.springframework.core.MethodParameter;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/**
 * Gives controllers their {@link ActiveClub} parameter. Arguments are resolved before {@code @PreAuthorize} runs, so a
 * wrong club is a 404 even when the role is wrong too; anonymous requests never get here (401).
 */
@Component
public class ActiveClubResolver implements HandlerMethodArgumentResolver {

    public static final String HEADER = "X-Club-Id";

    private final ResolveActiveClub resolveActiveClub;

    public ActiveClubResolver(ResolveActiveClub resolveActiveClub) {
        this.resolveActiveClub = resolveActiveClub;
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType() == ActiveClub.class;
    }

    @Override
    public ActiveClub resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                                      NativeWebRequest request, WebDataBinderFactory binderFactory) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return resolveActiveClub.execute(parse(request.getHeader(HEADER)), authentication.getName(),
                CurrentRole.of(authentication));
    }

    /** Null only when the header is missing: a blank one is malformed, not a request for the default club. */
    private static Long parse(String header) {
        if (header == null) {
            return null;
        }
        try {
            return Long.valueOf(header);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid value '" + header + "' for " + HEADER);
        }
    }
}
