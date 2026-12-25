package v2

import (
	"log/slog"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/vknow360/Rwoc_Backend/config"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		origin := strings.TrimSpace(r.Header.Get("Origin"))
		if origin == "" {
			return true
		}
		if config.AppConfig == nil {
			return false
		}
		for _, allowed := range config.AppConfig.CORSOrigins {
			trimmed := strings.TrimSpace(allowed)
			if trimmed == "*" || strings.EqualFold(trimmed, origin) {
				return true
			}
		}
		slog.Warn("[WS v2] Rejected connection from disallowed origin", "origin", origin)
		return false
	},
}

// Server holds the WebSocket server components
type Server struct {
	hub          *Hub
	timerManager *TimerManager
}

// GlobalServerV2 is the global WebSocket v2 server instance
var GlobalServerV2 *Server

// NewServer creates a new WebSocket v2 server
func NewServer() *Server {
	hub := NewHub()
	timerManager := NewTimerManager(hub)

	// Register handlers
	RegisterTeamHandlers(hub)
	RegisterAdminHandlers(hub, timerManager)

	server := &Server{
		hub:          hub,
		timerManager: timerManager,
	}

	GlobalServerV2 = server
	return server
}

// Run starts the WebSocket server
func (s *Server) Run() {
	go s.hub.Run()
	slog.Info("[WS v2] WebSocket server started")
}

// Stop gracefully stops the server
func (s *Server) Stop() {
	s.hub.Stop()
	slog.Info("[WS v2] WebSocket server stopped")
}

// ServeHTTP handles WebSocket upgrade requests
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Check if WebSocket is enabled
	if !config.IsWebSocketEnabled() {
		http.Error(w, "WebSocket is disabled", http.StatusServiceUnavailable)
		return
	}

	// Upgrade HTTP to WebSocket
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		slog.Error("[WS v2] Failed to upgrade connection", "error", err)
		return
	}

	// Generate unique client ID
	clientID := uuid.New().String()

	// Create client
	client := NewClient(clientID, conn, s.hub)

	// Register client
	s.hub.register <- client

	// Start read/write pumps
	go client.WritePump()
	go client.ReadPump()
}

// GetHub returns the hub (for testing or direct access)
func (s *Server) GetHub() *Hub {
	return s.hub
}

// DisconnectAllClients forces all connected clients to disconnect
func (s *Server) DisconnectAllClients() {
	s.hub.DisconnectAll()
}
