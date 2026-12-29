package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.OnlineCustomer;
import com.restaurant.auth_service.repository.OnlineCustomerRepository;
import com.restaurant.auth_service.service.CryptoService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/customer-auth")
@CrossOrigin(
    origins = {
        "https://pos.orders24.in",
        "https://orders24.in",
        "https://restaurant-onboarding-system.pages.dev",
        "https://restaurant-system-sand-gamma.vercel.app",
        "http://localhost:3000",
        "http://localhost:5173"
    },
    allowCredentials = "true"
)
public class OnlineCustomerAuthController {

    private static final long TOKEN_TTL_MS = 7L * 24 * 60 * 60 * 1000; // 7 days
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Autowired
    private OnlineCustomerRepository customerRepository;

    @Autowired
    private CryptoService cryptoService;

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> body) {
        String name = trim(body.get("name"));
        String phone = normalizePhone(body.get("phone"));
        String email = trim(body.get("email")).toLowerCase();
        String password = body.get("password") != null ? body.get("password") : "";

        if (name.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Name is required."));
        }
        if (phone.isEmpty() && email.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Phone number or email is required."));
        }
        if (password.length() < 4) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 4 characters."));
        }

        if (!phone.isEmpty() && customerRepository.findByPhone(phone).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "An account with this phone number already exists. Please log in."));
        }
        if (!email.isEmpty() && customerRepository.findByEmailIgnoreCase(email).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "An account with this email already exists. Please log in."));
        }

        OnlineCustomer customer = new OnlineCustomer();
        customer.setName(name);
        customer.setPhone(phone.isEmpty() ? null : phone);
        customer.setEmail(email.isEmpty() ? null : email);
        customer.setPasswordHash(passwordEncoder.encode(password));

        OnlineCustomer saved = customerRepository.save(customer);
        return ResponseEntity.ok(buildAuthResponse(saved));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String identifier = trim(body.get("identifier"));
        if (identifier.isEmpty()) {
            identifier = trim(body.get("phone"));
        }
        if (identifier.isEmpty()) {
            identifier = trim(body.get("email"));
        }
        String password = body.get("password") != null ? body.get("password") : "";

        if (identifier.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Phone/email and password are required."));
        }

        Optional<OnlineCustomer> customerOpt = identifier.contains("@")
                ? customerRepository.findByEmailIgnoreCase(identifier)
                : customerRepository.findByPhone(normalizePhone(identifier));

        if (customerOpt.isEmpty() || !passwordEncoder.matches(password, customerOpt.get().getPasswordHash())) {
            return ResponseEntity.status(401).body(Map.of("error", "Invalid credentials."));
        }

        return ResponseEntity.ok(buildAuthResponse(customerOpt.get()));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@RequestHeader(value = "X-Customer-Token", required = false) String token) {
        Optional<OnlineCustomer> customerOpt = resolveCustomerFromToken(token);
        if (customerOpt.isEmpty()) {
            return ResponseEntity.status(401).body(Map.of("error", "Not logged in."));
        }
        return ResponseEntity.ok(Map.of("customer", toSafeCustomerMap(customerOpt.get())));
    }

    public Optional<OnlineCustomer> resolveCustomerFromToken(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        try {
            String plain = cryptoService.decrypt(token.trim());
            if (plain == null || !plain.contains("|")) return Optional.empty();
            String[] parts = plain.split("\\|");
            if (parts.length != 2) return Optional.empty();
            String customerId = parts[0];
            long expiryMs = Long.parseLong(parts[1]);
            if (Instant.now().toEpochMilli() > expiryMs) {
                return Optional.empty();
            }
            return customerRepository.findById(customerId);
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private Map<String, Object> buildAuthResponse(OnlineCustomer customer) {
        long expiryMs = Instant.now().toEpochMilli() + TOKEN_TTL_MS;
        String token = cryptoService.encrypt(customer.getCustomerId() + "|" + expiryMs);

        Map<String, Object> resp = new HashMap<>();
        resp.put("token", token);
        resp.put("customer", toSafeCustomerMap(customer));
        return resp;
    }

    private Map<String, Object> toSafeCustomerMap(OnlineCustomer c) {
        Map<String, Object> m = new HashMap<>();
        m.put("customerId", c.getCustomerId());
        m.put("name", c.getName() != null ? c.getName() : "");
        m.put("phone", c.getPhone() != null ? c.getPhone() : "");
        m.put("email", c.getEmail() != null ? c.getEmail() : "");
        return m;
    }

    private String trim(String s) {
        return s == null ? "" : s.trim();
    }

    private String normalizePhone(String phone) {
        if (phone == null) return "";
        return phone.replaceAll("[^0-9]", "");
    }
}
