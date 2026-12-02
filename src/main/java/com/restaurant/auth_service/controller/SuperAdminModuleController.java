package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.User;
import com.restaurant.auth_service.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1")
@CrossOrigin(
    origins = {
        "https://restaurant-onboarding-system.pages.dev",
        "https://restaurant-system-sand-gamma.vercel.app",
        "http://localhost:3000",
        "http://localhost:5173"
    },
    allowCredentials = "true"
)
public class SuperAdminModuleController {

    private static final List<String> ALL_MODULES = List.of(
        "Online Orders",
        "Counter POS",
        "Tables",
        "Kitchen",
        "Menu",
        "Reports",
        "Promotions",
        "Customers",
        "Complaints",
        "Gallery",
        "Settings"
    );

    @Autowired
    private UserRepository userRepository;

  @GetMapping("/super-admin/users")
public ResponseEntity<List>> getAllRestaurantUsers() {
    List> result = userRepository.findAll().stream()
        .filter(u -> !"SUPER_ADMIN".equalsIgnoreCase(u.getRole()))
        .map(this::toUserSummary)
        .collect(Collectors.toList());
    return ResponseEntity.ok(result);
}
    @GetMapping("/super-admin/users/{userId}/modules")
    public ResponseEntity<?> getUserModules(@PathVariable String userId) {
        Optional<User> opt = userRepository.findById(userId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(toUserSummary(opt.get()));
    }

    @PutMapping("/super-admin/users/{userId}/modules")
    public ResponseEntity<?> updateUserModules(
            @PathVariable String userId,
            @RequestBody Map<String, Object> payload) {
        Optional<User> opt = userRepository.findById(userId);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        Object rawModules = payload.get("allowedModules");
        Set<String> validModules = new LinkedHashSet<>();
        if (rawModules instanceof Collection<?>) {
            Collection<?> col = (Collection<?>) rawModules;
            for (Object item : col) {
                if (item != null) {
                    String moduleName = item.toString().trim();
                    if (ALL_MODULES.contains(moduleName)) {
                        validModules.add(moduleName);
                    }
                }
            }
        }

        User user = opt.get();
        user.setAllowedModules(validModules);
        User saved = userRepository.save(user);
        return ResponseEntity.ok(toUserSummary(saved));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<?> getCurrentUserAccess(@RequestParam String email) {
        Optional<User> opt = userRepository.findByEmail(email);
        if (opt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        User u = opt.get();
        Map<String, Object> body = new HashMap<>();
        body.put("userId", u.getUserId());
        body.put("email", u.getEmail());
        body.put("businessName", u.getBusinessName());
        body.put("ownerName", u.getOwnerName());
        body.put("role", u.getRole());
        body.put("allowedModules", u.getAllowedModules());
        return ResponseEntity.ok(body);
    }

    private Map<String, Object> toUserSummary(User u) {
        Map<String, Object> map = new HashMap<>();
        map.put("userId", u.getUserId());
        map.put("id", u.getUserId());
        map.put("businessName", u.getBusinessName());
        map.put("ownerName", u.getOwnerName());
        map.put("email", u.getEmail());
        map.put("phoneNumber", u.getPhoneNumber());
        map.put("whatsappNumber", u.getWhatsappNumber());
        map.put("role", u.getRole());
        map.put("allowedModules", u.getAllowedModules());
        return map;
    }
}