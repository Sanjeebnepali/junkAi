import "server-only";
import { createHash } from "node:crypto";

// In-Memory LRU/TTL Cache for ultra-fast <1ms hits
const MEMORY_CACHE_LIMIT = 1000;
const memoryCache = new Map<string, { vector: number[]; expiresAt: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Computes a deterministic SHA-256 hash of normalized text.
 */
export function hashText(text: string): string {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, " ");
  return createHash("sha256").update(normalized).digest("hex");
}

/**
 * Reads embedding vector from in-memory cache or Upstash Redis.
 */
export async function getCachedEmbedding(hash: string): Promise<number[] | null> {
  // Tier 1: Check Memory Cache
  const memoryItem = memoryCache.get(hash);
  if (memoryItem) {
    if (Date.now() < memoryItem.expiresAt) {
      return memoryItem.vector;
    }
    memoryCache.delete(hash);
  }

  // Tier 2: Upstash Redis (if configured via env)
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (redisUrl && redisToken) {
    try {
      const response = await fetch(`${redisUrl}/get/emb:${hash}`, {
        headers: { Authorization: `Bearer ${redisToken}` },
        cache: "no-store",
      });
      if (response.ok) {
        const json = await response.json();
        if (json.result) {
          const vector = JSON.parse(json.result) as number[];
          // Populate memory cache
          setMemoryCache(hash, vector);
          return vector;
        }
      }
    } catch (error) {
      console.warn("[embedding-cache] Redis lookup failed, falling back to memory cache", error);
    }
  }

  return null;
}

/**
 * Stores computed embedding vector in memory cache and Upstash Redis.
 */
export async function setCachedEmbedding(hash: string, vector: number[]): Promise<void> {
  // Store in memory cache
  setMemoryCache(hash, vector);

  // Store in Upstash Redis (if configured)
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (redisUrl && redisToken) {
    try {
      const value = JSON.stringify(vector);
      // EX = 86400 (24h in seconds)
      await fetch(`${redisUrl}/set/emb:${hash}/${encodeURIComponent(value)}?EX=86400`, {
        headers: { Authorization: `Bearer ${redisToken}` },
        cache: "no-store",
      });
    } catch (error) {
      console.warn("[embedding-cache] Redis write failed", error);
    }
  }
}

function setMemoryCache(hash: string, vector: number[]): void {
  // Evict oldest entry if limit reached
  if (memoryCache.size >= MEMORY_CACHE_LIMIT) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(hash, {
    vector,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}
