package handlers

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/cloudinary/cloudinary-go/v2"
	"github.com/cloudinary/cloudinary-go/v2/api/uploader"
	"github.com/vknow360/Rwoc_Backend/config"
)

const maxUploadSize = 10 << 20 // 10MB max
const cloudinaryUploadTimeout = 60 * time.Second

func UploadImage(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(maxUploadSize); err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "Invalid multipart upload"})
		return
	}

	file, _, err := r.FormFile("image")
	if err != nil {
		respondJSON(w, http.StatusBadRequest, map[string]string{"message": "No file uploaded"})
		return
	}
	defer file.Close()

	cld, err := cloudinary.NewFromParams(
		config.AppConfig.CloudinaryName,
		config.AppConfig.CloudinaryKey,
		config.AppConfig.CloudinarySecret,
	)
	if err != nil {
		respondJSON(w, http.StatusInternalServerError, map[string]string{"message": err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), cloudinaryUploadTimeout)
	defer cancel()

	result, err := cld.Upload.Upload(ctx, file, uploader.UploadParams{
		Folder: "rwoc-quiz",
	})
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			respondJSON(w, http.StatusGatewayTimeout, map[string]string{"message": "Image upload timed out. Please try again."})
			return
		}
		if errors.Is(err, context.Canceled) {
			respondJSON(w, http.StatusRequestTimeout, map[string]string{"message": "Image upload cancelled."})
			return
		}
		respondJSON(w, http.StatusInternalServerError, map[string]string{"message": err.Error()})
		return
	}

	if result == nil || result.SecureURL == "" {
		respondJSON(w, http.StatusBadGateway, map[string]string{"message": "Upload completed without returning an image URL."})
		return
	}

	respondJSON(w, http.StatusOK, map[string]string{"url": result.SecureURL})
}
