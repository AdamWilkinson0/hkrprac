import type { AssessmentDef } from '../../types';
import rateLimiter from './rate_limiter.py?raw';
import api from './api.py?raw';

const assessment: AssessmentDef = {
  id: '03-rate-limiter',
  number: 3,
  title: 'API Rate Limiter',
  difficulty: 'Hard',
  timeLimitMin: 50,
  topics: ['Algorithms', 'Concurrency', 'Distributed systems', 'Security'],
  kind: 'review',
  description: `## Code Review: Token-bucket Rate Limiter

Our public API is being scraped. A teammate added a **token bucket rate limiter** as Flask middleware.

### Requirements
- Each client may make **100 requests per minute**, with short bursts allowed.
- A **new client must be able to make requests immediately**.
- A client who was idle for a long time must **not** be able to send an unlimited burst. Bursts are capped at the bucket capacity.
- Clients are identified by IP address.

### Deployment
- The app runs on **gunicorn with 4 threaded workers per pod** behind an **AWS ALB** (which appends the client IP to \`X-Forwarded-For\`). It autoscales between **3 and 10 pods**.
- We expect **millions of distinct client IPs per day**.

### Your task
Review \`rate_limiter.py\` and \`api.py\`. Find correctness bugs, edge cases, concurrency problems, security problems and architecture issues. Suggest fixes. (\`search.py\` and \`exports.py\` are out of scope.)`,
  files: [
    { name: 'rate_limiter.py', content: rateLimiter },
    { name: 'api.py', content: api },
  ],
  issues: [
    {
      id: 'rl-no-cap',
      file: 'rate_limiter.py',
      anchor: 'bucket.tokens = bucket.tokens + elapsed * self.rate',
      category: 'Correctness',
      severity: 'critical',
      title: 'Refill is not capped at capacity',
      explanation:
        'A client idle for an hour accumulates 360,000 tokens and can then burst without limit. The capacity is never enforced, which breaks the core guarantee of a token bucket.',
      fix: '`bucket.tokens = min(self.capacity, bucket.tokens + elapsed * self.rate)`.',
    },
    {
      id: 'rl-wall-clock',
      file: 'rate_limiter.py',
      anchor: 'now = time.time()',
      category: 'Correctness',
      severity: 'minor',
      title: 'Uses wall-clock time instead of a monotonic clock',
      explanation:
        '`time.time()` can jump backwards or forwards (NTP adjustments, manual changes), which gives negative or huge `elapsed` values.',
      fix: 'Use `time.monotonic()` for measuring intervals.',
    },
    {
      id: 'rl-starts-empty',
      file: 'rate_limiter.py',
      anchor: 'bucket = Bucket(tokens=0, last_refill=time.time())',
      category: 'Correctness',
      severity: 'major',
      title: 'New clients start with an empty bucket',
      explanation:
        'A first-time client has ~0 tokens, so their first request is rejected. This violates "new clients can make requests immediately".',
      fix: 'Initialise with `tokens=self.capacity`.',
    },
    {
      id: 'rl-strict-greater',
      file: 'rate_limiter.py',
      anchor: 'if bucket.tokens > cost:',
      category: 'Edge case',
      severity: 'major',
      title: 'Off-by-one: `>` rejects a request when exactly enough tokens exist',
      explanation: 'With exactly `cost` tokens available the request is denied, so the effective capacity is one less than configured.',
      fix: 'Use `>=`.',
    },
    {
      id: 'rl-race',
      file: 'rate_limiter.py',
      anchor: 'def allow(self, key: str, cost: int = 1) -> bool:',
      span: 10,
      category: 'Concurrency',
      severity: 'major',
      title: 'Check-then-act race between threads',
      explanation:
        'Two threads can create a bucket for the same key at the same time, or both read `tokens` before either subtracts, so both requests are allowed. Bursts can exceed the limit under load.',
      fix: 'Protect `allow` with a lock (global or striped per key), or use an atomic operation in a shared store.',
    },
    {
      id: 'rl-unbounded-memory',
      file: 'rate_limiter.py',
      anchor: 'self.buckets: dict[str, Bucket] = {}',
      category: 'Performance',
      severity: 'major',
      title: 'Buckets are never evicted, so memory grows without bound',
      explanation:
        'With millions of distinct IPs per day the dict grows forever, and an attacker who rotates source addresses or spoofed headers can exhaust memory.',
      fix: 'Evict buckets that are full or idle (TTL / LRU), or keep state in Redis with key expiry.',
    },
    {
      id: 'rl-rate-units',
      file: 'api.py',
      anchor: 'limiter = TokenBucketRateLimiter(rate=100, capacity=100)',
      category: 'Correctness',
      severity: 'critical',
      title: 'Rate is per second, so this allows 6,000 req/min instead of 100',
      explanation: '`rate` is documented as tokens per second; 100/s is 60× the requirement.',
      fix: '`rate=100 / 60` (≈1.67 tokens/s) with a modest burst capacity, e.g. 20.',
    },
    {
      id: 'rl-xff-spoof',
      file: 'api.py',
      anchor: 'forwarded = request.headers.get("X-Forwarded-For")',
      span: 3,
      category: 'Security',
      severity: 'major',
      title: 'Trusts client-controlled X-Forwarded-For header',
      explanation:
        'The client can send any X-Forwarded-For value. The ALB appends the real IP, so the header is `"spoofed, real"`, and using the whole string lets an attacker get a fresh bucket on every request.',
      fix: 'Use only the right-most entry added by the trusted proxy (e.g. Werkzeug `ProxyFix(x_for=1)`), or prefer authenticated API keys.',
    },
    {
      id: 'rl-distributed',
      file: 'api.py',
      anchor: '# Product requirement: 100 requests per minute per client, small bursts allowed.',
      span: 2,
      category: 'Design',
      severity: 'critical',
      title: 'Per-process state does not work across workers and pods',
      explanation:
        'Each gunicorn worker in each pod has its own limiter. With 4 workers × up to 10 pods, a client gets up to 40× the limit, and the effective limit changes as the service autoscales.',
      fix: 'Keep counters in a shared store such as Redis, with an atomic Lua script (token bucket or sliding window) and key TTLs, or enforce limits at the API gateway.',
    },
    {
      id: 'rl-retry-after',
      file: 'api.py',
      anchor: 'return jsonify(error="rate limit exceeded"), 429',
      category: 'Maintainability',
      severity: 'minor',
      title: '429 response missing Retry-After header',
      explanation: 'Clients have no signal for when to retry, so they retry immediately and add load. `retry_after()` exists but is never used.',
      fix: 'Add a `Retry-After` header computed from `limiter.retry_after(key)`.',
    },
    {
      id: 'rl-cost-weighting',
      file: 'api.py',
      anchor: 'return build_csv_export(request.json)',
      category: 'Design',
      severity: 'minor',
      title: 'Expensive export endpoint costs the same as a search',
      explanation: 'A client can make 100 twenty-second exports per minute, which could overload the database.',
      fix: 'Use a separate, stricter limit or a higher `cost` for `/api/export`, or move exports to an async job queue.',
    },
  ],
  redHerrings: ['`retry_after` math is correct.', 'Skipping the limiter for /health is intentional and fine.'],
};

export default assessment;
