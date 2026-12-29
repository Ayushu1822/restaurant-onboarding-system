package com.restaurant.auth_service.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "pg_restaurant_profiles")
public class RestaurantProfile {

    @Id
    @Column(name = "restaurant_id")
    private String restaurantId;

    @Column(name = "user_id")
    private String userId;

    private String email;

    // 🔗 Unique public storefront / QR menu slug (locked once generated)
    @Column(name = "slug", unique = true, length = 120)
    private String slug;

    @Column(name = "business_name", nullable = false)
    private String businessName;

    @Column(name = "owner_name", nullable = false)
    private String ownerName;

    @Column(name = "phone_number", nullable = false)
    private String phoneNumber;

    @Column(name = "whatsapp_number")
    private String whatsappNumber;

    // 🌐 Business Details & Numbers
    private String website;

    @Column(name = "gstn_number")
    private String gstnNumber;

    @Column(name = "business_registration_number")
    private String businessRegistrationNumber;

    @Column(name = "business_license_number")
    private String businessLicenseNumber;

    // 📍 Address & Geo Coordinates
    @Column(name = "address_line_1")
    private String addressLine1;

    @Column(name = "address_line_2")
    private String addressLine2;

    private String area;
    private String city;
    private String state;

    @Column(name = "pin_code")
    private String pinCode;

    private String latitude;
    private String longitude;

    // 🏷️ Display Names & Short Codes
    @Column(name = "online_restaurant_name")
    private String onlineRestaurantName;

    @Column(name = "branch_display_name")
    private String branchDisplayName;

    @Column(name = "business_short_code")
    private String businessShortCode;

    @Column(name = "branch_short_code")
    private String branchShortCode;

    // 🖼️ Supplementary Images
    @Column(name = "whatsapp_banner_url")
    private String whatsappBannerUrl;

    @Column(name = "default_item_image_url")
    private String defaultItemImageUrl;

