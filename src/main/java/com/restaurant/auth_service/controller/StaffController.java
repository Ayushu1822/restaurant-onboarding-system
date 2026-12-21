package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.Staff;
import com.restaurant.auth_service.repository.StaffRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping({"/api/staff", "/api/v1/staff"})
@CrossOrigin(
    origins = {
        "https://restaurant-onboarding-system.pages.dev",
        "https://restaurant-system-sand-gamma.vercel.app",
        "http://localhost:3000",
        "http://localhost:5173"
    },
    allowCredentials = "true"
)
public class StaffController {

    @Autowired
    private StaffRepository staffRepository;

    // ✅ Strictly isolated per restaurant email (no cross-account fallback)
    @GetMapping
    public List<Staff> getAllStaff(@RequestParam(required = false) String email) {
        if (email == null || email.trim().isEmpty()) {
            return List.of();
        }
        String targetEmail = email.trim();
        return staffRepository.findAll().stream()
                .filter(s -> s.getRestaurantEmail() != null
                        && s.getRestaurantEmail().trim().equalsIgnoreCase(targetEmail))
                .collect(Collectors.toList());
    }

    // ✅ Create new staff / captain / manager tied to restaurant email
    @PostMapping
    public ResponseEntity<Staff> createStaff(
            @RequestBody Staff staff,
            @RequestParam(required = false) String email) {
        if ((staff.getRestaurantEmail() == null || staff.getRestaurantEmail().trim().isEmpty())
                && email != null && !email.trim().isEmpty()) {
            staff.setRestaurantEmail(email.trim());
        }
        if (staff.getRestaurantEmail() == null || staff.getRestaurantEmail().trim().isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        staff.setRestaurantEmail(staff.getRestaurantEmail().trim());

        if (staff.getRole() == null || staff.getRole().trim().isEmpty()) {
            staff.setRole("CAPTAIN");
        }
        if (staff.getStatus() == null || staff.getStatus().trim().isEmpty()) {
            staff.setStatus("Active");
        }
        if (staff.getUserIdCode() == null || staff.getUserIdCode().trim().isEmpty()) {
            staff.setUserIdCode("U01");
        }
        return ResponseEntity.ok(staffRepository.save(staff));
    }

    // ✅ Update existing staff (preserve original restaurantEmail if omitted)
    @PutMapping("/{id}")
    public ResponseEntity<Staff> updateStaff(@PathVariable UUID id, @RequestBody Staff staffDetails) {
        return staffRepository.findById(id)
                .map(staff -> {
                    if (staffDetails.getName() != null) {
                        staff.setName(staffDetails.getName());
                    }
                    if (staffDetails.getRole() != null) {
                        staff.setRole(staffDetails.getRole());
                    }
                    if (staffDetails.getPhone() != null) {
                        staff.setPhone(staffDetails.getPhone());
                    }
                    if (staffDetails.getUserIdCode() != null) {
                        staff.setUserIdCode(staffDetails.getUserIdCode());
                    }
                    if (staffDetails.getStatus() != null) {
                        staff.setStatus(staffDetails.getStatus());
                    }
                    if (staffDetails.getRestaurantEmail() != null && !staffDetails.getRestaurantEmail().trim().isEmpty()) {
                        staff.setRestaurantEmail(staffDetails.getRestaurantEmail().trim());
                    }

                    Staff updatedStaff = staffRepository.save(staff);
                    return ResponseEntity.ok(updatedStaff);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // ✅ Delete staff by ID (verifies email match if provided)
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteStaff(
            @PathVariable UUID id,
            @RequestParam(required = false) String email) {
        return staffRepository.findById(id).map(staff -> {
            if (email != null && !email.trim().isEmpty()
                    && (staff.getRestaurantEmail() == null
                        || !staff.getRestaurantEmail().trim().equalsIgnoreCase(email.trim()))) {
                return ResponseEntity.status(403).<Void>build();
            }
            staffRepository.deleteById(id);
            return ResponseEntity.ok().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }
}
