package com.restaurant.auth_service.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/webhooks/whatsapp")
public class WhatsAppWebhookController {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppWebhookController.class);

    @Value("${whatsapp.verify-token:orders24_wa_verify_2026}")
    private String verifyToken;

    // 1. Meta Webhook Verification Handshake (Called when manager clicks "Verify and Save")
    @GetMapping
    public ResponseEntity<String> verifyWebhook(
            @RequestParam(name = "hub.mode", required = false) String mode,
            @RequestParam(name = "hub.verify_token", required = false) String token,
            @RequestParam(name = "hub.challenge", required = false) String challenge) {

        if ("subscribe".equals(mode) && verifyToken.equals(token)) {
            log.info("WhatsApp Webhook verified successfully!");
            return ResponseEntity.ok(challenge);
        }

        log.warn("WhatsApp Webhook verification failed. Received token: {}", token);
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Verification failed");
    }

    // 2. Live Incoming Events (Messages, Button Clicks, Order Carts, Delivery Statuses)
    @PostMapping
    public ResponseEntity<String> receiveWebhookEvent(@RequestBody String payload) {
        log.info("Incoming WhatsApp Webhook Payload: {}", payload);
        // TODO: Parse incoming message / order cart and process asynchronously
        return ResponseEntity.ok("EVENT_RECEIVED");
    }
}