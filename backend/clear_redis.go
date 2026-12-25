//go:build ignore
// +build ignore

package main

import (
	"context"
	"fmt"
	"log"

	"github.com/vknow360/Rwoc_Backend/config"
)

func main() {
	config.Load()
	if err := config.ConnectRedis(); err != nil {
		log.Fatal("Redis connection failed:", err)
	}

	client := config.GetRedisClient()
	if client == nil {
		log.Fatal("Redis is not available")
	}

	ctx := context.Background()

	// Clear the cached event slug
	key := "event:slug:rwoc-2026"
	result, err := client.Del(ctx, key).Result()
	if err != nil {
		log.Fatal("Failed to delete key:", err)
	}
	fmt.Printf("Deleted %d keys\n", result)

	// Also check what's in there
	val, _ := client.Get(ctx, key).Result()
	fmt.Printf("Value after delete: '%s'\n", val)

	// Clear all event caches
	keys, _ := client.Keys(ctx, "event:*").Result()
	fmt.Printf("\nAll event keys: %v\n", keys)

	if len(keys) > 0 {
		deleted, _ := client.Del(ctx, keys...).Result()
		fmt.Printf("Deleted %d event cache keys\n", deleted)
	}
}
