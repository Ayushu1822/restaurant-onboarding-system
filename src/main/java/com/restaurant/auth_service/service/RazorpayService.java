package com.restaurant.auth_service.service;

import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

@Service
public class RazorpayService {

    private static final String RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private String basicAuthHeader(String keyId, String keySecret) {
        String creds = keyId + ":" + keySecret;
        return "Basic " + Base64.getEncoder().encodeToString(creds.getBytes(StandardCharsets.UTF_8));
    }

    public boolean verifyCredentials(String keyId, String keySecret) {
        if (keyId == null || keyId.isBlank() || keySecret == null || keySecret.isBlank()) {
            return false;
        }
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(RAZORPAY_API_BASE + "/orders?count=1"))
                    .header("Authorization", basicAuthHeader(keyId.trim(), keySecret.trim()))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            return response.statusCode() >= 200 && response.statusCode() < 300;
        } catch (Exception e) {
            System.err.println("❌ Razorpay credential verification error: " + e.getMessage());
            return false;
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> createOrder(
            String keyId,
            String keySecret,
            long amountInPaise,
            String receipt,
            Map<String, String> notes) {
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("amount", amountInPaise);
            body.put("currency", "INR");
            body.put("receipt", receipt);
            if (notes != null && !notes.isEmpty()) {
                body.put("notes", notes);
            }

            String jsonBody = objectMapper.writeValueAsString(body);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(RAZORPAY_API_BASE + "/orders"))
                    .header("Authorization", basicAuthHeader(keyId.trim(), keySecret.trim()))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(15))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new RuntimeException("Razorpay order creation failed (" + response.statusCode() + "): " + response.body());
            }

            return (Map<String, Object>) objectMapper.readValue(response.body(), Map.class);
        } catch (RuntimeException re) {
            throw re;
        } catch (Exception e) {
            throw new RuntimeException("Failed to call Razorpay Orders API", e);
        }
    }

    public boolean verifyPaymentSignature(
            String razorpayOrderId,
            String razorpayPaymentId,
            String razorpaySignature,
            String keySecret) {
        if (razorpayOrderId == null || razorpayPaymentId == null || razorpaySignature == null || keySecret == null) {
            return false;
        }
        String expected = hmacSha256Hex(razorpayOrderId + "|" + razorpayPaymentId, keySecret);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                razorpaySignature.trim().getBytes(StandardCharsets.UTF_8)
        );
    }

    public boolean verifyWebhookSignature(String rawBody, String headerSignature, String webhookSecret) {
        if (rawBody == null || headerSignature == null || webhookSecret == null) {
            return false;
        }
        String expected = hmacSha256Hex(rawBody, webhookSecret);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                headerSignature.trim().getBytes(StandardCharsets.UTF_8)
        );
    }

    private String hmacSha256Hex(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec spec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(spec);
            byte[] rawHmac = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(rawHmac.length * 2);
            for (byte b : rawHmac) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new RuntimeException("HMAC calculation failed", e);
        }
    }
}
