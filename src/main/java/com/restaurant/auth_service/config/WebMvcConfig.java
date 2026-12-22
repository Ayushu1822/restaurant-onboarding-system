package com.restaurant.auth_service.config;

import com.restaurant.auth_service.security.ModuleAccessInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    private final ModuleAccessInterceptor moduleAccessInterceptor;

    public WebMvcConfig(ModuleAccessInterceptor moduleAccessInterceptor) {
        this.moduleAccessInterceptor = moduleAccessInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(moduleAccessInterceptor)
                .addPathPatterns("/api/v1/**", "/api/**")
                .excludePathPatterns(
                        "/api/v1/auth/**",
                        "/api/v1/webhooks/**",
                        "/api/v1/public/**"
                );
    }
}