    // 👤 Profile Specific Fields
    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "preferred_language")
    private String preferredLanguage;

    // ⏰ Service Hours Configuration
    @Column(name = "service_hours", columnDefinition = "TEXT")
    private String serviceHours;

    // 🪑 Areas & Tables Configuration
    @Column(name = "areas_and_tables", columnDefinition = "TEXT")
    private String areasAndTables;

    // 🛵 Delivery Configuration
    @Column(name = "delivery_config", columnDefinition = "TEXT")
    private String deliveryConfig;

    // 💳 Billing & Tax Configuration
    @Column(name = "billing_config", columnDefinition = "TEXT")
    private String billingConfig;

    // 📂 Custom Menus Configuration
    @Column(name = "custom_menus", columnDefinition = "TEXT")
    private String customMenus;

    // 🖨️ Printer & Receipt Settings Configuration
    @Column(name = "receipt_config", columnDefinition = "TEXT")
    private String receiptConfig;

    @Column(name = "print_rules", columnDefinition = "TEXT")
    private String printRules;

    // ⚙️ System & Printer Settings
    @Column(name = "printer_info", columnDefinition = "TEXT")
    private String printerInfo;

    @Column(name = "auto_approval", columnDefinition = "TEXT")
    private String autoApproval;

    @Column(name = "counter_ordering", columnDefinition = "TEXT")
    private String counterOrdering;

    @Column(name = "notification_sound", columnDefinition = "TEXT")
    private String notificationSound;

    // 💰 Per-Restaurant Razorpay Payment Configuration (Multi-Tenant)
    @Column(name = "razorpay_enabled")
    private Boolean razorpayEnabled = false;

    @Column(name = "razorpay_mode", length = 16)
    private String razorpayMode = "TEST"; // "TEST" or "LIVE"

    @Column(name = "razorpay_key_id", length = 120)
    private String razorpayKeyId;

    @JsonIgnore
    @Column(name = "razorpay_key_secret_enc", columnDefinition = "TEXT")
    private String razorpayKeySecretEnc;

    @JsonIgnore
    @Column(name = "razorpay_webhook_secret_enc", columnDefinition = "TEXT")
    private String razorpayWebhookSecretEnc;

    @PrePersist
    public void ensureSlug() {
        if (this.slug == null || this.slug.trim().isEmpty()) {
            String source = (this.onlineRestaurantName != null && !this.onlineRestaurantName.trim().isEmpty())
                    ? this.onlineRestaurantName
                    : (this.businessName != null ? this.businessName : "store");
            String base = source.trim()
                    .toLowerCase()
                    .replaceAll("[^a-z0-9]+", "-")
                    .replaceAll("(^-|-$)", "");
            if (base.isEmpty()) {
                base = "store";
            }
            String cleanId = this.restaurantId != null
                    ? this.restaurantId.replaceAll("[^a-zA-Z0-9]", "").toLowerCase()
                    : "";
            String suffix = cleanId.length() >= 4
                    ? cleanId.substring(0, 4)
                    : UUID.randomUUID().toString().substring(0, 4);
            this.slug = base + "-" + suffix;
        } else {
            this.slug = this.slug.trim()
                    .toLowerCase()
                    .replaceAll("[^a-z0-9-]+", "-")
                    .replaceAll("(^-|-$)", "");
        }
    }

    // ================= Getters and Setters =================

    public String getRestaurantId() { return restaurantId; }
    public void setRestaurantId(String restaurantId) { this.restaurantId = restaurantId; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }

    public String getBusinessName() { return businessName; }
    public void setBusinessName(String businessName) { this.businessName = businessName; }

    public String getOwnerName() { return ownerName; }
    public void setOwnerName(String ownerName) { this.ownerName = ownerName; }

    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }

    public String getWhatsappNumber() { return whatsappNumber; }
    public void setWhatsappNumber(String whatsappNumber) { this.whatsappNumber = whatsappNumber; }

    public String getWebsite() { return website; }
    public void setWebsite(String website) { this.website = website; }

    public String getGstnNumber() { return gstnNumber; }
    public void setGstnNumber(String gstnNumber) { this.gstnNumber = gstnNumber; }

    public String getBusinessRegistrationNumber() { return businessRegistrationNumber; }
    public void setBusinessRegistrationNumber(String businessRegistrationNumber) { this.businessRegistrationNumber = businessRegistrationNumber; }

    public String getBusinessLicenseNumber() { return businessLicenseNumber; }
    public void setBusinessLicenseNumber(String businessLicenseNumber) { this.businessLicenseNumber = businessLicenseNumber; }

    public String getAddressLine1() { return addressLine1; }
    public void setAddressLine1(String addressLine1) { this.addressLine1 = addressLine1; }

    public String getAddressLine2() { return addressLine2; }
    public void setAddressLine2(String addressLine2) { this.addressLine2 = addressLine2; }

    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }

    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }

    public String getState() { return state; }
    public void setState(String state) { this.state = state; }

    public String getPinCode() { return pinCode; }
    public void setPinCode(String pinCode) { this.pinCode = pinCode; }

    public String getLatitude() { return latitude; }
    public void setLatitude(String latitude) { this.latitude = latitude; }

    public String getLongitude() { return longitude; }
    public void setLongitude(String longitude) { this.longitude = longitude; }

    public String getOnlineRestaurantName() { return onlineRestaurantName; }
    public void setOnlineRestaurantName(String onlineRestaurantName) { this.onlineRestaurantName = onlineRestaurantName; }

    public String getBranchDisplayName() { return branchDisplayName; }
    public void setBranchDisplayName(String branchDisplayName) { this.branchDisplayName = branchDisplayName; }

    public String getBusinessShortCode() { return businessShortCode; }
    public void setBusinessShortCode(String businessShortCode) { this.businessShortCode = businessShortCode; }

    public String getBranchShortCode() { return branchShortCode; }
    public void setBranchShortCode(String branchShortCode) { this.branchShortCode = branchShortCode; }

    public String getWhatsappBannerUrl() { return whatsappBannerUrl; }
    public void setWhatsappBannerUrl(String whatsappBannerUrl) { this.whatsappBannerUrl = whatsappBannerUrl; }

    public String getDefaultItemImageUrl() { return defaultItemImageUrl; }
    public void setDefaultItemImageUrl(String defaultItemImageUrl) { this.defaultItemImageUrl = defaultItemImageUrl; }

    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }

    public String getLastName() { return lastName; }
    public void setLastName(String lastName) { this.lastName = lastName; }

    public String getPreferredLanguage() { return preferredLanguage; }
    public void setPreferredLanguage(String preferredLanguage) { this.preferredLanguage = preferredLanguage; }

    public String getServiceHours() { return serviceHours; }
    public void setServiceHours(String serviceHours) { this.serviceHours = serviceHours; }

    public String getAreasAndTables() { return areasAndTables; }
    public void setAreasAndTables(String areasAndTables) { this.areasAndTables = areasAndTables; }

    public String getDeliveryConfig() { return deliveryConfig; }
    public void setDeliveryConfig(String deliveryConfig) { this.deliveryConfig = deliveryConfig; }

    public String getBillingConfig() { return billingConfig; }
    public void setBillingConfig(String billingConfig) { this.billingConfig = billingConfig; }

    public String getCustomMenus() { return customMenus; }
    public void setCustomMenus(String customMenus) { this.customMenus = customMenus; }

    public String getReceiptConfig() { return receiptConfig; }
    public void setReceiptConfig(String receiptConfig) { this.receiptConfig = receiptConfig; }

    public String getPrintRules() { return printRules; }
    public void setPrintRules(String printRules) { this.printRules = printRules; }

    public String getPrinterInfo() { return printerInfo; }
    public void setPrinterInfo(String printerInfo) { this.printerInfo = printerInfo; }

    public String getAutoApproval() { return autoApproval; }
    public void setAutoApproval(String autoApproval) { this.autoApproval = autoApproval; }

    public String getCounterOrdering() { return counterOrdering; }
    public void setCounterOrdering(String counterOrdering) { this.counterOrdering = counterOrdering; }

    public String getNotificationSound() { return notificationSound; }
    public void setNotificationSound(String notificationSound) { this.notificationSound = notificationSound; }

    public Boolean getRazorpayEnabled() { return razorpayEnabled; }
    public void setRazorpayEnabled(Boolean razorpayEnabled) { this.razorpayEnabled = razorpayEnabled; }

    public String getRazorpayMode() { return razorpayMode; }
    public void setRazorpayMode(String razorpayMode) { this.razorpayMode = razorpayMode; }

    public String getRazorpayKeyId() { return razorpayKeyId; }
    public void setRazorpayKeyId(String razorpayKeyId) { this.razorpayKeyId = razorpayKeyId; }

    public String getRazorpayKeySecretEnc() { return razorpayKeySecretEnc; }
    public void setRazorpayKeySecretEnc(String razorpayKeySecretEnc) { this.razorpayKeySecretEnc = razorpayKeySecretEnc; }

    public String getRazorpayWebhookSecretEnc() { return razorpayWebhookSecretEnc; }
    public void setRazorpayWebhookSecretEnc(String razorpayWebhookSecretEnc) { this.razorpayWebhookSecretEnc = razorpayWebhookSecretEnc; }
}
