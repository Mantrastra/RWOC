package handlers

import (
	"context"
	"io"
	"net/http"
	"time"

	"github.com/cloudinary/cloudinary-go/v2"
	"github.com/cloudinary/cloudinary-go/v2/api/uploader"
	"github.com/vknow360/Rwoc_Backend/config"
)

func UploadImage(w http.ResponseWriter, r *http.Request) {
	const maxUploadSize = 5 << 20 // 5MB max
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadSize)
	if err := r.ParseMultipartForm(maxUploadSize); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "Invalid multipart form or file exceeds 5MB"})
		return
	}

	file, _, err := r.FormFile("image")
	if err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "No file uploaded"})
		return
	}
	defer file.Close()

	// Validate image content type using the first 512 bytes
	header := make([]byte, 512)
	n, err := file.Read(header)
	if err != nil && err != io.EOF {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "Failed to read uploaded file"})
		return
	}
	contentType := http.DetectContentType(header[:n])
	allowedTypes := map[string]bool{
		"image/jpeg": true,
		"image/png":  true,
		"image/gif":  true,
		"image/webp": true,
	}
	if !allowedTypes[contentType] {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "Only JPEG, PNG, GIF, and WebP images are allowed"})
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"message": "Failed to process uploaded file"})
		return
	}

	cld, err := cloudinary.NewFromParams(
		config.AppConfig.CloudinaryName,
		config.AppConfig.CloudinaryKey,
		config.AppConfig.CloudinarySecret,
	)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"message": "Upload service unavailable"})
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	result, err := cld.Upload.Upload(ctx, file, uploader.UploadParams{
		Folder: "rwoc-quiz",
	})
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"message": "Image upload failed"})
		return
	}

	respondJSON(w, http.StatusOK, map[string]string{"url": result.SecureURL})
}
