package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.MenuItem;
import com.restaurant.auth_service.model.Order;
import com.restaurant.auth_service.model.OrderItem;
import com.restaurant.auth_service.model.RestaurantProfile;
import com.restaurant.auth_service.repository.MenuRepository;
import com.restaurant.auth_service.repository.OrderRepository;
import com.restaurant.auth_service.repository.RestaurantProfileRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/public/store")
public class PublicStoreController {

    private final RestaurantProfileRepository profileRepository;
    private final MenuRepository menuRepository;
    private final OrderRepository orderRepository;

    public PublicStoreController(
            RestaurantProfileRepository profileRepository,
            MenuRepository menuRepository,
            OrderRepository orderRepository) {
        this.profileRepository = profileRepository;
        this.menuRepository = menuRepository;
        this.orderRepository = orderRepository;
    }

    /**
     * 1. Public Menu & Store Info (No login required)
     * GET /api/v1/public/store/{slug}
     */
    @GetMapping("/{slug}")
    public ResponseEntity<?> getPublicStore(@PathVariable String slug) {
        Optional<RestaurantProfile> opt = profileRepository.findBySlug(slug.trim().toLowerCase());
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Restaurant menu not found."));
        }

        RestaurantProfile r = opt.get();
        List<MenuItem> allItems = hasText(r.getEmail())
                ? menuRepository.findByRestaurantEmailIgnoreCase(r.getEmail())
                : Collections.emptyList();

        List<PublicMenuItem> liveMenu = new ArrayList<>();
        for (MenuItem item : allItems) {
            if (item.getStatus() == null || "LIVE".equalsIgnoreCase(item.getStatus().trim())) {
                String category = (item.getCategory() != null && !item.getCategory().isBlank())
                        ? item.getCategory()
                        : "Main Course";
                double price = item.getUnitPrice() != null ? item.getUnitPrice() : 0.0;
                liveMenu.add(new PublicMenuItem(
                        item.getId(),
                        item.getItemName(),
                        category,
                        price,
                        item.getCatalogName()
                ));
            }
        }

        String displayName = (r.getOnlineRestaurantName() != null && !r.getOnlineRestaurantName().isBlank())
                ? r.getOnlineRestaurantName()
                : r.getBusinessName();

        List<String> addressParts = new ArrayList<>();
        if (hasText(r.getAddressLine1())) addressParts.add(r.getAddressLine1().trim());
        if (hasText(r.getAddressLine2())) addressParts.add(r.getAddressLine2().trim());
        if (hasText(r.getArea())) addressParts.add(r.getArea().trim());
        if (hasText(r.getCity())) addressParts.add(r.getCity().trim());
        if (hasText(r.getPinCode())) addressParts.add(r.getPinCode().trim());

        Map<String, Object> storeDto = new LinkedHashMap<>();
        storeDto.put("restaurantId", r.getRestaurantId());
        storeDto.put("slug", r.getSlug());
        storeDto.put("name", displayName);
        storeDto.put("branchName", r.getBranchDisplayName() != null ? r.getBranchDisplayName() : "");
        storeDto.put("address", String.join(", ", addressParts));
        storeDto.put("phone", r.getPhoneNumber() != null ? r.getPhoneNumber() : "");
        storeDto.put("bannerUrl", r.getWhatsappBannerUrl() != null ? r.getWhatsappBannerUrl() : "");
        storeDto.put("serviceHours", r.getServiceHours());
        storeDto.put("defaultTaxRate", resolveDefaultTaxRate(r.getBillingConfig()));

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("restaurant", storeDto);
        response.put("menu", liveMenu);

