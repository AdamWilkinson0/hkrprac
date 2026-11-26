import time
from dataclasses import dataclass


@dataclass
class Bucket:
    tokens: float
    last_refill: float


class TokenBucketRateLimiter:
    """Token bucket limiter.

    Each client gets a bucket holding up to `capacity` tokens. Tokens are
    refilled continuously at `rate` tokens per second, and each request
    consumes `cost` tokens.
    """

    def __init__(self, rate: float, capacity: int):
        if rate <= 0 or capacity <= 0:
            raise ValueError("rate and capacity must be positive")
        self.rate = rate
        self.capacity = capacity
        self.buckets: dict[str, Bucket] = {}

    def _refill(self, bucket: Bucket) -> None:
        now = time.time()
        elapsed = now - bucket.last_refill
        bucket.tokens = bucket.tokens + elapsed * self.rate
        bucket.last_refill = now

    def allow(self, key: str, cost: int = 1) -> bool:
        bucket = self.buckets.get(key)
        if bucket is None:
            bucket = Bucket(tokens=0, last_refill=time.time())
            self.buckets[key] = bucket

        self._refill(bucket)
        if bucket.tokens > cost:
            bucket.tokens -= cost
            return True
        return False

    def retry_after(self, key: str, cost: int = 1) -> float:
        """Seconds until `cost` tokens will be available for `key`."""
        bucket = self.buckets.get(key)
        if bucket is None:
            return 0.0
        missing = max(0.0, cost - bucket.tokens)
        return missing / self.rate
