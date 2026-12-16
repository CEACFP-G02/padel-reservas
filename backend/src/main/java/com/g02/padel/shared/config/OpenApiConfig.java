package com.g02.padel.shared.config;

import com.g02.padel.club.ActiveClub;
import com.g02.padel.club.ActiveClubResolver;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.parameters.HeaderParameter;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.Arrays;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springdoc.core.utils.SpringDocUtils;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    private static final String BEARER_SCHEME = "bearerAuth";

    static {
        // Not a query parameter: activeClubHeader() documents it.
        SpringDocUtils.getConfig().addRequestWrapperToIgnore(ActiveClub.class);
    }

    /** Documents the optional X-Club-Id header on the endpoints that take an {@link ActiveClub}. */
    @Bean
    public OperationCustomizer activeClubHeader() {
        return (operation, handler) -> {
            if (Arrays.asList(handler.getMethod().getParameterTypes()).contains(ActiveClub.class)) {
                operation.addParametersItem(new HeaderParameter()
                        .name(ActiveClubResolver.HEADER)
                        .required(false)
                        .description("Active club; the default one when missing")
                        .schema(new IntegerSchema().format("int64")));
            }
            return operation;
        };
    }

    @Bean
    public OpenAPI padelOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Padel Reservas API")
                        .version("v1")
                        .description("Padel court booking REST API — DAM G02"))
                .components(new Components().addSecuritySchemes(BEARER_SCHEME, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP)
                        .scheme("bearer")
                        .bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList(BEARER_SCHEME));
    }
}
