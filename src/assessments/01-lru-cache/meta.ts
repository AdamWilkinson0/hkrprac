import type { AssessmentDef } from '../../types';
import lruCache from './lru_cache.py?raw';
import productService from './product_service.py?raw';

const assessment: AssessmentDef = {
  id: '01-lru-cache',
  number: 1,
  title: 'Product Catalog LRU Cache',
  difficulty: 'Medium',
  timeLimitMin: 45,
  topics: ['Caching', 'Data structures', 'Concurrency', 'System design'],
  kind: 'review',
  description: `## Code Review: Product Catalog Cache

Our product pages are slow because every request hits the products database. A teammate has written an **LRU cache with a TTL** and wrapped the database in a **read-through \`ProductService\`**. The code is about to ship.

### Requirements the author was given
- \`LRUCache(capacity, ttl_seconds)\` must hold **at most \`capacity\`** entries and evict the **least recently used** entry when full. Both \`get\` and \`put\` count as a "use".
- Entries older than \`ttl_seconds\` must not be returned.
- \`ProductService\` is instantiated **once per tenant (store)** and tenants must never see each other's products.
- The service runs in a **multi-threaded** web server and is deployed as **6 instances** behind a load balancer. After a price change, customers should see the new price promptly.
- \`get_price_with_discount\` is used to render a personalised price for one customer.

### Your task
Review both files. Leave a comment on each line (or range of lines) where you find a problem: bugs, edge cases, concurrency issues, performance problems, or design concerns. Explain **why** it's a problem and **how** you'd fix it.

> Tip: click the **+** in the gutter next to a line number to add a comment. Shift-click a second **+** to comment on a range.`,
  files: [
    { name: 'lru_cache.py', content: lruCache },
    { name: 'product_service.py', content: productService },
  ],
  issues: [
    {
      id: 'lru-get-recency',
      file: 'lru_cache.py',
      anchor: 'self.hits += 1',
      span: 2,
      category: 'Correctness',
      severity: 'critical',
      title: '`get` does not update recency, so the cache is FIFO, not LRU',
      explanation:
        'A cache hit never calls `move_to_end`, so frequently read keys are evicted in insertion order. The requirement says both get and put count as a use.',
      fix: 'Call `self._data.move_to_end(key)` on a successful hit before returning the value.',
    },
    {
      id: 'lru-expired-not-removed',
      file: 'lru_cache.py',
      anchor: 'if time.time() - inserted_at > self.ttl_seconds:',
      span: 4,
      category: 'Correctness',
      severity: 'minor',
      title: 'Expired entries are never removed',
      explanation:
        'Stale entries stay in the OrderedDict and keep using capacity, so live entries get evicted instead of dead ones.',
      fix: 'Delete the key (`del self._data[key]`) when it is found to be expired.',
    },
    {
      id: 'lru-off-by-one',
      file: 'lru_cache.py',
      anchor: 'if len(self._data) >= self.capacity:',
      category: 'Correctness',
      severity: 'major',
      title: 'Off-by-one: evicts when size reaches capacity',
      explanation:
        'Using `>=` after inserting means the cache holds at most `capacity - 1` items; with capacity 1 every put is evicted immediately.',
      fix: 'Use `>` (evict while `len(self._data) > self.capacity`).',
    },
    {
      id: 'lru-evicts-mru',
      file: 'lru_cache.py',
      anchor: 'self._data.popitem(last=True)',
      category: 'Correctness',
      severity: 'critical',
      title: '`popitem(last=True)` evicts the MOST recently used entry',
      explanation:
        'OrderedDict keeps the most recently used item at the end. `last=True` removes the item just inserted, the opposite of LRU, so new entries are dropped as soon as the cache is full.',
      fix: 'Use `self._data.popitem(last=False)` to remove the oldest (least recently used) entry.',
    },
    {
      id: 'lru-invalidate-keyerror',
      file: 'lru_cache.py',
      anchor: 'self._data.pop(key)',
      category: 'Edge case',
      severity: 'major',
      title: '`invalidate` raises KeyError for keys not in the cache',
      explanation:
        '`delete_product` calls `invalidate` for products that may never have been cached (or already evicted). The delete then appears to fail with a 500 even though the DB row was deleted.',
      fix: 'Use `self._data.pop(key, None)`.',
    },
    {
      id: 'lru-stats-zero-div',
      file: 'lru_cache.py',
      anchor: '"hit_rate": self.hits / total,',
      category: 'Edge case',
      severity: 'minor',
      title: 'ZeroDivisionError in `stats()` before any requests',
      explanation: 'A freshly created cache has `total == 0`, so the metrics endpoint crashes.',
      fix: '`self.hits / total if total else 0.0`.',
    },
    {
      id: 'lru-thread-safety',
      file: 'lru_cache.py',
      anchor: 'def put(self, key, value):',
      span: 8,
      category: 'Concurrency',
      severity: 'major',
      title: 'Not thread-safe in a multi-threaded server',
      explanation:
        'Check-then-act sequences (`key in self._data` then `self._data[key]`, insert then evict, counter increments) race between threads, which can cause KeyErrors, a cache that grows past capacity, and wrong stats.',
      fix: 'Guard `get`/`put`/`invalidate` with a `threading.Lock` (or `RLock`), or use a thread-safe cache implementation.',
    },
    {
      id: 'svc-mutable-default',
      file: 'product_service.py',
      anchor: 'def __init__(self, db, cache=LRUCache(capacity=1000)):',
      category: 'Correctness',
      severity: 'critical',
      title: 'Default cache is created once and shared by every tenant',
      explanation:
        'Default arguments are evaluated once at function definition. Every ProductService that doesn\'t pass a cache shares the same LRUCache. Product IDs from different tenants collide, so one store can see another store\'s products. This is a data leak.',
      fix: 'Use `cache=None` and `self.cache = cache if cache is not None else LRUCache(capacity=1000)`.',
    },
    {
      id: 'svc-mutating-cached-object',
      file: 'product_service.py',
      anchor: 'product["price"] = round(product["price"] * (1 - discount_pct / 100), 2)',
      category: 'Correctness',
      severity: 'major',
      title: 'Personalised discount mutates the shared cached object',
      explanation:
        '`get_product` returns the same dict that lives in the cache. Writing the discounted price into it changes the price for every later customer, and applying it again compounds the discount.',
      fix: 'Copy before modifying (`product = dict(product)` / `copy.deepcopy`) or return a new value; ideally cache immutable objects.',
    },
    {
      id: 'svc-stale-after-update',
      file: 'product_service.py',
      anchor: 'self.db.update_product(product_id, {"price": new_price})',
      span: 2,
      category: 'Design',
      severity: 'critical',
      title: 'Price update does not invalidate the cache; stale across 6 instances',
      explanation:
        'After `update_price`, the old price is served until the TTL expires (5 minutes). Even if this instance invalidates its local cache, the other 5 instances behind the load balancer still hold the old value.',
      fix: 'Invalidate (or write-through) locally after the DB write, and for multiple instances either use a shared cache (Redis/Memcached) or publish invalidation events (pub/sub) to all instances. A shorter TTL can serve as a backstop.',
    },
    {
      id: 'svc-n-plus-one',
      file: 'product_service.py',
      anchor: 'return [self.get_product(pid) for pid in product_ids]',
      category: 'Performance',
      severity: 'minor',
      title: 'Cache misses in `get_products` cause N separate DB queries',
      explanation: 'A listing page with 50 uncached products makes 50 round trips to the database.',
      fix: 'Collect the misses and fetch them in one batched query (e.g. `fetch_products(ids)` with `WHERE id IN (...)`), then populate the cache.',
    },
  ],
  redHerrings: [
    '`if cached is not None` is correct here: a falsy-but-valid product would be handled correctly.',
    'Only caching non-None products is a reasonable choice (avoids caching misses), though negative caching could be discussed.',
  ],
};

export default assessment;
