package com.restaurant.auth_service.service;

import java.time.LocalDateTime;
import com.restaurant.auth_service.model.User;
import com.restaurant.auth_service.model.RestaurantProfile;
import com.restaurant.auth_service.model.Address;
import com.restaurant.auth_service.model.Location;
import com.restaurant.auth_service.repository.UserRepository;
import com.restaurant.auth_service.repository.RestaurantProfileRepository;
import com.restaurant.auth_service.repository.AddressRepository;
import com.restaurant.auth_service.repository.LocationRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.UUID;

@Service
public class AuthService {

    private static final List<String> DEFAULT_RESTAURANT_MODULES = List.of(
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

    @Autowired
    private RestaurantProfileRepository profileRepository;

    @Autowired
    private AddressRepository addressRepository;

    @Autowired
    private LocationRepository locationRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private BrevoApiService brevoApiService;

    @Transactional
    public User registerUser(Map<String, Object> request) {
        String email = (String) request.get("email");
        if (email == null || userRepository.findByEmail(email).isPresent()) {
            throw new RuntimeException("Email is missing or already registered!");
        }

        String userId = UUID.randomUUID().toString();
        String restaurantId = UUID.randomUUID().toString();

        // 1. Save User with default role and allowed modules
        User user = new User();
        user.setUserId(userId);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode((String) request.get("password")));
        user.setBusinessName((String) request.get("businessName"));
        user.setOwnerName((String) request.get("ownerName"));
        user.setPhoneNumber((String) request.get("phoneNumber"));
        user.setWhatsappNumber((String) request.get("whatsappNumber"));
        user.setRole("RESTAURANT_USER");
        user.setAllowedModules(new LinkedHashSet<>(DEFAULT_RESTAURANT_MODULES));
        User savedUser = userRepository.save(user);

        // 2. Save Restaurant Profile
        RestaurantProfile profile = new RestaurantProfile();
        profile.setRestaurantId(restaurantId);
        profile.setUserId(userId);
        profile.setEmail(email);
        profile.setBusinessName((String) request.get("businessName"));
        profile.setOwnerName((String) request.get("ownerName"));
        profile.setPhoneNumber((String) request.get("phoneNumber"));
        profile.setWhatsappNumber((String) request.get("whatsappNumber"));
        profileRepository.save(profile);

        // 3. Save Address if provided
        Map<String, Object> addressMap = (Map<String, Object>) request.get("address");
        if (addressMap != null) {
            Address address = new Address();
            address.setAddressId(UUID.randomUUID().toString());
            address.setRestaurantId(restaurantId);
            address.setAddressLine1((String) addressMap.get("line1"));
            address.setAddressLine2((String) addressMap.get("line2"));
            address.setArea((String) addressMap.get("area"));
            address.setZipCode((String) addressMap.get("zipCode"));
            address.setState((String) addressMap.get("state"));
            addressRepository.save(address);
        }

        // 4. Save Location if provided
        Map<String, Object> locationMap = (Map<String, Object>) request.get("location");
        if (locationMap != null) {
            Location location = new Location();
            location.setLocationId(UUID.randomUUID().toString());
            location.setRestaurantId(restaurantId);
            if (locationMap.get("latitude") != null) {
                location.setLatitude(Double.valueOf(locationMap.get("latitude").toString()));
            }
            if (locationMap.get("longitude") != null) {
                location.setLongitude(Double.valueOf(locationMap.get("longitude").toString()));
            }
            locationRepository.save(location);
        }

        return savedUser;
    }

    public Map<String, Object> loginUser(String email, String password) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new RuntimeException("Invalid password");
        }

        String role = user.getRole();
        Set<String> allowedModules = new LinkedHashSet<>(user.getAllowedModules());
        if ("SUPER_ADMIN".equalsIgnoreCase(role) && allowedModules.isEmpty()) {
            allowedModules.addAll(DEFAULT_RESTAURANT_MODULES);
        }

        Map<String, Object> response = new HashMap<>();
        response.put("message", "Login successful");
        response.put("userId", user.getUserId());
        response.put("email", user.getEmail());
        response.put("businessName", user.getBusinessName());
        response.put("ownerName", user.getOwnerName());
        response.put("role", role);
        response.put("allowedModules", allowedModules);

        return response;
    }

    // --- OTP: Generate and Send 6-digit Code via Brevo API ---
    public void forgotPassword(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        // Generate a secure 6-digit random code (e.g., 482910)
        String otp = String.format("%06d", new Random().nextInt(999999));

        user.setOtpCode(otp);
        user.setOtpExpiry(LocalDateTime.now().plusMinutes(10)); // Valid for 10 minutes
        userRepository.save(user);

        // Send Email via Brevo REST API Service
        brevoApiService.sendOtpEmail(user.getEmail(), otp);
    }

    // --- OTP: Verify Code and Update Password ---
    public void verifyOtpAndResetPassword(String email, String otp, String newPassword) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));

        if (user.getOtpCode() == null || !user.getOtpCode().equals(otp)) {
            throw new RuntimeException("Invalid OTP code.");
        }

        if (user.getOtpExpiry() == null || LocalDateTime.now().isAfter(user.getOtpExpiry())) {
            throw new RuntimeException("OTP has expired. Please request a new one.");
        }

        // Update password hash and clear the OTP fields so it can't be reused
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setOtpCode(null);
        user.setOtpExpiry(null);
        userRepository.save(user);
    }
}