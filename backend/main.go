// main.go
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gorilla/websocket"
)

type Message struct {
	Type    string          `json:"type"`
	Room    string          `json:"room"`
	Payload json.RawMessage `json:"payload"`
}

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type Room struct {
	clients map[*websocket.Conn]bool
	mu      sync.Mutex
}

var rooms = struct {
	m map[string]*Room
	sync.Mutex
}{m: make(map[string]*Room)}

func getOrCreateRoom(id string) *Room {
	rooms.Lock()
	defer rooms.Unlock()
	if r, ok := rooms.m[id]; ok {
		return r
	}
	r := &Room{clients: make(map[*websocket.Conn]bool)}
	rooms.m[id] = r
	return r
}

func wsHandler(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("upgrade:", err)
		return
	}
	defer conn.Close()

	var currentRoom *Room

	for {
		var msg Message
		if err := conn.ReadJSON(&msg); err != nil {
			log.Println("read error:", err)
			if currentRoom != nil {
				currentRoom.mu.Lock()
				delete(currentRoom.clients, conn)
				currentRoom.mu.Unlock()
			}
			break
		}

		switch msg.Type {
		case "join":
			currentRoom = getOrCreateRoom(msg.Room)
			currentRoom.mu.Lock()
			currentRoom.clients[conn] = true
			currentRoom.mu.Unlock()
			// Optionally reply with number of participants
		case "leave":
			if currentRoom != nil {
				currentRoom.mu.Lock()
				delete(currentRoom.clients, conn)
				currentRoom.mu.Unlock()
			}
		case "offer", "answer", "ice":
			// broadcast to other clients in same room
			if currentRoom == nil {
				log.Println("no room")
				continue
			}
			currentRoom.mu.Lock()
			for c := range currentRoom.clients {
				if c == conn {
					continue
				}
				if err := c.WriteJSON(msg); err != nil {
					log.Println("write error:", err)
				}
			}
			currentRoom.mu.Unlock()
		default:
			// ignore
		}
	}
}

func main() {
	http.HandleFunc("/ws", wsHandler)
	addr := ":8080"
	log.Println("Signaling server running on", addr)
	if err := http.ListenAndServe(addr, nil); err != nil {
		log.Fatal(err)
	}
}
