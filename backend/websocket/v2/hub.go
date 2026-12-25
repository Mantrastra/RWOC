package v2

import (
	"context"
	"encoding/json"
	"log/slog"
	"sync"
	"time"

	"github.com/vknow360/Rwoc_Backend/config"
)

// Hub maintains the set of active clients and broadcasts messages
type Hub struct {
	// Registered clients
	clients map[string]*Client

	// Rooms (quizId -> clients)
	rooms map[string]map[string]bool

	// Admin rooms (quizId:admin -> clients)
	adminRooms map[string]map[string]bool

	// Register requests from clients
	register chan *Client

	// Unregister requests from clients
	unregister chan *Client

	// Event handlers
	handlers map[string]EventHandler

	// Mutex for thread-safe operations
	mu sync.RWMutex

	// Context for cancellation
	ctx    context.Context
	cancel context.CancelFunc
}

// EventHandler is a function that handles a WebSocket event
type EventHandler func(client *Client, msg *WSMessage) *WSResponse

// NewHub creates a new Hub
func NewHub() *Hub {
	ctx, cancel := context.WithCancel(context.Background())
	h := &Hub{
		clients:    make(map[string]*Client),
		rooms:      make(map[string]map[string]bool),
		adminRooms: make(map[string]map[string]bool),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		handlers:   make(map[string]EventHandler),
		ctx:        ctx,
		cancel:     cancel,
	}
	return h
}

// RegisterHandler registers an event handler
func (h *Hub) RegisterHandler(event string, handler EventHandler) {
	h.handlers[event] = handler
}

// Run starts the hub's main loop
func (h *Hub) Run() {
	// Start Redis Pub/Sub listener
	go h.subscribeToRedis()

	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client.ID] = client
			h.mu.Unlock()
			slog.Info("[WS] Client connected", "clientId", client.ID)

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client.ID]; ok {
				delete(h.clients, client.ID)
				// Remove from all rooms
				for roomName, members := range h.rooms {
					delete(members, client.ID)
					if len(members) == 0 {
						delete(h.rooms, roomName)
					}
				}
				for roomName, members := range h.adminRooms {
					delete(members, client.ID)
					if len(members) == 0 {
						delete(h.adminRooms, roomName)
					}
				}
			}
			h.mu.Unlock()

			// Handle disconnection logic
			h.handleDisconnect(client)
			slog.Info("[WS] Client disconnected", "clientId", client.ID)

		case <-h.ctx.Done():
			return
		}
	}
}

// HandleEvent routes an event to the appropriate handler
func (h *Hub) HandleEvent(client *Client, msg *WSMessage) {
	handler, ok := h.handlers[msg.Event]
	if !ok {
		client.SendError(msg.Event, "Unknown event", msg.RequestID)
		return
	}

	response := handler(client, msg)
	if response != nil {
		response.RequestID = msg.RequestID
		data, _ := json.Marshal(response)
		client.Send(data)
	}
}

// JoinRoom adds a client to a quiz room
func (h *Hub) JoinRoom(clientID, quizID string) {
	h.mu.Lock()
	defer h.mu.Unlock()

	roomName := "quiz:" + quizID
	if h.rooms[roomName] == nil {
		h.rooms[roomName] = make(map[string]bool)
	}
	h.rooms[roomName][clientID] = true
}

// JoinAdminRoom adds a client to an admin room
func (h *Hub) JoinAdminRoom(clientID, quizID string) {
	h.mu.Lock()
	defer h.mu.Unlock()

	roomName := "quiz:" + quizID + ":admin"
	if h.adminRooms[roomName] == nil {
		h.adminRooms[roomName] = make(map[string]bool)
	}
	h.adminRooms[roomName][clientID] = true
}

// LeaveRoom removes a client from a room
func (h *Hub) LeaveRoom(clientID, quizID string) {
	h.mu.Lock()
	defer h.mu.Unlock()

	roomName := "quiz:" + quizID
	if h.rooms[roomName] != nil {
		delete(h.rooms[roomName], clientID)
	}

	adminRoom := roomName + ":admin"
	if h.adminRooms[adminRoom] != nil {
		delete(h.adminRooms[adminRoom], clientID)
	}
}

// BroadcastToRoom sends a message to all clients in a room
func (h *Hub) BroadcastToRoom(quizID string, event string, data interface{}) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	roomName := "quiz:" + quizID
	msg := WSResponse{
		Event:   event,
		Success: true,
		Data:    data,
	}
	payload, _ := json.Marshal(msg)

	for clientID := range h.rooms[roomName] {
		if client, ok := h.clients[clientID]; ok {
			client.Send(payload)
		}
	}
}

// BroadcastToAdminRoom sends a message to all admins in a quiz
func (h *Hub) BroadcastToAdminRoom(quizID string, event string, data interface{}) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	roomName := "quiz:" + quizID + ":admin"
	msg := WSResponse{
		Event:   event,
		Success: true,
		Data:    data,
	}
	payload, _ := json.Marshal(msg)

	for clientID := range h.adminRooms[roomName] {
		if client, ok := h.clients[clientID]; ok {
			client.Send(payload)
		}
	}
}

// GetRoomCount returns the number of clients in a room
func (h *Hub) GetRoomCount(quizID string) int {
	h.mu.RLock()
	defer h.mu.RUnlock()

	roomName := "quiz:" + quizID
	if room, ok := h.rooms[roomName]; ok {
		return len(room)
	}
	return 0
}

