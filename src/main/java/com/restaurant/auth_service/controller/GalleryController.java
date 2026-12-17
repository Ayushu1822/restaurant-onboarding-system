package com.restaurant.auth_service.controller;

import com.restaurant.auth_service.model.GalleryImage;
import com.restaurant.auth_service.service.GalleryService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/gallery")
@CrossOrigin(
    origins = {
        "https://restaurant-onboarding-system.pages.dev",
        "https://restaurant-system-sand-gamma.vercel.app",
        "http://localhost:3000",
        "http://localhost:5173"
    },
    allowCredentials = "true"
)
public class GalleryController {

    private final GalleryService galleryService;

    public GalleryController(GalleryService galleryService) {
        this.galleryService = galleryService;
    }

    @GetMapping
    public ResponseEntity<List<GalleryImage>> getGalleryImages(
            @RequestParam String restaurantId,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(galleryService.getImages(restaurantId, search));
    }

    // Endpoint to stream the binary image bytes from the database
    @GetMapping("/image/{id}")
    public ResponseEntity<byte[]> getImageData(@PathVariable String id) {
        GalleryImage image = galleryService.getImageById(id);

        if (image.getImageData() == null) {
            return ResponseEntity.notFound().build();
        }

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.getFileType() != null ? image.getFileType() : "image/jpeg"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + image.getFileName() + "\"")
                .body(image.getImageData());
    }

    @PostMapping("/upload")
    public ResponseEntity<List<GalleryImage>> uploadImages(
            @RequestParam("files") MultipartFile[] files,
            @RequestParam(value = "restaurantId", defaultValue = "ae41c831-372b-4f56-8905-f67a93b8045b") String restaurantId) {
        List<GalleryImage> uploadedImages = galleryService.uploadImages(files, restaurantId);
        return ResponseEntity.ok(uploadedImages);
    }

    @PostMapping("/map-to-menu")
    public ResponseEntity<GalleryImage> mapImageToMenu(@RequestBody Map<String, Object> payload) {
        String imageId = String.valueOf(payload.get("imageId"));
        List<?> menuItemIds = (payload.get("menuItemIds") instanceof List<?> list) ? list : List.of();
        GalleryImage updated = galleryService.mapImageToMenuItems(imageId, menuItemIds);
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteImage(@PathVariable String id) {
        galleryService.deleteImage(id);
        return ResponseEntity.noContent().build();
    }
}
