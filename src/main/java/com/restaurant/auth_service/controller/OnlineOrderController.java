package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.OnlineCustomer;
import com.restaurant.auth_service.model.Order;
import com.restaurant.auth_service.model.OrderItem;
import com.restaurant.auth_service.model.RestaurantProfile;
import com.restaurant.auth_service.repository.OrderRepository;
import com.restaurant.auth_service.repository.RestaurantProfileRepository;
import com.restaurant.auth_service.service.CryptoService;
import com.restaurant.auth_service.service.RazorpayService;
import com.restaurant.auth_service.service.WhatsAppCoreService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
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
public class OnlineOrderController {

    private static final String STATUS_PAYMENT_PENDING = "PAYMENT_PENDING";
    private static final String STATUS_NEW = "New";
    private static final String STATUS_APPROVED = "Accepted";

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private RestaurantProfileRepository profileRepository;

    @Autowired
    private CryptoService cryptoService;

    @Autowired
    private RazorpayService razorpayService;

    @Autowired
    private OnlineCustomerAuthController customerAuthController;

    @Autowired
    private WhatsAppCoreService whatsAppCoreService;

    // 1️⃣ Check if this restaurant has online Razorpay payments enabled
    @GetMapping("/api/v1/online-orders/payment-status")
    public ResponseEntity<?> getPaymentStatus(
            @RequestParam(required = false) String restaurantId,
            @RequestParam(required = false) String email,
            @RequestParam(required = false) String slug) {

        Optional<RestaurantProfile> profileOpt = resolveRestaurant(restaurantId, email, slug);
        if (profileOpt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        RestaurantProfile profile = profileOpt.get();
        boolean configured = Boolean.TRUE.equals(profile.getRazorpayEnabled())
                && profile.getRazorpayKeyId() != null && !profile.getRazorpayKeyId().isBlank()
                && profile.getRazorpayKeySecretEnc() != null && !profile.getRazorpayKeySecretEnc().isBlank();

        return ResponseEntity.ok(Map.of(
                "razorpayEnabled", configured,
                "mode", profile.getRazorpayMode() != null ? profile.getRazorpayMode() : "TEST",
                "restaurantId", profile.getRestaurantId()
        ));
    }

    // 2️⃣ Start Online Checkout (requires logged-in customer; creates PAYMENT_PENDING draft + Razorpay order)
    @PostMapping("/api/v1/online-orders/checkout")
    public ResponseEntity<?> createOnlineCheckout(
            @RequestHeader(value = "X-Customer-Token", required = false) String customerToken,
            @RequestParam(required = false) String slug,
            @RequestParam(required = false) String restaurantId,
            @RequestBody Order incomingOrder) {

        Optional<OnlineCustomer> customerOpt = customerAuthController.resolveCustomerFromToken(customerToken);
        if (customerOpt.isEmpty()) {
            return ResponseEntity.status(401).body(Map.of(
                    "error", "Please log in to complete your online order."
            ));
        }
        OnlineCustomer customer = customerOpt.get();

        Optional<RestaurantProfile> profileOpt = resolveRestaurant(
                restaurantId,
                incomingOrder.getRestaurantEmail(),
                slug
        );
        if (profileOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Restaurant not found."));
        }
        RestaurantProfile profile = profileOpt.get();

        if (!Boolean.TRUE.equals(profile.getRazorpayEnabled())
                || profile.getRazorpayKeyId() == null || profile.getRazorpayKeyId().isBlank()
                || profile.getRazorpayKeySecretEnc() == null || profile.getRazorpayKeySecretEnc().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Online payment is not enabled for this restaurant yet."
            ));
        }

        if (incomingOrder.getItems() == null || incomingOrder.getItems().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Your cart is empty."));
        }

        // Compute subtotal from items
        BigDecimal computedSubtotal = BigDecimal.ZERO;
        for (OrderItem item : incomingOrder.getItems()) {
            BigDecimal price = item.getUnitPrice() != null ? item.getUnitPrice() : BigDecimal.ZERO;
            BigDecimal qty = BigDecimal.valueOf(Math.max(1, item.getQuantity()));
            computedSubtotal = computedSubtotal.add(price.multiply(qty));
        }