// ClearRoomContexts clears the context for all clients in a quiz room
func (h *Hub) ClearRoomContexts(quizID string) {
	h.mu.RLock()
	roomName := "quiz:" + quizID
	clientIDs := make([]string, 0)
	if room, ok := h.rooms[roomName]; ok {
		for clientID := range room {
			clientIDs = append(clientIDs, clientID)
		}
	}
	h.mu.RUnlock()

	// Clear context for each client
	for _, clientID := range clientIDs {
		h.mu.RLock()
		client, ok := h.clients[clientID]
		h.mu.RUnlock()
		if ok {
			client.SetContext(nil)
		}
	}
	slog.Info("[WS] Cleared contexts for quiz room", "quizId", quizID, "count", len(clientIDs))
}

// broadcastLocal broadcasts an event directly to local WebSocket rooms.
func (h *Hub) broadcastLocal(quizID, eventType, roomType string, data interface{}) {
	switch roomType {
	case "admin":
		h.BroadcastToAdminRoom(quizID, eventType, data)
	case "all":
		h.BroadcastToRoom(quizID, eventType, data)
		h.BroadcastToAdminRoom(quizID, eventType, data)
	default:
		h.BroadcastToRoom(quizID, eventType, data)
	}
}

// PublishEvent publishes an event to Redis for cross-instance broadcasting
func (h *Hub) PublishEvent(ctx context.Context, quizID, eventType, roomType string, data interface{}) error {
	client := config.GetRedisClient()
	if client == nil {
		// Fallback to local broadcast
		h.broadcastLocal(quizID, eventType, roomType, data)
		return nil
	}

	event := PubSubEvent{
		QuizID:    quizID,
		EventType: eventType,
		RoomType:  roomType,
		Data:      data,
	}
	payload, err := json.Marshal(event)
	if err != nil {
		return err
	}

	if err := client.Publish(ctx, "quiz:events", payload).Err(); err != nil {
		slog.Warn("[WS] Redis publish failed, falling back to local broadcast", "error", err)
		h.broadcastLocal(quizID, eventType, roomType, data)
		return nil
	}
	return nil
}

// subscribeToRedis listens for events from other instances with reconnection
func (h *Hub) subscribeToRedis() {
	const retryDelay = 5 * time.Second

	waitRetry := func() bool {
		timer := time.NewTimer(retryDelay)
		defer timer.Stop()
		select {
		case <-h.ctx.Done():
			return false
		case <-timer.C:
			return true
		}
	}

	for {
		select {
		case <-h.ctx.Done():
			return
		default:
		}

		client := config.GetRedisClient()
		if client == nil {
			slog.Info("[WS] Redis not available, waiting to retry...")
			if !waitRetry() {
				return
			}
			continue
		}

		pubsub := client.Subscribe(h.ctx, "quiz:events")
		slog.Info("[WS] Subscribed to Redis Pub/Sub channel: quiz:events")

		// Process messages until error or context cancellation
		ch := pubsub.Channel()
	pubsubLoop:
		for {
			select {
			case <-h.ctx.Done():
				_ = pubsub.Close()
				return
			case msg, ok := <-ch:
				if !ok {
					// Channel closed, break out of pubsubLoop to reconnect
					slog.Warn("[WS] Redis Pub/Sub channel closed, reconnecting...")
					_ = pubsub.Close()
					break pubsubLoop
				}

				var event PubSubEvent
				if err := json.Unmarshal([]byte(msg.Payload), &event); err != nil {
					slog.Warn("[WS] Failed to unmarshal Pub/Sub event", "error", err)
					continue
				}

				// Broadcast to local clients
				h.broadcastLocal(event.QuizID, event.EventType, event.RoomType, event.Data)
			}
		}

		// Wait before reconnecting
		if !waitRetry() {
			return
		}
	}
}

// handleDisconnect handles client disconnection logic
func (h *Hub) handleDisconnect(client *Client) {
	ctx := client.GetContext()
	if ctx == nil || ctx.QuizID == "" {
		return
	}

	// Update Redis and notify admin
	if ctx.TeamID != "" && !ctx.IsAdmin {
		bgCtx := context.Background()
		config.Quiz2Redis.RemoveConnectedTeam(bgCtx, ctx.QuizID, ctx.TeamID)

		// Notify admins of disconnection
		h.PublishEvent(bgCtx, ctx.QuizID, "team:disconnected", "admin", map[string]interface{}{
			"teamId":   ctx.TeamID,
			"teamName": ctx.TeamName,
		})

		// Update connection count
		count, _ := config.Quiz2Redis.GetConnectedCount(bgCtx, ctx.QuizID)
		h.PublishEvent(bgCtx, ctx.QuizID, "participants:count", "all", map[string]interface{}{
			"count": count,
		})
	}
}

// DisconnectClient disconnects a specific client by ID with a reason
func (h *Hub) DisconnectClient(clientID, reason string) {
	h.mu.RLock()
	client, ok := h.clients[clientID]
	h.mu.RUnlock()

	if ok {
		// Send disconnect message before closing
		client.SendEvent("force_disconnect", map[string]string{
			"reason": reason,
		})
		client.Close()
	}
}

// DisconnectAll forces all connected clients to disconnect
func (h *Hub) DisconnectAll() {
	h.mu.Lock()
	clients := make([]*Client, 0, len(h.clients))
	for _, client := range h.clients {
		clients = append(clients, client)
	}
	h.mu.Unlock()

	for _, client := range clients {
		client.Close()
	}
}

// Stop gracefully stops the hub
func (h *Hub) Stop() {
	h.DisconnectAll()
	h.cancel()
}
