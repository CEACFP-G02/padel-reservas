package com.g02.padel.shared.config;

import com.g02.padel.club.ActiveClubResolver;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final ActiveClubResolver activeClubResolver;

    public WebConfig(ActiveClubResolver activeClubResolver) {
        this.activeClubResolver = activeClubResolver;
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(activeClubResolver);
    }
}