        BigDecimal finalTotal = (incomingOrder.getTotalAmount() != null
                && incomingOrder.getTotalAmount().compareTo(computedSubtotal) >= 0)
                ? incomingOrder.getTotalAmount()
                : computedSubtotal;

        if (finalTotal.compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(Map.of("error", "Order total must be greater than 0."));
        }

        long amountInPaise = finalTotal.multiply(BigDecimal.valueOf(100))
                .setScale(0, RoundingMode.HALF_UP)
                .longValue();

        // Populate draft order (stays hidden from Orders24 until payment is verified)
        incomingOrder.setOrderId(null); // let JPA @GeneratedValue create the UUID cleanly
        incomingOrder.setRestaurantEmail(profile.getEmail());
        if (incomingOrder.getCustomerName() == null || incomingOrder.getCustomerName().isBlank()) {
            incomingOrder.setCustomerName(customer.getName());
        }
        if (incomingOrder.getCustomerPhone() == null || incomingOrder.getCustomerPhone().isBlank()) {
            incomingOrder.setCustomerPhone(customer.getPhone());
        }
        if (incomingOrder.getCustomerEmail() == null || incomingOrder.getCustomerEmail().isBlank()) {
            incomingOrder.setCustomerEmail(customer.getEmail());
        }
        if (incomingOrder.getChannel() == null || incomingOrder.getChannel().isBlank()) {
            incomingOrder.setChannel("WHATSAPP_ONLINE");
        }
        if (incomingOrder.getOrderType() == null || incomingOrder.getOrderType().isBlank()) {
            incomingOrder.setOrderType("ONLINE");
        }
        if (incomingOrder.getDisplayId() == null || incomingOrder.getDisplayId().isBlank()) {
            incomingOrder.setDisplayId("ONL-" + (1000 + new Random().nextInt(9000)));
        }

        incomingOrder.setSubtotal(computedSubtotal);
        incomingOrder.setTotalAmount(finalTotal);
        incomingOrder.setStatus(STATUS_PAYMENT_PENDING);
        incomingOrder.setPaymentMethod("RAZORPAY");
        incomingOrder.setPaymentStatus("PENDING");

        for (OrderItem item : incomingOrder.getItems()) {
            item.setItemId(UUID.randomUUID());
            item.setOrder(incomingOrder);
        }

