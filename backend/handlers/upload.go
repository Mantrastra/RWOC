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

const maxUploadBytes = 10 << 20 // 10MB

var allowedImageTypes = map[string]bool{
	"image/jpeg": true,
	"image/png":  true,
	"image/gif":  true,
	"image/webp": true,
}

func UploadImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes+1024*1024)
	if err := r.ParseMultipartForm(maxUploadBytes); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "Invalid multipart form or file too large (max 10MB)"})
		return
	}

	file, header, err := r.FormFile("image")
	if err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "No file uploaded"})
		return
	}
	defer file.Close()

	if header.Size > maxUploadBytes {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "File exceeds maximum size of 10MB"})
		return
	}

	// Sniff actual file content type instead of trusting client headers
	buf := make([]byte, 512)
	n, err := file.Read(buf)
	if err != nil && err != io.EOF {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "Failed to read uploaded file"})
		return
	}
	contentType := http.DetectContentType(buf[:n])
	if !allowedImageTypes[contentType] {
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

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()

	result, err := cld.Upload.Upload(ctx, file, uploader.UploadParams{
		Folder: "rwoc-quiz",
	})
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"message": "Failed to upload image"})
		return
	}

	respondJSON(w, http.StatusOK, map[string]string{"url": result.SecureURL})
}
