package config

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port             string
	MongoURI         string
	MongoDBName      string
	JWTSecret        string
	JWTAccessExpiry  int // Access token expiry in minutes
	RedisHost        string
	RedisPort        int
	RedisUsername    string
	RedisPassword    string
	RedisDisabled    bool
	CORSOrigins      []string // Added this field
	CloudinaryName   string
	CloudinaryKey    string
	CloudinarySecret string
	EmailUser        string
	EmailPass        string
	FromName         string
	ServiceURL       string
}

var AppConfig *Config

// WebSocket runtime control
var websocketEnabled = true

// IsWebSocketEnabled returns whether WebSocket connections are allowed
func IsWebSocketEnabled() bool {
	return websocketEnabled
}

// SetWebSocketEnabled enables or disables WebSocket connections
func SetWebSocketEnabled(enabled bool) {
	websocketEnabled = enabled
}

func Load() *Config {
	err := godotenv.Load()
	if err != nil {
		log.Printf("Info: No .env file found, relying on environment variables")
	}

	// Do not fall back to a weak default secret
	jwtSecret := os.Getenv("JWT_SECRET")
	if err := ValidateJWTSecret(jwtSecret); err != nil {
		log.Printf("[SECURITY] %v", err)
	}

	corsOrigins := getEnv("CORS_ORIGINS", "http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:5173")

	redisPort, _ := strconv.Atoi(getEnv("REDIS_PORT", "6379"))
	redisDisabled := getEnv("REDIS_DISABLED", "false") == "true"

	AppConfig = &Config{
		Port:             getEnv("PORT", "5000"),
		MongoURI:         os.Getenv("MONGO_URI"),
		MongoDBName:      getEnv("MONGO_DB", "events"),
		JWTSecret:        jwtSecret,
		JWTAccessExpiry:  getIntEnv("JWT_ACCESS_EXPIRY", 60), // Default 60 minutes
		RedisHost:        getEnv("REDIS_HOST", "localhost"),
		RedisPort:        redisPort,
		RedisUsername:    getEnv("REDIS_USERNAME", "default"),
		RedisPassword:    os.Getenv("REDIS_PASSWORD"),
		RedisDisabled:    redisDisabled,
		CORSOrigins:      strings.Split(corsOrigins, ","),
		CloudinaryName:   os.Getenv("CLOUDINARY_CLOUD_NAME"),
		CloudinaryKey:    os.Getenv("CLOUDINARY_API_KEY"),
		CloudinarySecret: os.Getenv("CLOUDINARY_API_SECRET"),
		EmailUser:        os.Getenv("EMAIL_USER"),
		EmailPass:        os.Getenv("EMAIL_PASS"),
		FromName:         getEnv("FROM_NAME", "Reso WOC Quiz"),
		ServiceURL:       os.Getenv("SERVICE_URL"),
	}
	return AppConfig
}

// ValidateJWTSecret ensures JWT_SECRET is set and strong enough for signing tokens
func ValidateJWTSecret(secret string) error {
	trimmed := strings.TrimSpace(secret)
	if trimmed == "" {
		return fmt.Errorf("JWT_SECRET environment variable is required")
	}
	lower := strings.ToLower(trimmed)
	if lower == "secret" || lower == "events2026" || lower == "changeme" || lower == "default" {
		return fmt.Errorf("JWT_SECRET uses an insecure default value")
	}
	if len(trimmed) < 32 {
		return fmt.Errorf("JWT_SECRET must be at least 32 characters long")
	}
	return nil
}

func getEnv(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}

func getIntEnv(key string, fallback int) int {
	if val := os.Getenv(key); val != "" {
		if intVal, err := strconv.Atoi(val); err == nil {
			return intVal
		}
	}
	return fallback
}
