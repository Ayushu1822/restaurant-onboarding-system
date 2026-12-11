package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.service.WhatsAppCoreService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/wa")
public class WhatsAppDashboardController {

    private final JdbcTemplate jdbc;
    private final WhatsAppCoreService coreService;

    public WhatsAppDashboardController(JdbcTemplate jdbc, WhatsAppCoreService coreService) {
        this.jdbc = jdbc;
        this.coreService = coreService;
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
            WHERE LOWER(COALESCE(ct.display_name, '')) LIKE ? OR ct.phone_e164 LIKE ?
            ORDER BY c.last_message_at DESC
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
        String text = body.getOrDefault("text", "");
        String templateName = body.get("templateName");
        UUID msgId = coreService.queueOutboundMessage(id, type, text, templateName, "WHATSAPP_ADMIN");
        return Map.of("id", msgId, "status", "QUEUED");
    }

    @PatchMapping("/conversations/{id}/bot-mode")
    public Map<String, Object> updateBotMode(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        String mode = body.getOrDefault("botMode", "PAUSED");
        jdbc.update("UPDATE wa_conversations SET bot_mode = ?, updated_at = NOW() WHERE id = ?", mode, id);
        return Map.of("id", id, "botMode", mode);
    }

    @GetMapping("/contacts")
    public List> listContacts() {
        return jdbc.queryForList("""
            SELECT id, wa_id, phone_e164, display_name, opt_in_status, created_at
            FROM wa_contacts
            ORDER BY updated_at DESC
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
        String replyJson = "{\"text\":\"" + String.valueOf(body.getOrDefault("replyText", "")).replace("\"", "\\\"") + "\"}";
        UUID id = jdbc.queryForObject("""
            INSERT INTO wa_chatbot_rules (name, priority, trigger_type, trigger_value, reply_type, reply_payload_json, enabled, handoff_action)
            VALUES (?, ?, ?, ?, 'TEXT', ?::jsonb, TRUE, ?)
            RETURNING id
            """, UUID.class,
                body.getOrDefault("name", "New Rule"),
                Integer.parseInt(String.valueOf(body.getOrDefault("priority", 100))),
                body.getOrDefault("triggerType", "CONTAINS"),
                body.getOrDefault("triggerValue", ""),
                replyJson,
                body.getOrDefault("handoffAction", "NONE"));
        return Map.of("id", id);
    }

    @GetMapping("/settings/status")
    public Map<String, Object> getSettingsStatus() {
        List> settings = jdbc.queryForList("SELECT setting_key, nonsecret_value, updated_at FROM wa_app_settings");
        List> recentEvents = jdbc.queryForList("""
            SELECT id, processing_status, attempts, received_at, processed_at, last_error
            FROM wa_webhook_events
            ORDER BY received_at DESC
            LIMIT 10
            """);
        return Map.of("settings", settings, "recentEvents", recentEvents);
    }
}