        return ResponseEntity.ok(response);
    }

    /**
     * 2. Place a Public QR Order (Server verifies menu items & recalculates prices)
     * POST /api/v1/public/store/{slug}/orders
     */
    @PostMapping("/{slug}/orders")
    public ResponseEntity<?> placePublicOrder(
            @PathVariable String slug,
            @RequestBody Map<String, Object> body) {

        Optional<RestaurantProfile> opt = profileRepository.findBySlug(slug.trim().toLowerCase());
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Restaurant not found."));
        }

        RestaurantProfile r = opt.get();
        Object rawItemsObj = body.get("items");
        if (!(rawItemsObj instanceof List<?> rawList) || rawList.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Your cart is empty."));
        }

        // Load only LIVE items for this restaurant from DB so prices cannot be tampered with
        List<MenuItem> dbMenu = hasText(r.getEmail())
                ? menuRepository.findByRestaurantEmailIgnoreCase(r.getEmail())
                : Collections.emptyList();

        Map<Long, MenuItem> liveItemsById = new HashMap<>();
        for (MenuItem m : dbMenu) {
            if (m.getStatus() == null || "LIVE".equalsIgnoreCase(m.getStatus().trim())) {
                liveItemsById.put(m.getId(), m);
            }
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        List<OrderItem> orderItems = new ArrayList<>();

        for (Object entry : rawList) {
            if (!(entry instanceof Map<?, ?> reqItem)) continue;

            Long itemId;
            try {
                itemId = Long.parseLong(String.valueOf(reqItem.get("itemId")));
            } catch (NumberFormatException ex) {
                return ResponseEntity.badRequest().body(Map.of("error", "Invalid item ID in cart."));
            }

            int qty = 1;
            if (reqItem.get("quantity") != null) {
                try {
                    qty = Math.max(1, Integer.parseInt(String.valueOf(reqItem.get("quantity"))));
                } catch (NumberFormatException ignored) {
                    qty = 1;
                }
            }

            MenuItem dbItem = liveItemsById.get(itemId);
            if (dbItem == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "One or more items are currently paused or unavailable."));
            }

            BigDecimal unitPrice = BigDecimal.valueOf(dbItem.getUnitPrice() != null ? dbItem.getUnitPrice() : 0.0)
                    .setScale(2, RoundingMode.HALF_UP);
            subtotal = subtotal.add(unitPrice.multiply(BigDecimal.valueOf(qty)));

            OrderItem oi = new OrderItem();
            oi.setItemName(dbItem.getItemName());
            oi.setQuantity(qty);
            oi.setUnitPrice(unitPrice);
            Object noteObj = reqItem.get("note");
            oi.setItemDescription(noteObj != null ? String.valueOf(noteObj).trim() : "");
            orderItems.add(oi);
        }

        if (orderItems.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "No valid items in cart."));
        }

        double taxRate = resolveDefaultTaxRate(r.getBillingConfig());
        BigDecimal taxAmount = subtotal
                .multiply(BigDecimal.valueOf(taxRate))
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal totalAmount = subtotal.add(taxAmount).setScale(0, RoundingMode.HALF_UP);

        String tableName = stringVal(body.get("tableName"));
        boolean isTableOrder = !tableName.isEmpty();

        String requestedType = stringVal(body.get("orderType"));
        String orderType = isTableOrder
                ? "Dine-In"
                : ("Delivery".equalsIgnoreCase(requestedType) ? "Delivery" : "Takeaway");

        String customerName = stringVal(body.get("customerName"));
        String customerPhone = stringVal(body.get("customerPhone"));
        String customerRequest = stringVal(body.get("customerRequest"));
        String deliveryAddress = stringVal(body.get("deliveryAddress"));

        // WEB maps to Reports -> Web Orders; QR_TABLE matches TablesModule & Dashboard Online Orders
        String channel = isTableOrder ? "QR_TABLE" : "WEB";
        int code = 1000 + new Random().nextInt(9000);
        String displayId = isTableOrder ? ("Table " + tableName) : ("#QR-" + code);

        String resolvedCustomerName;
        if (isTableOrder) {
            resolvedCustomerName = customerName.isEmpty()
                    ? ("Table " + tableName + " (QR Guest)")
                    : ("Table " + tableName + " (" + customerName + ")");
        } else {
            resolvedCustomerName = customerName.isEmpty() ? "QR Guest" : customerName;
        }

        String resolvedAddress = isTableOrder
                ? ("Table " + tableName)
                : ("Delivery".equals(orderType) && !deliveryAddress.isEmpty() ? deliveryAddress : "Counter Pickup");

        String istTimestamp = ZonedDateTime.now(ZoneId.of("Asia/Kolkata"))
                .format(DateTimeFormatter.ofPattern("d/M/yyyy, h:mm:ss a"));

        Order order = new Order();
        order.setDisplayId(displayId);
        order.setRestaurantEmail(r.getEmail());
        order.setCustomerName(resolvedCustomerName);
        order.setCustomerPhone(customerPhone);
        order.setCustomerEmail("");
        order.setDeliveryAddress(resolvedAddress);
        order.setCustomerRequest(customerRequest);
        order.setChannel(channel);
        order.setOrderType(orderType);
        order.setSubtotal(subtotal.setScale(2, RoundingMode.HALF_UP));
        order.setTotalAmount(totalAmount);
        order.setPaymentMethod("Pay at Counter / QR");
        order.setPaymentStatus("PENDING");
        order.setTimestamp(istTimestamp);
        order.setItems(orderItems);

        applyAutoApproval(order, r.getAutoApproval());

        Order saved = orderRepository.save(order);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("orderId", saved.getOrderId());
        result.put("displayId", saved.getDisplayId());
        result.put("status", saved.getStatus());
        result.put("subtotal", saved.getSubtotal());
        result.put("taxAmount", taxAmount);
        result.put("totalAmount", saved.getTotalAmount());
        result.put("orderType", saved.getOrderType());
        result.put("timestamp", saved.getTimestamp());

        return ResponseEntity.ok(result);
    }

    /**
     * 3. Live Order Status Tracking for Customer's Phone
     * GET /api/v1/public/store/{slug}/orders/{orderId}
     */
    @GetMapping("/{slug}/orders/{orderId}")
    public ResponseEntity<?> getPublicOrderStatus(
            @PathVariable String slug,
            @PathVariable UUID orderId) {

        Optional<RestaurantProfile> storeOpt = profileRepository.findBySlug(slug.trim().toLowerCase());
        if (storeOpt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Restaurant not found."));
        }

        Optional<Order> orderOpt = orderRepository.findById(orderId);
        if (orderOpt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "Order not found."));
        }

        Order order = orderOpt.get();
        if (order.getRestaurantEmail() == null
                || !order.getRestaurantEmail().equalsIgnoreCase(storeOpt.get().getEmail())) {
            return ResponseEntity.status(404).body(Map.of("error", "Order not found."));
        }

        Map<String, Object> statusDto = new LinkedHashMap<>();
        statusDto.put("orderId", order.getOrderId());
        statusDto.put("displayId", order.getDisplayId());
        statusDto.put("status", order.getStatus());
        statusDto.put("totalAmount", order.getTotalAmount());
        statusDto.put("timestamp", order.getTimestamp());
        return ResponseEntity.ok(statusDto);
    }

    // ================= Pure-Java JSON Helpers =================

    private void applyAutoApproval(Order order, String autoApprovalJson) {
        order.setStatus("New");
        order.setAutoApproveAt(null);
        if (!hasText(autoApprovalJson)) return;

        boolean enabled = extractJsonBoolean(autoApprovalJson, "enabled", false);
        if (!enabled) return;

        boolean immediate = extractJsonBoolean(autoApprovalJson, "immediate", false);
        if (immediate) {
            order.setStatus("Accepted");
            return;
        }

        long mins = extractJsonLong(autoApprovalJson, "minutes", 0L);
        long secs = extractJsonLong(autoApprovalJson, "seconds", 0L);
        long totalSecs = (mins * 60L) + secs;
        if (totalSecs > 0) {
            order.setAutoApproveAt(Instant.now().plusSeconds(totalSecs));
        }
    }

    private double resolveDefaultTaxRate(String billingConfigJson) {
        if (!hasText(billingConfigJson)) return 5.0;

        String defaultName = extractJsonString(billingConfigJson, "defaultTaxGroup");
        if (!hasText(defaultName)) return 5.0;
        if ("No default".equalsIgnoreCase(defaultName.trim())) {
            return 0.0;
        }

        Matcher objMatcher = Pattern.compile("\\{[^{}]*\\}").matcher(billingConfigJson);
        while (objMatcher.find()) {
            String obj = objMatcher.group();
            String groupName = extractJsonString(obj, "name");
            if (defaultName.equalsIgnoreCase(groupName)) {
                return extractJsonDouble(obj, "rate", 5.0);
            }
        }

        Matcher pctMatcher = Pattern.compile("\\((\\d+(?:\\.\\d+)?)%\\)").matcher(defaultName);
        if (pctMatcher.find()) {
            try {
                return Double.parseDouble(pctMatcher.group(1));
            } catch (NumberFormatException ignored) {
            }
        }
        return 5.0;
    }

    private boolean extractJsonBoolean(String json, String key, boolean fallback) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*(true|false)", Pattern.CASE_INSENSITIVE)
                .matcher(json);
        return m.find() ? Boolean.parseBoolean(m.group(1)) : fallback;
    }

    private long extractJsonLong(String json, String key, long fallback) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*\"?(\\d+)\"?").matcher(json);
        if (m.find()) {
            try {
                return Long.parseLong(m.group(1));
            } catch (NumberFormatException ignored) {
            }
        }
        return fallback;
    }

    private double extractJsonDouble(String json, String key, double fallback) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*\"?(\\d+(?:\\.\\d+)?)\"?").matcher(json);
        if (m.find()) {
            try {
                return Double.parseDouble(m.group(1));
            } catch (NumberFormatException ignored) {
            }
        }
        return fallback;
    }

    private String extractJsonString(String json, String key) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        return m.find() ? m.group(1) : "";
    }

    private boolean hasText(String s) {
        return s != null && !s.trim().isEmpty();
    }

    private String stringVal(Object obj) {
        return obj == null ? "" : String.valueOf(obj).trim();
    }

    private record PublicMenuItem(
            Long id,
            String itemName,
            String category,
            Double unitPrice,
            String catalogName
    ) {}
}
