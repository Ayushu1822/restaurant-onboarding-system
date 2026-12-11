package com.restaurant.auth_service.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.restaurant.auth_service.service.WhatsAppCoreService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/wa")
public class WhatsAppDashboardController {

    private static final Set<String> ALLOWED_BOT_MODES = Set.of("ACTIVE", "PAUSED");

    private final JdbcTemplate jdbc;
    private final WhatsAppCoreService coreService;
    private final ObjectMapper objectMapper;

    public WhatsAppDashboardController(
            JdbcTemplate jdbc,
            WhatsAppCoreService coreService,
            ObjectMapper objectMapper
    ) {
        this.jdbc = jdbc;
        this.coreService = coreService;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/conversations")
    public List> listConversations(@RequestParam(required = false) String q) {
        String search = (q == null || q.isBlank()) ? "%" : "%" + q.trim().toLowerCase() + "%";
        return jdbc.queryForList("""
            SELECT c.id, c.state, c.bot_mode, c.unread_count, c.last_message_at, c.last_customer_message_at,
                   ct.wa_id, ct.phone_e164, ct.display_name, ct.opt_in_status,
                   (SELECT text_body FROM wa_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_preview
            FROM wa_conversations c
            JOIN wa_contacts ct ON ct.id = c.contact_id
            WHERE LOWER(COALESCE(ct.display_name, '')) LIKE ? OR LOWER(COALESCE(ct.phone_e164, '')) LIKE ?
            ORDER BY c.last_message_at DESC NULLS LAST
            """, search, search);
    }

    @GetMapping("/conversations/{id}/messages")
    public List> getMessages(@PathVariable UUID id) {
        jdbc.update("UPDATE wa_conversations SET unread_count = 0 WHERE id = ?", id);
        return jdbc.queryForList("""
            SELECT id, direction, message_type, text_body, template_name, status, error_code, safe_error_message, created_at
            FROM wa_messages
            WHERE conversation_id = ?
            ORDER BY created_at ASC
            """, id);
    }

    @PostMapping("/conversations/{id}/messages")
    public Map<String, Object> sendMessage(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        String type = body.getOrDefault("type", "text");
        String text = body.getOrDefault("text", "").trim();
        String templateName = body.get("templateName");

        if ("text".equalsIgnoreCase(type) && text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message text is required");
        }

        UUID msgId = coreService.queueOutboundMessage(id, type, text, templateName, "WHATSAPP_ADMIN");
        return Map.of("id", msgId, "status", "QUEUED");
    }

    @PatchMapping("/conversations/{id}/bot-mode")
    public Map<String, Object> updateBotMode(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        String mode = body.getOrDefault("botMode", "PAUSED").trim().toUpperCase();
        if (!ALLOWED_BOT_MODES.contains(mode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid botMode: " + mode);
        }
        int updated = jdbc.update(
                "UPDATE wa_conversations SET bot_mode = ?, updated_at = NOW() WHERE id = ?",
                mode,
                id
        );
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found");
        }
        return Map.of("id", id, "botMode", mode);
    }

    @GetMapping("/contacts")
    public List> listContacts() {
        return jdbc.queryForList("""
            SELECT id, wa_id, phone_e164, display_name, opt_in_status, created_at
            FROM wa_contacts
            ORDER BY updated_at DESC NULLS LAST, created_at DESC
            """);
    }

    @GetMapping("/templates")
    public List> listTemplates() {
        return jdbc.queryForList("""
            SELECT id, name, language, category, status, components_json::text AS components, last_synced_at
            FROM wa_message_templates
            ORDER BY name ASC
            """);
    }

    @GetMapping("/rules")
    public List> listRules() {
        return jdbc.queryForList("""
            SELECT id, name, priority, trigger_type, trigger_value, reply_type, reply_payload_json::text AS reply_payload, enabled, handoff_action
            FROM wa_chatbot_rules
            ORDER BY priority ASC
            """);
    }

    @PostMapping("/rules")
    public Map<String, Object> createRule(@RequestBody Map<String, Object> body) {
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        String replyText = String.valueOf(body.getOrDefault("replyText", "")).trim();
        if (name.isEmpty() || replyText.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rule name and replyText are required");
        }

        int priority = 100;
        Object rawPriority = body.get("priority");
        if (rawPriority != null && !String.valueOf(rawPriority).isBlank()) {
            try {
                priority = Integer.parseInt(String.valueOf(rawPriority).trim());
            } catch (NumberFormatException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Priority must be an integer");
            }
        }

        String triggerType = String.valueOf(body.getOrDefault("triggerType", "CONTAINS")).trim().toUpperCase();
        String triggerValue = String.valueOf(body.getOrDefault("triggerValue", "")).trim();
        String handoffAction = String.valueOf(body.getOrDefault("handoffAction", "NONE")).trim().toUpperCase();

        String replyJson;
        try {
            replyJson = objectMapper.writeValueAsString(Map.of("text", replyText));
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to serialize reply payload");
        }

        UUID id = jdbc.queryForObject("""
            INSERT INTO wa_chatbot_rules (
                name, priority, trigger_type, trigger_value, reply_type, reply_payload_json, enabled, handoff_action
            )
            VALUES (?, ?, ?, ?, 'TEXT', ?::jsonb, TRUE, ?)
            RETURNING id
            """, UUID.class, name, priority, triggerType, triggerValue, replyJson, handoffAction);

        return Map.of("id", id);
    }

    @GetMapping("/settings/status")
    public Map<String, Object> getSettingsStatus() {
        List> settings = jdbc.queryForList(
                "SELECT setting_key, nonsecret_value, updated_at FROM wa_app_settings ORDER BY setting_key ASC"
        );
        List> recentEvents = jdbc.queryForList("""
            SELECT id, processing_status, attempts, received_at, processed_at, last_error
            FROM wa_webhook_events
            ORDER BY received_at DESC
            LIMIT 10
            """);
        return Map.of("settings", settings, "recentEvents", recentEvents);
    }
}
