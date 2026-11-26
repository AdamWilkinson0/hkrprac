"""A small in-memory LRU cache with per-entry TTL, used by ProductService."""
import time
from collections import OrderedDict


class LRUCache:
    def __init__(self, capacity: int, ttl_seconds: float = 300.0):
        if capacity < 0:
            raise ValueError("capacity must be non-negative")
        self.capacity = capacity
        self.ttl_seconds = ttl_seconds
        # key -> (value, inserted_at)
        self._data = OrderedDict()
        self.hits = 0
        self.misses = 0

    def get(self, key, default=None):
        if key not in self._data:
            self.misses += 1
            return default

        value, inserted_at = self._data[key]
        if time.time() - inserted_at > self.ttl_seconds:
            # entry is stale, treat it as a miss
            self.misses += 1
            return default

        self.hits += 1
        return value

    def put(self, key, value):
        if key in self._data:
            self._data.move_to_end(key)
        self._data[key] = (value, time.time())

        if len(self._data) >= self.capacity:
            # evict the least recently used entry
            self._data.popitem(last=True)

    def invalidate(self, key):
        self._data.pop(key)

    def clear(self):
        self._data.clear()

    def stats(self):
        total = self.hits + self.misses
        return {
            "hits": self.hits,
            "misses": self.misses,
            "hit_rate": self.hits / total,
            "size": len(self._data),
        }

    def __len__(self):
        return len(self._data)

    def __contains__(self, key):
        return key in self._data
