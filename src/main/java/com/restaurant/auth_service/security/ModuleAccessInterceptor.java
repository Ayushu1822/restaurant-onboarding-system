package com.restaurant.auth_service.security;

import com.restaurant.auth_service.model.User;
import com.restaurant.auth_service.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Set;

@Component
public class ModuleAccessInterceptor implements HandlerInterceptor {

    private final UserRepository userRepository;

    public ModuleAccessInterceptor(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return true;
        }

        boolean isSuperAdmin = auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_SUPER_ADMIN".equals(a.getAuthority()));
        if (isSuperAdmin) {
            return true;
        }

        String requiredModule = mapPathToModule(request.getRequestURI());
        if (requiredModule == null) {
            return true;
        }

        String email = auth.getName();
        User user = userRepository.findByEmail(email).orElse(null);
        Set<String> allowed = user != null ? user.getAllowedModules() : null;

        if (allowed == null || !allowed.contains(requiredModule)) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType("application/json");
            response.getWriter().write(
                    "{\"error\":\"Module disabled by Super Admin\",\"module\":\"" + requiredModule + "\"}"
            );
            return false;
        }
        return true;
    }

    private String mapPathToModule(String uri) {
        if (uri.startsWith("/api/v1/menu") || uri.startsWith("/api/menu")) return "Menu";
        if (uri.startsWith("/api/v1/staff") || uri.startsWith("/api/staff")) return "Tables";
        if (uri.startsWith("/api/v1/orders") || uri.startsWith("/api/orders")) return "Online Orders";
        if (uri.startsWith("/api/v1/gallery")) return "Gallery";
        return null;
    }
}
