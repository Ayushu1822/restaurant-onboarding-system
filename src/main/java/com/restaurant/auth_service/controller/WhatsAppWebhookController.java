package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.config.WebhookSignatureVerifier;
import com.restaurant.auth_service.service.WhatsAppCoreService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/v1/webhooks/whatsapp")
public class WhatsAppWebhookController {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppWebhookController.class);

    @Value("${whatsapp.meta.verify-token:${whatsapp.verify-token:orders24_wa_verify_2026}}")
    private String verifyToken;

    private final WebhookSignatureVerifier signatureVerifier;
    private final WhatsAppCoreService coreService;

    public WhatsAppWebhookController(WebhookSignatureVerifier signatureVerifier,
                                     WhatsAppCoreService coreService) {
        this.signatureVerifier = signatureVerifier;
        this.coreService = coreService;
    }

    // 1. Meta Webhook Verification Handshake (Called when manager clicks "Verify and Save")
    @GetMapping
    public ResponseEntity<String> verifyWebhook(
            @RequestParam(name = "hub.mode", required = false) String mode,
            @RequestParam(name = "hub.verify_token", required = false) String token,
            @RequestParam(name = "hub.challenge", required = false) String challenge) {

        if ("subscribe".equals(mode) && verifyToken.equals(token) && challenge != null) {
            log.info("WhatsApp Webhook verified successfully!");
            return ResponseEntity.ok(challenge);
        }

        log.warn("WhatsApp Webhook verification failed. Received token: {}", token);
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Verification failed");
    }

    // 2. Live Incoming Events (Messages, Button Clicks, Order Carts, Delivery Statuses)
    @PostMapping
    public ResponseEntity<String> receiveWebhookEvent(
            @RequestHeader(name = "X-Hub-Signature-256", required = false) String signature,
            @RequestBody byte[] rawPayload) {

        if (!signatureVerifier.isValidSignature(rawPayload, signature)) {
            log.warn("WhatsApp Webhook rejected: invalid or missing X-Hub-Signature-256 header");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid signature");
        }

        String payload = new String(rawPayload, StandardCharsets.UTF_8);
        log.info("Incoming WhatsApp Webhook Payload: {}", payload);
        coreService.ingestAndProcessWebhook(payload);
        return ResponseEntity.ok("EVENT_RECEIVED");
    }
}
