package v2

import (
	"encoding/json"
	"log/slog"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	// Time allowed to write a message to the peer
	writeWait = 10 * time.Second

	// Time allowed to read the next pong message from the peer
	pongWait = 60 * time.Second

	// Send pings to peer with this period (must be less than pongWait)
	pingPeriod = 30 * time.Second

	// Maximum message size allowed from peer
	maxMessageSize = 32768
)

// Client represents a connected WebSocket client
type Client struct {
	ID      string
	conn    *websocket.Conn
	send    chan []byte
	hub     *Hub
	context *ClientContext
	mu      sync.RWMutex
	closed  bool
}

// NewClient creates a new WebSocket client
func NewClient(id string, conn *websocket.Conn, hub *Hub) *Client {
	return &Client{
		ID:   id,
		conn: conn,
		send: make(chan []byte, 256),
		hub:  hub,
	}
}

// SetContext sets the client context after authentication
func (c *Client) SetContext(ctx *ClientContext) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.context = ctx
}

// GetContext returns the client context
func (c *Client) GetContext() *ClientContext {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.context
}

// Send sends a message to the client
func (c *Client) Send(msg []byte) bool {
	c.mu.RLock()
	defer c.mu.RUnlock()
	if c.closed {
		return false
	}

	select {
	case c.send <- msg:
		return true
	default:
		// Buffer full, client is too slow
		slog.Warn("[WS] Client send buffer full", "clientId", c.ID)
		return false
	}
}

// SendEvent sends a typed event to the client
func (c *Client) SendEvent(event string, data interface{}) bool {
	response := WSResponse{
		Event:   event,
		Success: true,
		Data:    data,
	}
	msg, err := json.Marshal(response)
	if err != nil {
		slog.Error("[WS] Failed to marshal event", "error", err)
		return false
	}
	return c.Send(msg)
}

// SendError sends an error response to the client
func (c *Client) SendError(event string, errorMsg string, requestID string) bool {
	response := WSResponse{
		Event:     event,
		Success:   false,
		Error:     errorMsg,
		RequestID: requestID,
	}
	msg, err := json.Marshal(response)
	if err != nil {
		return false
	}
	return c.Send(msg)
}

// ReadPump pumps messages from the WebSocket connection to the hub
func (c *Client) ReadPump() {
	defer func() {
		c.hub.unregister <- c
		c.Close()
	}()

	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(pongWait))
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(pongWait))
		return nil
	})

	for {
		_, message, err := c.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				slog.Warn("[WS] Unexpected close", "clientId", c.ID, "error", err)
			}
			break
		}

		// Parse and handle message
		var msg WSMessage
		if err := json.Unmarshal(message, &msg); err != nil {
			slog.Warn("[WS] Invalid message format", "clientId", c.ID, "error", err)
			c.SendError("error", "Invalid message format", "")
			continue
		}

		// Route to event handler
		c.hub.HandleEvent(c, &msg)
	}
}

// WritePump pumps messages from the hub to the WebSocket connection
func (c *Client) WritePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.Close()
	}()

	for {
		select {
		case message, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				// Hub closed the channel
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			// Send message as its own frame (no batching to avoid JSON parse issues)
			if err := c.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}

		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

// Close closes the client connection
func (c *Client) Close() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return
	}
	c.closed = true
	close(c.send)
	c.conn.Close()
}
