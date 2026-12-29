package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.RestaurantProfile;
import com.restaurant.auth_service.model.User;
import com.restaurant.auth_service.repository.RestaurantProfileRepository;
import com.restaurant.auth_service.repository.UserRepository;
import com.restaurant.auth_service.service.CryptoService;
import com.restaurant.auth_service.service.RazorpayService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping({"/api/restaurants", "/api/v1/restaurants"})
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
public class RestaurantProfileController {

    @Autowired
    private RestaurantProfileRepository profileRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CryptoService cryptoService;

    @Autowired
    private RazorpayService razorpayService;

    @GetMapping("/email/{email}")
    public ResponseEntity<RestaurantProfile> getOrCreateProfileByEmail(@PathVariable String email) {
        RestaurantProfile profile = profileRepository.findByEmail(email).orElseGet(() -> {
            System.out.println("🌱 PROFILE NOT FOUND FOR " + email + " — AUTO-CREATING NEW PROFILE...");

            User user = userRepository.findByEmail(email).orElse(null);

            RestaurantProfile newProfile = new RestaurantProfile();
            newProfile.setRestaurantId(UUID.randomUUID().toString());
            newProfile.setEmail(email);

            if (user != null) {
                newProfile.setUserId(user.getUserId());
                newProfile.setBusinessName(user.getBusinessName() != null ? user.getBusinessName() : "My Restaurant");
                newProfile.setOwnerName(user.getOwnerName() != null ? user.getOwnerName() : "Owner");
                newProfile.setPhoneNumber(user.getPhoneNumber() != null ? user.getPhoneNumber() : "9999999999");
                newProfile.setWhatsappNumber(user.getWhatsappNumber() != null ? user.getWhatsappNumber() : "9999999999");
            } else {
                newProfile.setUserId(UUID.randomUUID().toString());
                newProfile.setBusinessName("My Restaurant");
                newProfile.setOwnerName("Owner");
                newProfile.setPhoneNumber("9999999999");
                newProfile.setWhatsappNumber("9999999999");
            }

            return profileRepository.save(newProfile);
        });

        System.out.println("🏢 SERVING PROFILE FOR EMAIL: " + email);
        return ResponseEntity.ok(profile);
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateProfile(
            @PathVariable String id,
            @RequestBody RestaurantProfile updatedDetails) {

        RestaurantProfile profile = profileRepository.findById(id).orElse(null);

        if (profile == null && updatedDetails.getEmail() != null) {
            profile = profileRepository.findByEmail(updatedDetails.getEmail()).orElse(null);
        }

        if (profile == null) {
            profile = new RestaurantProfile();
            profile.setRestaurantId(id != null ? id : UUID.randomUUID().toString());
        }

        // Check if phone number is already taken by another restaurant profile
        if (updatedDetails.getPhoneNumber() != null) {
            Optional<RestaurantProfile> existingWithPhone = profileRepository.findByPhoneNumber(updatedDetails.getPhoneNumber());
            if (existingWithPhone.isPresent() && !existingWithPhone.get().getRestaurantId().equals(profile.getRestaurantId())) {
                return ResponseEntity.badRequest().body("Phone number already exists! Please use a different number.");
            }
            profile.setPhoneNumber(updatedDetails.getPhoneNumber());
        }

        // 📝 Basic & Identity Info
        if (updatedDetails.getBusinessName() != null) profile.setBusinessName(updatedDetails.getBusinessName());
        if (updatedDetails.getOwnerName() != null) profile.setOwnerName(updatedDetails.getOwnerName());
        if (updatedDetails.getWhatsappNumber() != null) profile.setWhatsappNumber(updatedDetails.getWhatsappNumber());
        if (updatedDetails.getEmail() != null) profile.setEmail(updatedDetails.getEmail());
        if (updatedDetails.getUserId() != null) profile.setUserId(updatedDetails.getUserId());

        // 🌐 Business Details & Numbers
        if (updatedDetails.getWebsite() != null) profile.setWebsite(updatedDetails.getWebsite());
        if (updatedDetails.getGstnNumber() != null) profile.setGstnNumber(updatedDetails.getGstnNumber());
        if (updatedDetails.getBusinessRegistrationNumber() != null) profile.setBusinessRegistrationNumber(updatedDetails.getBusinessRegistrationNumber());
        if (updatedDetails.getBusinessLicenseNumber() != null) profile.setBusinessLicenseNumber(updatedDetails.getBusinessLicenseNumber());

        // 📍 Address & Geo Coordinates
        if (updatedDetails.getAddressLine1() != null) profile.setAddressLine1(updatedDetails.getAddressLine1());
        if (updatedDetails.getAddressLine2() != null) profile.setAddressLine2(updatedDetails.getAddressLine2());
        if (updatedDetails.getArea() != null) profile.setArea(updatedDetails.getArea());
        if (updatedDetails.getCity() != null) profile.setCity(updatedDetails.getCity());
        if (updatedDetails.getState() != null) profile.setState(updatedDetails.getState());
        if (updatedDetails.getPinCode() != null) profile.setPinCode(updatedDetails.getPinCode());
        if (updatedDetails.getLatitude() != null) profile.setLatitude(updatedDetails.getLatitude());
        if (updatedDetails.getLongitude() != null) profile.setLongitude(updatedDetails.getLongitude());

        // 🏷️ Display Names & Short Codes
        if (updatedDetails.getOnlineRestaurantName() != null) profile.setOnlineRestaurantName(updatedDetails.getOnlineRestaurantName());
        if (updatedDetails.getBranchDisplayName() != null) profile.setBranchDisplayName(updatedDetails.getBranchDisplayName());
        if (updatedDetails.getBusinessShortCode() != null) profile.setBusinessShortCode(updatedDetails.getBusinessShortCode());
        if (updatedDetails.getBranchShortCode() != null) profile.setBranchShortCode(updatedDetails.getBranchShortCode());

        // 👤 Profile Specific Fields
        if (updatedDetails.getFirstName() != null) profile.setFirstName(updatedDetails.getFirstName());
        if (updatedDetails.getLastName() != null) profile.setLastName(updatedDetails.getLastName());
        if (updatedDetails.getPreferredLanguage() != null) profile.setPreferredLanguage(updatedDetails.getPreferredLanguage());

        // ⏰ Service Hours Configuration
        if (updatedDetails.getServiceHours() != null) {
            profile.setServiceHours(updatedDetails.getServiceHours());
        }

        // 🪑 Areas & Tables Configuration
        if (updatedDetails.getAreasAndTables() != null) {
            profile.setAreasAndTables(updatedDetails.getAreasAndTables());
        }

        // 🛵 Delivery Configuration
        if (updatedDetails.getDeliveryConfig() != null) {
            profile.setDeliveryConfig(updatedDetails.getDeliveryConfig());
        }

        // 💳 Billing & Tax Configuration
        if (updatedDetails.getBillingConfig() != null) {
            profile.setBillingConfig(updatedDetails.getBillingConfig());
        }

        // 📂 Custom Menus Configuration
        if (updatedDetails.getCustomMenus() != null) {
            profile.setCustomMenus(updatedDetails.getCustomMenus());
        }

        // 🖨️ Printer & Receipt Settings Configuration
        if (updatedDetails.getReceiptConfig() != null) {
            profile.setReceiptConfig(updatedDetails.getReceiptConfig());
        }

        if (updatedDetails.getPrintRules() != null) {
            profile.setPrintRules(updatedDetails.getPrintRules());
        }

        // ⚙️ System Settings (auto-approval, counter ordering, printer info)
        if (updatedDetails.getPrinterInfo() != null) {
            profile.setPrinterInfo(updatedDetails.getPrinterInfo());
        }
        if (updatedDetails.getAutoApproval() != null) {
            profile.setAutoApproval(updatedDetails.getAutoApproval());
        }
        if (updatedDetails.getCounterOrdering() != null) {
            profile.setCounterOrdering(updatedDetails.getCounterOrdering());
        }

        RestaurantProfile saved = profileRepository.save(profile);
        System.out.println("✅ PROFILE, TABLES, DELIVERY, BILLING, CUSTOM MENUS, RECEIPT CONFIG & SYSTEM SETTINGS SAVED — ID: " + saved.getRestaurantId());
        return ResponseEntity.ok(saved);
    }

    // ================= 💰 Per-Restaurant Razorpay Payment Config =================

    @GetMapping("/{id}/payment-config")
    public ResponseEntity<?> getPaymentConfig(@PathVariable String id) {
        RestaurantProfile profile = profileRepository.findById(id).orElse(null);
        if (profile == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(buildSafePaymentConfigResponse(profile));
    }

    @PutMapping("/{id}/payment-config")
    public ResponseEntity<?> saveAndVerifyPaymentConfig(
            @PathVariable String id,
            @RequestBody Map<String, Object> body) {

        RestaurantProfile profile = profileRepository.findById(id).orElse(null);
        if (profile == null) {
            return ResponseEntity.notFound().build();
        }

        boolean enabled = Boolean.TRUE.equals(body.get("enabled"));
        String mode = body.get("mode") != null
                ? String.valueOf(body.get("mode")).trim().toUpperCase()
                : (profile.getRazorpayMode() != null ? profile.getRazorpayMode() : "TEST");
        if (!"LIVE".equals(mode)) {
            mode = "TEST";
        }

        String existingKeyId = profile.getRazorpayKeyId() != null ? profile.getRazorpayKeyId() : "";
        String keyId = body.get("keyId") != null
                ? String.valueOf(body.get("keyId")).trim()
                : existingKeyId;

        String incomingSecret = body.get("keySecret") != null
                ? String.valueOf(body.get("keySecret")).trim()
                : "";

        String incomingWebhookSecret = body.get("webhookSecret") != null
                ? String.valueOf(body.get("webhookSecret")).trim()
                : "";

        boolean updatingKeys = !incomingSecret.isEmpty() || !keyId.equals(existingKeyId);

        if (enabled || updatingKeys) {
            String effectiveSecret = !incomingSecret.isEmpty()
                    ? incomingSecret
                    : cryptoService.decrypt(profile.getRazorpayKeySecretEnc());

            if (keyId.isEmpty() || effectiveSecret == null || effectiveSecret.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of(
                        "error", "Both Razorpay Key ID and Key Secret are required."
                ));
            }
            if ("TEST".equals(mode) && !keyId.startsWith("rzp_test_")) {
                return ResponseEntity.badRequest().body(Map.of(
                        "error", "Test mode requires a Key ID starting with rzp_test_"
                ));
            }
            if ("LIVE".equals(mode) && !keyId.startsWith("rzp_live_")) {
                return ResponseEntity.badRequest().body(Map.of(
                        "error", "Live mode requires a Key ID starting with rzp_live_"
                ));
            }

            boolean valid = razorpayService.verifyCredentials(keyId, effectiveSecret);
            if (!valid) {
                return ResponseEntity.badRequest().body(Map.of(
                        "error", "Razorpay rejected these credentials. Please double-check your Key ID and Key Secret."
                ));
            }

            profile.setRazorpayKeyId(keyId);
            if (!incomingSecret.isEmpty()) {
                profile.setRazorpayKeySecretEnc(cryptoService.encrypt(incomingSecret));
            }
        }

        if (!incomingWebhookSecret.isEmpty()) {
            profile.setRazorpayWebhookSecretEnc(cryptoService.encrypt(incomingWebhookSecret));
        }

        profile.setRazorpayMode(mode);
        profile.setRazorpayEnabled(enabled);

        RestaurantProfile saved = profileRepository.save(profile);
        System.out.println("💰 RAZORPAY CONFIG SAVED & VERIFIED — Restaurant: " + saved.getRestaurantId() + " | Mode: " + mode + " | Enabled: " + enabled);
        return ResponseEntity.ok(buildSafePaymentConfigResponse(saved));
    }

    private Map<String, Object> buildSafePaymentConfigResponse(RestaurantProfile profile) {
        boolean hasKeyId = profile.getRazorpayKeyId() != null && !profile.getRazorpayKeyId().isBlank();
        boolean hasSecret = profile.getRazorpayKeySecretEnc() != null && !profile.getRazorpayKeySecretEnc().isBlank();
        boolean hasWebhook = profile.getRazorpayWebhookSecretEnc() != null && !profile.getRazorpayWebhookSecretEnc().isBlank();

        Map<String, Object> resp = new HashMap<>();
        resp.put("enabled", Boolean.TRUE.equals(profile.getRazorpayEnabled()));
        resp.put("mode", profile.getRazorpayMode() != null ? profile.getRazorpayMode() : "TEST");
        resp.put("keyId", profile.getRazorpayKeyId() != null ? profile.getRazorpayKeyId() : "");
        resp.put("hasKeySecret", hasSecret);
        resp.put("hasWebhookSecret", hasWebhook);
        resp.put("connected", hasKeyId && hasSecret);
        return resp;
    }
}