        try {
            Order savedDraft = orderRepository.save(incomingOrder);

            String keyId = profile.getRazorpayKeyId();
            String keySecret = cryptoService.decrypt(profile.getRazorpayKeySecretEnc());

            Map<String, String> notes = new HashMap<>();
            notes.put("orders24_order_id", savedDraft.getOrderId().toString());
            notes.put("restaurant_id", profile.getRestaurantId());
            notes.put("customer_id", customer.getCustomerId());

            Map<String, Object> rzpOrder = razorpayService.createOrder(
                    keyId,
                    keySecret,
                    amountInPaise,
                    savedDraft.getDisplayId(),
                    notes
            );

            String razorpayOrderId = String.valueOf(rzpOrder.get("id"));
            savedDraft.setRazorpayOrderId(razorpayOrderId);
            savedDraft = orderRepository.save(savedDraft);

            Map<String, Object> resp = new HashMap<>();
            resp.put("orderId", savedDraft.getOrderId().toString());
            resp.put("displayId", savedDraft.getDisplayId());
            resp.put("razorpayOrderId", razorpayOrderId);
            resp.put("keyId", keyId);
            resp.put("amountInPaise", amountInPaise);
            resp.put("currency", "INR");
            resp.put("restaurantName", profile.getOnlineRestaurantName() != null && !profile.getOnlineRestaurantName().isBlank()
                    ? profile.getOnlineRestaurantName()
                    : profile.getBusinessName());
            resp.put("customer", Map.of(
                    "name", customer.getName() != null ? customer.getName() : "",
                    "email", customer.getEmail() != null ? customer.getEmail() : "",
                    "phone", customer.getPhone() != null ? customer.getPhone() : ""
            ));
            return ResponseEntity.ok(resp);
        } catch (Exception e) {
            System.err.println("❌ Online checkout error: " + e.getMessage());
            return ResponseEntity.internalServerError().body(Map.of(
                    "error", "Could not initialize payment: " + e.getMessage()
            ));
        }
    }

    // 3️⃣ Verify Razorpay Payment Signature -> Confirm Order & Move to Orders24
    @PostMapping("/api/v1/online-orders/verify")
    public ResponseEntity<?> verifyOnlinePayment(@RequestBody Map<String, String> body) {
        String razorpayOrderId = body.get("razorpay_order_id");
        String razorpayPaymentId = body.get("razorpay_payment_id");
        String razorpaySignature = body.get("razorpay_signature");

        if (razorpayOrderId == null || razorpayPaymentId == null || razorpaySignature == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Missing Razorpay verification fields."));
        }

        Optional<Order> orderOpt = orderRepository.findByRazorpayOrderId(razorpayOrderId);
        if (orderOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Order not found for this payment."));
        }

        Order order = orderOpt.get();
        if ("PAID".equalsIgnoreCase(order.getPaymentStatus())) {
            return ResponseEntity.ok(Map.of("status", "already_confirmed", "order", order));
        }

        Optional<RestaurantProfile> profileOpt = profileRepository.findByEmail(order.getRestaurantEmail());
        if (profileOpt.isEmpty() || profileOpt.get().getRazorpayKeySecretEnc() == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Restaurant payment configuration missing."));
        }

        String keySecret = cryptoService.decrypt(profileOpt.get().getRazorpayKeySecretEnc());
        boolean valid = razorpayService.verifyPaymentSignature(
                razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret
        );

        if (!valid) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid payment signature."));
        }

        Order confirmed = confirmPaidOrder(order, profileOpt.get(), razorpayPaymentId);
        return ResponseEntity.ok(Map.of("status", "confirmed", "order", confirmed));
    }

    // 4️⃣ Razorpay Webhook Safety Net (handles closed tabs after payment)
    @SuppressWarnings("unchecked")
    @PostMapping("/api/v1/webhooks/razorpay/{restaurantId}")
    public ResponseEntity<?> handleRazorpayWebhook(
            @PathVariable String restaurantId,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestBody String rawBody) {

        Optional<RestaurantProfile> profileOpt = profileRepository.findById(restaurantId);
        if (profileOpt.isEmpty() || profileOpt.get().getRazorpayWebhookSecretEnc() == null) {
            return ResponseEntity.badRequest().body("Webhook not configured");
        }

        RestaurantProfile profile = profileOpt.get();
        String webhookSecret = cryptoService.decrypt(profile.getRazorpayWebhookSecretEnc());
        if (!razorpayService.verifyWebhookSignature(rawBody, signature, webhookSecret)) {
            return ResponseEntity.status(400).body("Invalid webhook signature");
        }

        try {
            Map<String, Object> payload = (Map<String, Object>) objectMapper.readValue(rawBody, Map.class);
            String event = String.valueOf(payload.get("event"));
            if (!"order.paid".equals(event) && !"payment.captured".equals(event)) {
                return ResponseEntity.ok("Ignored event: " + event);
            }

            Map<String, Object> payloadObj = (Map<String, Object>) payload.get("payload");
            Map<String, Object> paymentWrapper = payloadObj != null ? (Map<String, Object>) payloadObj.get("payment") : null;
            Map<String, Object> paymentEntity = paymentWrapper != null ? (Map<String, Object>) paymentWrapper.get("entity") : null;

            if (paymentEntity == null) {
                return ResponseEntity.ok("No payment entity");
            }

            String rzpOrderId = paymentEntity.get("order_id") != null ? String.valueOf(paymentEntity.get("order_id")) : null;
            String rzpPaymentId = paymentEntity.get("id") != null ? String.valueOf(paymentEntity.get("id")) : null;

            if (rzpOrderId != null) {
                orderRepository.findByRazorpayOrderId(rzpOrderId).ifPresent(order -> {
                    if (!"PAID".equalsIgnoreCase(order.getPaymentStatus())) {
                        confirmPaidOrder(order, profile, rzpPaymentId);
                        System.out.println("🔔 WEBHOOK CONFIRMED ONLINE ORDER: " + order.getDisplayId());
                    }
                });
            }
            return ResponseEntity.ok("OK");
        } catch (Exception e) {
            System.err.println("❌ Webhook processing error: " + e.getMessage());
            return ResponseEntity.internalServerError().body("Webhook error");
        }
    }

    private Order confirmPaidOrder(Order order, RestaurantProfile profile, String razorpayPaymentId) {
        order.setPaymentStatus("PAID");
        order.setRazorpayPaymentId(razorpayPaymentId);
        order.setStatus(STATUS_NEW);
        applyAutoApproval(order, profile);

        Order saved = orderRepository.save(order);
        System.out.println("✅ PAID ONLINE ORDER MOVED TO ORDERS24: " + saved.getDisplayId() + " | Restaurant: " + saved.getRestaurantEmail());

        try {
            String restaurantName = (profile.getBusinessName() != null && !profile.getBusinessName().isBlank())
                    ? profile.getBusinessName()
                    : "Orders24";
            whatsAppCoreService.notifyOrderStatusChange(
                    saved.getCustomerPhone(),
                    saved.getCustomerName(),
                    saved.getDisplayId(),
                    saved.getStatus(),
                    restaurantName
            );
        } catch (Exception ex) {
            System.err.println("⚠️ WhatsApp notification failed for paid order " + saved.getOrderId() + ": " + ex.getMessage());
        }
        return saved;
    }

    private void applyAutoApproval(Order order, RestaurantProfile profile) {
        if (profile == null || profile.getAutoApproval() == null) return;
        String cfg = profile.getAutoApproval();
        try {
            if (!readBool(cfg, "enabled", false)) return;
            if (readBool(cfg, "immediate", false)) {
                order.setStatus(STATUS_APPROVED);
                return;
            }
            long seconds = readLong(cfg, "minutes", 0) * 60 + readLong(cfg, "seconds", 0);
            if (seconds > 0) {
                order.setAutoApproveAt(Instant.now().plusSeconds(seconds));
            }
        } catch (Exception ignored) {}
    }

    private boolean readBool(String json, String key, boolean def) {
        Matcher m = Pattern.compile("\"" + key + "\"\\s*:\\s*(true|false)").matcher(json);
        return m.find() ? Boolean.parseBoolean(m.group(1)) : def;
    }

    private long readLong(String json, String key, long def) {
        Matcher m = Pattern.compile("\"" + key + "\"\\s*:\\s*\"?(\\d+)\"?").matcher(json);
        return m.find() ? Long.parseLong(m.group(1)) : def;
    }

    private Optional<RestaurantProfile> resolveRestaurant(String restaurantId, String email, String slug) {
        if (restaurantId != null && !restaurantId.isBlank()) {
            Optional<RestaurantProfile> byId = profileRepository.findById(restaurantId.trim());
            if (byId.isPresent()) return byId;
        }
        if (email != null && !email.isBlank()) {
            Optional<RestaurantProfile> byEmail = profileRepository.findByEmail(email.trim());
            if (byEmail.isPresent()) return byEmail;
        }
        if (slug != null && !slug.isBlank()) {
            String target = slug.trim();
            return profileRepository.findAll().stream()
                    .filter(p -> p.getSlug() != null && p.getSlug().equalsIgnoreCase(target))
                    .findFirst();
        }
        return Optional.empty();
    }
}
