package com.restaurant.auth_service.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class WhatsAppCoreService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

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
                        String body = "text".equals(type) ? msg.path("text").path("body").asText("") : "[" + type + "]";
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
                            evaluateAutoReplyRules(conversationId, body);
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
                """, ex.getMessage(), eventKey);
        }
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

    private void evaluateAutoReplyRules(UUID conversationId, String incomingText) {
        String botMode = jdbc.queryForObject(
                "SELECT bot_mode FROM wa_conversations WHERE id = ?", String.class, conversationId);
        if (!"ACTIVE".equalsIgnoreCase(botMode)) {
            return;
        }
        var rules = jdbc.queryForList("""
            SELECT id, trigger_type, trigger_value, reply_payload_json::text AS reply_json, handoff_action
            FROM wa_chatbot_rules
            WHERE enabled = TRUE
            ORDER BY priority ASC
            """);

        String normalized = incomingText == null ? "" : incomingText.trim().toLowerCase();
        for (var rule : rules) {
            String type = String.valueOf(rule.get("trigger_type"));
            String val = rule.get("trigger_value") == null ? "" : String.valueOf(rule.get("trigger_value")).trim().toLowerCase();
            boolean matched = ("EXACT".equals(type) && normalized.equals(val))
                    || ("CONTAINS".equals(type) && !val.isEmpty() && normalized.contains(val))
                    || "DEFAULT".equals(type);
            if (matched) {
                try {
                    JsonNode payload = mapper.readTree(String.valueOf(rule.get("reply_json")));
                    String replyText = payload.path("text").asText("Thanks for contacting Orders24!");
                    queueOutboundMessage(conversationId, "text", replyText, null, "AUTO_BOT");
                    if ("PAUSE_BOT".equals(String.valueOf(rule.get("handoff_action")))) {
                        jdbc.update("UPDATE wa_conversations SET bot_mode = 'PAUSED' WHERE id = ?", conversationId);
                    }
                } catch (Exception ignored) {}
                break;
            }
        }
    }

    public UUID queueOutboundMessage(UUID conversationId, String type, String textBody, String templateName, String actor) {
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

        return msgId;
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
