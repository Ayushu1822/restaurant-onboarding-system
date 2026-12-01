package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.Promotion;
import com.restaurant.auth_service.model.PromotionGroup;
import com.restaurant.auth_service.repository.PromotionGroupRepository;
import com.restaurant.auth_service.repository.PromotionRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@CrossOrigin(
    origins = {
        "https://restaurant-onboarding-system.pages.dev",
        "https://restaurant-system-sand-gamma.vercel.app",
        "http://localhost:3000",
        "http://localhost:5173"
    },
    allowCredentials = "true"
)
public class PromotionController {

    @Autowired
    private PromotionGroupRepository groupRepository;

    @Autowired
    private PromotionRepository promotionRepository;

    // --- Promotion Groups Endpoints ---

    @GetMapping("/promotion-groups")
    public List<PromotionGroup> getGroups(@RequestParam String email) {
        return groupRepository.findByRestaurantEmail(email);
    }

    @PostMapping("/promotion-groups")
    public ResponseEntity<?> createGroup(@RequestBody PromotionGroup group) {
        try {
            PromotionGroup savedGroup = groupRepository.save(group);
            return ResponseEntity.ok(savedGroup);
        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", ex.getClass().getSimpleName(), "message", String.valueOf(ex.getMessage())));
        }
    }

    @PutMapping("/promotion-groups/{id}")
    public ResponseEntity<?> updateGroup(@PathVariable String id, @RequestBody PromotionGroup updatedData) {
        return groupRepository.findById(id)
            .map(existing -> {
                existing.setName(updatedData.getName());
                existing.setType(updatedData.getType());
                existing.setDescription(updatedData.getDescription());
                if (updatedData.getRestaurantEmail() != null) {
                    existing.setRestaurantEmail(updatedData.getRestaurantEmail());
                }
                return ResponseEntity.ok(groupRepository.save(existing));
            })
            .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/promotion-groups/{id}")
    public ResponseEntity<?> deleteGroup(@PathVariable String id) {
        if (!groupRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        groupRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    // --- Promotions Endpoints ---

    @GetMapping("/promotions")
    public List<Promotion> getPromotions(@RequestParam String email) {
        return promotionRepository.findByRestaurantEmail(email);
    }

    @PostMapping("/promotions")
    public ResponseEntity<?> createPromotion(@RequestBody Promotion promotion) {
        try {
            Promotion savedPromo = promotionRepository.save(promotion);
            return ResponseEntity.ok(savedPromo);
        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", ex.getClass().getSimpleName(), "message", String.valueOf(ex.getMessage())));
        }
    }
}