package com.restaurant.auth_service.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class WhatsAppCoreService {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppCoreService.class);
    private static final Duration SERVICE_WINDOW = Duration.ofHours(24);
    private static final String MENU_CTA_BUTTON_TEXT = "Start Ordering";

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Value("${whatsapp.meta.phone-number-id:}")
    private String phoneNumberId;

    @Value("${whatsapp.meta.access-token:}")
    private String accessToken;

    @Value("${whatsapp.meta.graph-version:v21.0}")
    private String graphVersion;

    @Value("${whatsapp.meta.order-status-template:order_status_update}")
    private String orderStatusTemplateName;

    @Value("${whatsapp.meta.order-status-template-lang:en_US}")
    private String orderStatusTemplateLang;

    @Value("${app.public-menu-base-url:https://restaurant-onboarding-system.pages.dev/menu}")
    private String publicMenuBaseUrl;

    public WhatsAppCoreService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void ingestAndProcessWebhook(String rawJson) {
        String eventKey = sha256Hex(rawJson);
        int inserted = jdbc.update("""
            INSERT INTO wa_webhook_events (event_key, payload_json, signature_valid, processing_status, attempts)
            VALUES (?, ?::jsonb, TRUE, 'PENDING', 1)
            ON CONFLICT (event_key) DO NOTHING
            """, eventKey, rawJson);

        if (inserted == 0) {
            return;
        }

        try {
            JsonNode root = mapper.readTree(rawJson);
            for (JsonNode entry : root.path("entry")) {
                for (JsonNode change : entry.path("changes")) {
                    JsonNode value = change.path("value");
                    JsonNode metadata = value.path("metadata");
                    String incomingPhoneNumberId = metadata.path("phone_number_id").asText("");
                    String incomingDisplayPhone = metadata.path("display_phone_number").asText("");

                    Map<String, String> contactNames = new HashMap<>();
                    for (JsonNode contact : value.path("contacts")) {
                        contactNames.put(
                                contact.path("wa_id").asText(),
                                contact.path("profile").path("name").asText(null)
                        );
                    }

                    for (JsonNode msg : value.path("messages")) {
                        String fromWaId = msg.path("from").asText();
                        String wamid = msg.path("id").asText();
                        String type = msg.path("type").asText("unknown");
                        String body = extractIncomingBody(msg, type);
                        String displayName = contactNames.getOrDefault(fromWaId, fromWaId);

                        UUID contactId = upsertContact(fromWaId, displayName);
                        UUID conversationId = upsertConversation(contactId, true);

                        int msgInserted = jdbc.update("""
                            INSERT INTO wa_messages (
                                conversation_id, direction, provider_message_id, message_type,
                                text_body, payload_json, status, received_at
                            )
                            VALUES (?, 'INBOUND', ?, ?, ?, ?::jsonb, 'RECEIVED', NOW())
                            ON CONFLICT (provider_message_id) DO NOTHING
                            """, conversationId, wamid, type, body, msg.toString());

                        if (msgInserted > 0) {
                            evaluateAutoReplyRules(
                                    conversationId,
                                    body,
                                    incomingDisplayPhone,
                                    incomingPhoneNumberId
                            );
                        }
                    }

                    for (JsonNode st : value.path("statuses")) {
                        String wamid = st.path("id").asText();
                        String status = st.path("status").asText().toUpperCase();
                        long ts = st.path("timestamp").asLong(Instant.now().getEpochSecond());

                        jdbc.update("""
                            INSERT INTO wa_message_status_events (provider_message_id, status, event_timestamp, recipient_wa_id)
                            VALUES (?, ?, to_timestamp(?), ?)
                            ON CONFLICT (provider_message_id, status, event_timestamp) DO NOTHING
                            """, wamid, status.toLowerCase(), ts, st.path("recipient_id").asText(null));

                        if ("FAILED".equals(status)) {
                            JsonNode firstErr = st.path("errors").path(0);
                            String errCode = firstErr.path("code").asText("META_FAILED");
                            String details = firstErr.path("error_data").path("details").asText("");
                            String title = firstErr.path("message").asText(firstErr.path("title").asText("Delivery failed"));
                            String combinedMsg = details.isBlank() ? title : (title + " - " + details);

                            jdbc.update("""
                                UPDATE wa_messages
                                SET status = 'FAILED',
                                    error_code = COALESCE(error_code, ?),
                                    safe_error_message = COALESCE(safe_error_message, ?)
                                WHERE provider_message_id = ?
                                """, safeCode(errCode), safeMessage(combinedMsg), wamid);
                        } else {
                            jdbc.update("""
                                UPDATE wa_messages
                                SET status = ?,
                                    sent_at = CASE WHEN ? = 'SENT' THEN COALESCE(sent_at, NOW()) ELSE sent_at END,
                                    delivered_at = CASE WHEN ? = 'DELIVERED' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
                                    read_at = CASE WHEN ? = 'READ' THEN COALESCE(read_at, NOW()) ELSE read_at END
                                WHERE provider_message_id = ?
                                  AND status <> 'READ'
                                """, status, status, status, status, wamid);
                        }
                    }
                }
            }

            jdbc.update("""
                UPDATE wa_webhook_events
                SET processing_status = 'PROCESSED', processed_at = NOW()
                WHERE event_key = ?
                """, eventKey);
        } catch (Exception ex) {
            jdbc.update("""
                UPDATE wa_webhook_events
                SET processing_status = 'FAILED', last_error = ?
                WHERE event_key = ?
                """, safeMessage(ex.getMessage()), eventKey);
        }
    }

    private String extractIncomingBody(JsonNode msg, String type) {
        if ("text".equals(type)) {
            return msg.path("text").path("body").asText("");
        }
        if ("button".equals(type)) {
            String text = msg.path("button").path("text").asText("");
            return text.isBlank() ? msg.path("button").path("payload").asText("[button]") : text;
        }
        if ("interactive".equals(type)) {
            JsonNode interactive = msg.path("interactive");
            String interType = interactive.path("type").asText("");
            if ("button_reply".equals(interType)) {
                String title = interactive.path("button_reply").path("title").asText("");
                return title.isBlank() ? interactive.path("button_reply").path("id").asText("[button_reply]") : title;
            }
            if ("list_reply".equals(interType)) {
                String title = interactive.path("list_reply").path("title").asText("");
                return title.isBlank() ? interactive.path("list_reply").path("id").asText("[list_reply]") : title;
            }
        }
        return "[" + type + "]";
    }

    private UUID upsertContact(String waId, String displayName) {
        String phoneE164 = waId.startsWith("+") ? waId : "+" + waId;
        return jdbc.queryForObject("""
            INSERT INTO wa_contacts (wa_id, phone_e164, display_name, opt_in_status)
            VALUES (?, ?, ?, 'OPTED_IN')
            ON CONFLICT (wa_id) DO UPDATE
            SET display_name = COALESCE(EXCLUDED.display_name, wa_contacts.display_name),
                updated_at = NOW()
            RETURNING id
            """, UUID.class, waId, phoneE164, displayName);
    }

    private UUID upsertConversation(UUID contactId, boolean inbound) {
        return jdbc.queryForObject("""
            INSERT INTO wa_conversations (contact_id, state, last_customer_message_at, last_message_at, unread_count)
            VALUES (?, 'OPEN', NOW(), NOW(), ?)
            ON CONFLICT (contact_id) DO UPDATE
            SET state = 'OPEN',
                last_customer_message_at = CASE WHEN ? THEN NOW() ELSE wa_conversations.last_customer_message_at END,
                last_message_at = NOW(),
                unread_count = CASE WHEN ? THEN wa_conversations.unread_count + 1 ELSE wa_conversations.unread_count END,
                updated_at = NOW()
            RETURNING id
            """, UUID.class, contactId, inbound ? 1 : 0, inbound, inbound);
    }

    private boolean isWithinServiceWindow(UUID conversationId) {
        Timestamp lastCustomerMsg = jdbc.queryForObject(
                "SELECT last_customer_message_at FROM wa_conversations WHERE id = ?",
                Timestamp.class,
                conversationId
        );
        if (lastCustomerMsg == null) {
            return false;
        }
        Instant cutoff = Instant.now().minus(SERVICE_WINDOW);
        return lastCustomerMsg.toInstant().isAfter(cutoff);
    }

    private boolean isMenuTrigger(String normalizedText) {
        if (normalizedText == null || normalizedText.isBlank()) {
            return false;
        }
        return normalizedText.equals("hi")
                || normalizedText.equals("hii")
                || normalizedText.equals("hiii")
                || normalizedText.equals("hello")
                || normalizedText.equals("hey")
                || normalizedText.contains("menu")
                || normalizedText.equals("order")
                || normalizedText.equals("order now")
                || normalizedText.equals("start order");
    }

    private Map<String, Object> findRestaurantByWhatsAppNumber(String displayPhoneNumber) {
        if (displayPhoneNumber == null || displayPhoneNumber.isBlank()) {
            return null;
        }
        String digits = displayPhoneNumber.replaceAll("\\D", "");
        if (digits.isBlank()) {
            return null;
        }
        String last10 = digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;

        var rows = jdbc.queryForList("""
            SELECT restaurant_id,
                   COALESCE(NULLIF(TRIM(online_restaurant_name), ''), business_name) AS display_name,
                   slug
            FROM pg_restaurant_profiles
            WHERE slug IS NOT NULL AND TRIM(slug) <> ''
              AND (
                  regexp_replace(COALESCE(whatsapp_number, ''), '\\D', '', 'g') = ?
                  OR RIGHT(regexp_replace(COALESCE(whatsapp_number, ''), '\\D', '', 'g'), 10) = ?
                  OR regexp_replace(COALESCE(phone_number, ''), '\\D', '', 'g') = ?
                  OR RIGHT(regexp_replace(COALESCE(phone_number, ''), '\\D', '', 'g'), 10) = ?
              )
            LIMIT 1
            """, digits, last10, digits, last10);

        return rows.isEmpty() ? null : rows.get(0);
    }

    private void evaluateAutoReplyRules(
            UUID conversationId,
            String incomingText,
            String incomingDisplayPhone,
            String incomingPhoneNumberId
    ) {
        String botMode = jdbc.queryForObject(
                "SELECT bot_mode FROM wa_conversations WHERE id = ?", String.class, conversationId);
        if (!"ACTIVE".equalsIgnoreCase(botMode)) {
            return;
        }

        String normalized = incomingText == null ? "" : incomingText.trim().toLowerCase();

        // 1. Dynamic Digital Menu CTA Card for the messaged restaurant
        if (isMenuTrigger(normalized)) {
            Map<String, Object> restaurant = findRestaurantByWhatsAppNumber(incomingDisplayPhone);
            if (restaurant != null) {
                String slug = String.valueOf(restaurant.get("slug")).trim();
                String restName = restaurant.get("display_name") == null
                        ? "Digital Menu"
                        : String.valueOf(restaurant.get("display_name")).trim();

                String baseUrl = (publicMenuBaseUrl == null || publicMenuBaseUrl.isBlank())
                        ? "https://restaurant-onboarding-system.pages.dev/menu"
                        : publicMenuBaseUrl.replaceAll("/+$", "");
                String menuUrl = baseUrl + "/" + slug;

                String cardBody = "Click the link below to open " + restName + "'s digital menu and place your order.";
                queueOutboundMenuCtaCard(
                        conversationId,
                        restName,
                        cardBody,
                        MENU_CTA_BUTTON_TEXT,
                        menuUrl,
                        incomingPhoneNumberId
                );
                return;
            } else {
                log.warn("Menu trigger received for WhatsApp number '{}', but no matching restaurant with a slug was found in pg_restaurant_profiles.", incomingDisplayPhone);
            }
        }

        // 2. Fallback to saved database automation rules
        var rules = jdbc.queryForList("""
            SELECT id, trigger_type, trigger_value, reply_payload_json::text AS reply_json, handoff_action
            FROM wa_chatbot_rules
            WHERE enabled = TRUE
            ORDER BY priority ASC
            """);

        for (var rule : rules) {
            String type = rule.get("trigger_type") == null
                    ? ""
                    : String.valueOf(rule.get("trigger_type")).trim().toUpperCase();
            String val = rule.get("trigger_value") == null
                    ? ""
                    : String.valueOf(rule.get("trigger_value")).trim().toLowerCase();
            String handoff = rule.get("handoff_action") == null
                    ? "NONE"
                    : String.valueOf(rule.get("handoff_action")).trim().toUpperCase();

            boolean matched = ("EXACT".equals(type) && normalized.equals(val))
                    || ("CONTAINS".equals(type) && !val.isEmpty() && normalized.contains(val))
                    || "DEFAULT".equals(type);
            if (matched) {
                try {
                    JsonNode payload = mapper.readTree(String.valueOf(rule.get("reply_json")));
                    String replyText = payload.path("text").asText("Thanks for contacting Orders24!");
                    queueOutboundMessage(conversationId, "text", replyText, null, "AUTO_BOT", incomingPhoneNumberId);
                    if ("PAUSE_BOT".equals(handoff)) {
                        jdbc.update("UPDATE wa_conversations SET bot_mode = 'PAUSED' WHERE id = ?", conversationId);
                    }
                } catch (Exception ignored) {}
                break;
            }
        }
    }

    public UUID queueOutboundMenuCtaCard(
            UUID conversationId,
            String headerText,
            String bodyText,
            String buttonLabel,
            String targetUrl,
            String senderPhoneNumberId
    ) {
        String previewText = bodyText + " [" + buttonLabel + ": " + targetUrl + "]";

        UUID msgId = jdbc.queryForObject("""
            INSERT INTO wa_messages (conversation_id, direction, message_type, text_body, status, sent_at)
            VALUES (?, 'OUTBOUND', 'interactive', ?, 'QUEUED', NOW())
            RETURNING id
            """, UUID.class, conversationId, previewText);

        jdbc.update("""
            UPDATE wa_conversations
            SET last_message_at = NOW(), unread_count = 0, updated_at = NOW()
            WHERE id = ?
            """, conversationId);

        dispatchCtaUrlCardToMeta(msgId, conversationId, headerText, bodyText, buttonLabel, targetUrl, senderPhoneNumberId);
        return msgId;
    }

    private void dispatchCtaUrlCardToMeta(
            UUID msgId,
            UUID conversationId,
            String headerText,
            String bodyText,
            String buttonLabel,
            String targetUrl,
            String senderPhoneNumberId
    ) {
        String activePhoneId = resolveActivePhoneNumberId(senderPhoneNumberId);
        if (activePhoneId.isBlank() || accessToken == null || accessToken.isBlank()) {
            markOutboundFailed(msgId, "META_CONFIG_MISSING", "Missing META_PHONE_NUMBER_ID or META_ACCESS_TOKEN");
            return;
        }

        try {
            String recipientWaId = resolveRecipientWaId(conversationId);
            if (recipientWaId == null || recipientWaId.isBlank()) {
                markOutboundFailed(msgId, "MISSING_RECIPIENT", "Recipient wa_id not found for conversation");
                return;
            }

            String safeHeader = (headerText == null || headerText.isBlank()) ? "Orders24 Menu" : headerText.trim();
            if (safeHeader.length() > 60) {
                safeHeader = safeHeader.substring(0, 60);
            }

            String safeButton = (buttonLabel == null || buttonLabel.isBlank()) ? MENU_CTA_BUTTON_TEXT : buttonLabel.trim();
            if (safeButton.length() > 20) {
                safeButton = safeButton.substring(0, 20);
            }

            Map<String, Object> headerObj = new LinkedHashMap<>();
            headerObj.put("type", "text");
            headerObj.put("text", safeHeader);

            Map<String, Object> bodyObj = new LinkedHashMap<>();
            bodyObj.put("text", bodyText);

            Map<String, Object> footerObj = new LinkedHashMap<>();
            footerObj.put("text", "Powered by Orders24");

            Map<String, Object> paramsObj = new LinkedHashMap<>();
            paramsObj.put("display_text", safeButton);
            paramsObj.put("url", targetUrl);

            Map<String, Object> actionObj = new LinkedHashMap<>();
            actionObj.put("name", "cta_url");
            actionObj.put("parameters", paramsObj);

            Map<String, Object> interactiveObj = new LinkedHashMap<>();
            interactiveObj.put("type", "cta_url");
            interactiveObj.put("header", headerObj);
            interactiveObj.put("body", bodyObj);
            interactiveObj.put("footer", footerObj);
            interactiveObj.put("action", actionObj);

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("messaging_product", "whatsapp");
            payload.put("recipient_type", "individual");
            payload.put("to", recipientWaId.replaceAll("^\\+", "").trim());
            payload.put("type", "interactive");
            payload.put("interactive", interactiveObj);

            sendGraphPayload(msgId, payload, activePhoneId);
        } catch (Exception ex) {
            log.error("Failed to dispatch WhatsApp CTA URL card {} to Meta", msgId, ex);
            markOutboundFailed(msgId, "DISPATCH_ERROR", ex.getMessage());
        }
    }

    @Transactional
    public UUID notifyOrderStatusChange(
            String customerPhone,
            String customerName,
            String orderNumber,
            String newStatus,
            String restaurantName
    ) {
        if (customerPhone == null || customerPhone.isBlank()) {
            log.warn("Skipping WhatsApp order status notification for order {}: missing customer phone", orderNumber);
            return null;
        }

        String digits = customerPhone.replaceAll("\\D", "");
        if (digits.length() == 10) {
            digits = "91" + digits;
        }
        if (digits.isBlank()) {
            log.warn("Skipping WhatsApp order status notification for order {}: invalid phone {}", orderNumber, customerPhone);
            return null;
        }

        String safeName = (customerName == null || customerName.isBlank()) ? "Customer" : customerName.trim();
        String safeShop = (restaurantName == null || restaurantName.isBlank()) ? "Orders24" : restaurantName.trim();
        String safeOrder = (orderNumber == null || orderNumber.isBlank()) ? "your order" : orderNumber.trim();
        String normalizedStatus = (newStatus == null || newStatus.isBlank()) ? "UPDATED" : newStatus.trim().toUpperCase();

        UUID contactId = upsertContact(digits, safeName);
        UUID conversationId = upsertConversation(contactId, false);

        String humanMessage = buildOrderStatusMessage(safeName, safeShop, safeOrder, normalizedStatus);

        if (isWithinServiceWindow(conversationId)) {
            return queueOutboundMessage(conversationId, "text", humanMessage, null, "ORDER_STATUS_BOT");
        }

        String statusLabel = formatStatusLabel(normalizedStatus);
        String[] templateParams = new String[]{
                safeShop,
                safeOrder + " - " + statusLabel
        };

        return queueOutboundTemplate(
                conversationId,
                orderStatusTemplateName,
                orderStatusTemplateLang,
                templateParams,
                humanMessage,
                "ORDER_STATUS_BOT"
        );
    }

    public UUID queueOutboundTemplate(
            UUID conversationId,
            String templateName,
            String languageCode,
            String[] bodyParams,
            String previewText,
            String actor
    ) {
        String tplName = (templateName == null || templateName.isBlank()) ? "order_status_update" : templateName.trim();
        String lang = (languageCode == null || languageCode.isBlank()) ? "en_US" : languageCode.trim();

        UUID msgId = jdbc.queryForObject("""
            INSERT INTO wa_messages (conversation_id, direction, message_type, text_body, template_name, status, sent_at)
            VALUES (?, 'OUTBOUND', 'template', ?, ?, 'QUEUED', NOW())
            RETURNING id
            """, UUID.class, conversationId, previewText, tplName);

        jdbc.update("""
            UPDATE wa_conversations
            SET last_message_at = NOW(), unread_count = 0, updated_at = NOW()
            WHERE id = ?
            """, conversationId);

        dispatchTemplateToMeta(msgId, conversationId, tplName, lang, bodyParams, null);
        return msgId;
    }

    private String formatStatusLabel(String status) {
        switch (status) {
            case "NEW":
            case "PLACED":
            case "CONFIRMED":
                return "Confirmed";
            case "ACCEPTED":
                return "Accepted";
            case "PREPARING":
            case "COOKING":
            case "IN_PROGRESS":
                return "Being Prepared";
            case "READY":
            case "PACKED":
                return "Ready";
            case "OUT_FOR_DELIVERY":
            case "DISPATCHED":
                return "Out for Delivery";
            case "PICKED UP":
            case "DELIVERED":
            case "COMPLETED":
                return "Completed";
            case "CANCELLED":
                return "Cancelled";
            default:
                return status;
        }
    }

    private String buildOrderStatusMessage(String name, String shop, String orderNo, String status) {
        switch (status) {
            case "NEW":
            case "PLACED":
            case "CONFIRMED":
                return "Hi " + name + ", we received your order (" + orderNo + ") at " + shop + ". We'll keep you updated!";
            case "ACCEPTED":
                return "Hi " + name + ", your order (" + orderNo + ") has been accepted by " + shop + ".";
            case "PREPARING":
            case "COOKING":
            case "IN_PROGRESS":
                return "Good news " + name + "! Your order (" + orderNo + ") at " + shop + " is now being prepared.";
            case "READY":
            case "PACKED":
                return "Hi " + name + ", your order (" + orderNo + ") at " + shop + " is ready!";
            case "OUT_FOR_DELIVERY":
            case "DISPATCHED":
                return "Hi " + name + ", your order (" + orderNo + ") from " + shop + " is out for delivery.";
            case "PICKED UP":
            case "DELIVERED":
            case "COMPLETED":
                return "Your order (" + orderNo + ") from " + shop + " is complete. Thank you for ordering with " + shop + "!";
            case "CANCELLED":
                return "Hi " + name + ", your order (" + orderNo + ") at " + shop + " was cancelled. Reply here if you need help.";
            default:
                return "Hi " + name + ", your order (" + orderNo + ") at " + shop + " status is now: " + status + ".";
        }
    }

    public UUID queueOutboundMessage(UUID conversationId, String type, String textBody, String templateName, String actor) {
        return queueOutboundMessage(conversationId, type, textBody, templateName, actor, null);
    }

    public UUID queueOutboundMessage(
            UUID conversationId,
            String type,
            String textBody,
            String templateName,
            String actor,
            String senderPhoneNumberId
    ) {
        UUID msgId = jdbc.queryForObject("""
            INSERT INTO wa_messages (conversation_id, direction, message_type, text_body, template_name, status, sent_at)
            VALUES (?, 'OUTBOUND', ?, ?, ?, 'QUEUED', NOW())
            RETURNING id
            """, UUID.class, conversationId, type, textBody, templateName);

        jdbc.update("""
            UPDATE wa_conversations
            SET last_message_at = NOW(), unread_count = 0, updated_at = NOW()
            WHERE id = ?
            """, conversationId);

        if ("template".equalsIgnoreCase(type)) {
            dispatchTemplateToMeta(
                    msgId,
                    conversationId,
                    templateName,
                    orderStatusTemplateLang,
                    new String[0],
                    senderPhoneNumberId
            );
        } else {
            dispatchToMeta(msgId, conversationId, type, textBody, templateName, senderPhoneNumberId);
        }
        return msgId;
    }

    private void dispatchTemplateToMeta(
            UUID msgId,
            UUID conversationId,
            String templateName,
            String languageCode,
            String[] bodyParams,
            String senderPhoneNumberId
    ) {
        String activePhoneId = resolveActivePhoneNumberId(senderPhoneNumberId);
        if (activePhoneId.isBlank() || accessToken == null || accessToken.isBlank()) {
            markOutboundFailed(msgId, "META_CONFIG_MISSING", "Missing META_PHONE_NUMBER_ID or META_ACCESS_TOKEN");
            return;
        }

        try {
            String recipientWaId = resolveRecipientWaId(conversationId);
            if (recipientWaId == null || recipientWaId.isBlank()) {
                markOutboundFailed(msgId, "MISSING_RECIPIENT", "Recipient wa_id not found for conversation");
                return;
            }

            Map<String, Object> langObj = new LinkedHashMap<>();
            langObj.put("code", (languageCode == null || languageCode.isBlank()) ? "en_US" : languageCode.trim());

            Map<String, Object> templateObj = new LinkedHashMap<>();
            templateObj.put("name", templateName.trim());
            templateObj.put("language", langObj);

            if (bodyParams != null && bodyParams.length > 0) {
                Object[] paramsArray = new Object[bodyParams.length];
                for (int i = 0; i < bodyParams.length; i++) {
                    Map<String, Object> param = new LinkedHashMap<>();
                    param.put("type", "text");
                    param.put("text", bodyParams[i] == null ? "" : bodyParams[i]);
                    paramsArray[i] = param;
                }

                Map<String, Object> bodyComponent = new LinkedHashMap<>();
                bodyComponent.put("type", "body");
                bodyComponent.put("parameters", paramsArray);

                templateObj.put("components", new Object[]{bodyComponent});
            }

            Map<String, Object> bodyMap = new LinkedHashMap<>();
            bodyMap.put("messaging_product", "whatsapp");
            bodyMap.put("recipient_type", "individual");
            bodyMap.put("to", recipientWaId.replaceAll("^\\+", "").trim());
            bodyMap.put("type", "template");
            bodyMap.put("template", templateObj);

            sendGraphPayload(msgId, bodyMap, activePhoneId);
        } catch (Exception ex) {
            log.error("Failed to dispatch WhatsApp template message {} to Meta", msgId, ex);
            markOutboundFailed(msgId, "DISPATCH_ERROR", ex.getMessage());
        }
    }

    private void dispatchToMeta(
            UUID msgId,
            UUID conversationId,
            String type,
            String textBody,
            String templateName,
            String senderPhoneNumberId
    ) {
        String activePhoneId = resolveActivePhoneNumberId(senderPhoneNumberId);
        if (activePhoneId.isBlank() || accessToken == null || accessToken.isBlank()) {
            markOutboundFailed(msgId, "META_CONFIG_MISSING", "Missing META_PHONE_NUMBER_ID or META_ACCESS_TOKEN");
            return;
        }

        try {
            String recipientWaId = resolveRecipientWaId(conversationId);
            if (recipientWaId == null || recipientWaId.isBlank()) {
                markOutboundFailed(msgId, "MISSING_RECIPIENT", "Recipient wa_id not found for conversation");
                return;
            }

            String normalizedTo = recipientWaId.replaceAll("^\\+", "").trim();
            String normalizedType = (type == null || type.isBlank()) ? "text" : type.trim().toLowerCase();

            Map<String, Object> bodyMap = new LinkedHashMap<>();
            bodyMap.put("messaging_product", "whatsapp");
            bodyMap.put("recipient_type", "individual");
            bodyMap.put("to", normalizedTo);

            if ("template".equals(normalizedType) && templateName != null && !templateName.isBlank()) {
                Map<String, Object> langObj = new LinkedHashMap<>();
                langObj.put("code", (orderStatusTemplateLang == null || orderStatusTemplateLang.isBlank()) ? "en_US" : orderStatusTemplateLang.trim());

                Map<String, Object> templateObj = new LinkedHashMap<>();
                templateObj.put("name", templateName.trim());
                templateObj.put("language", langObj);

                bodyMap.put("type", "template");
                bodyMap.put("template", templateObj);
            } else {
                Map<String, Object> textObj = new LinkedHashMap<>();
                textObj.put("preview_url", false);
                textObj.put("body", textBody == null ? "" : textBody);

                bodyMap.put("type", "text");
                bodyMap.put("text", textObj);
            }

            sendGraphPayload(msgId, bodyMap, activePhoneId);
        } catch (Exception ex) {
            log.error("Failed to dispatch WhatsApp message {} to Meta", msgId, ex);
            markOutboundFailed(msgId, "DISPATCH_ERROR", ex.getMessage());
        }
    }

    private String resolveActivePhoneNumberId(String overridePhoneNumberId) {
        if (overridePhoneNumberId != null && !overridePhoneNumberId.isBlank()) {
            return overridePhoneNumberId.trim();
        }
        return phoneNumberId == null ? "" : phoneNumberId.trim();
    }

    private String resolveRecipientWaId(UUID conversationId) {
        return jdbc.queryForObject("""
            SELECT ct.wa_id
            FROM wa_conversations c
            JOIN wa_contacts ct ON ct.id = c.contact_id
            WHERE c.id = ?
            """, String.class, conversationId);
    }

    private void sendGraphPayload(UUID msgId, Map<String, Object> bodyMap, String activePhoneNumberId) throws Exception {
        String jsonBody = mapper.writeValueAsString(bodyMap);
        String version = (graphVersion == null || graphVersion.isBlank()) ? "v21.0" : graphVersion.trim();
        String url = "https://graph.facebook.com/" + version + "/" + activePhoneNumberId.trim() + "/messages";

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .header("Authorization", "Bearer " + accessToken.trim())
                .header("Content-Type", "application/json")
                .timeout(Duration.ofSeconds(15))
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        JsonNode respJson = safeParseJson(response.body());

        if (response.statusCode() >= 200 && response.statusCode() < 300) {
            String wamid = respJson.path("messages").path(0).path("id").asText(null);
            jdbc.update("""
                UPDATE wa_messages
                SET status = 'SENT',
                    provider_message_id = COALESCE(?, provider_message_id),
                    payload_json = ?::jsonb,
                    sent_at = NOW(),
                    error_code = NULL,
                    safe_error_message = NULL
                WHERE id = ?
                """, wamid, response.body(), msgId);
        } else {
            String errCode = respJson.path("error").path("code").asText("HTTP_" + response.statusCode());
            String errMsg = respJson.path("error").path("message").asText(response.body());
            markOutboundFailed(msgId, errCode, errMsg);
        }
    }

    private void markOutboundFailed(UUID msgId, String errorCode, String errorMessage) {
        jdbc.update("""
            UPDATE wa_messages
            SET status = 'FAILED',
                error_code = ?,
                safe_error_message = ?
            WHERE id = ?
            """, safeCode(errorCode), safeMessage(errorMessage), msgId);
    }

    private JsonNode safeParseJson(String raw) {
        try {
            return (raw == null || raw.isBlank()) ? mapper.createObjectNode() : mapper.readTree(raw);
        } catch (Exception e) {
            return mapper.createObjectNode();
        }
    }

    private String safeCode(String code) {
        if (code == null || code.isBlank()) return "UNKNOWN";
        return code.length() > 64 ? code.substring(0, 64) : code;
    }

    private String safeMessage(String msg) {
        if (msg == null || msg.isBlank()) return "Unknown error";
        String cleaned = msg.replaceAll("[\r\n]+", " ").trim();
        return cleaned.length() > 500 ? cleaned.substring(0, 500) : cleaned;
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return UUID.randomUUID().toString();
        }
    }
}
