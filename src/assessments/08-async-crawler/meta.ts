import type { AssessmentDef } from '../../types';
import crawler from './crawler.py?raw';
import urlUtils from './url_utils.py?raw';

const assessment: AssessmentDef = {
  id: '08-async-crawler',
  number: 8,
  title: 'Async Documentation Crawler',
  difficulty: 'Hard',
  timeLimitMin: 50,
  topics: ['asyncio', 'Graphs / BFS', 'Networking', 'System design'],
  kind: 'review',
  description: `## Code Review: Async Docs Crawler

We need to index our public documentation site for search. A teammate wrote an **asyncio crawler** that starts at a root URL and follows same-site links.

### Requirements
- Crawl at most \`max_pages\` pages and follow links at most \`max_depth\` hops from the root.
- Make **no more than \`max_concurrency\` requests at once** (the docs server is small and we must be polite).
- Respect \`robots.txt\`.
- Never leave the docs domain (\`docs.example.com\`). Following links to other hosts is a security and cost concern.
- Each page should be fetched **once**: \`/guide\`, \`/guide/\` and \`/guide#install\` are the same page.
- Later we want to crawl **~5M pages across many sites** with several machines, so keep that in mind.

### Your task
Review \`crawler.py\` and \`url_utils.py\`. Comment on bugs, async pitfalls, robustness issues and design concerns.`,
  files: [
    { name: 'crawler.py', content: crawler },
    { name: 'url_utils.py', content: urlUtils },
  ],
  issues: [
    {
      id: 'cr-concurrency-unused',
      file: 'crawler.py',
      anchor: 'await asyncio.gather(*(self.crawl(session, link, depth + 1) for link in links))',
      category: 'Performance',
      severity: 'critical',
      title: 'No concurrency limit: `max_concurrency` is never used',
      explanation: '`gather` launches every link at once, recursively. A page with 200 links fires 200 simultaneous requests, which hammers the docs server and exhausts sockets.',
      fix: 'Wrap `fetch` in an `asyncio.Semaphore(self.max_concurrency)`, or use a worker pool consuming an `asyncio.Queue`.',
    },
    {
      id: 'cr-blocking-requests',
      file: 'crawler.py',
      anchor: 'resp = requests.get(self.root_url + "/robots.txt")',
      category: 'Performance',
      severity: 'major',
      title: 'Blocking `requests.get` inside the event loop, repeated for every URL',
      explanation: '`requests` is synchronous, so it blocks the whole event loop and every coroutine stalls. robots.txt is also re-downloaded for every page, doubling load on the server.',
      fix: 'Fetch robots.txt once (asynchronously, with aiohttp) at startup and cache the parsed rules (e.g. `urllib.robotparser`).',
    },
    {
      id: 'cr-no-timeout',
      file: 'crawler.py',
      anchor: 'async with session.get(url) as resp:',
      category: 'Edge case',
      severity: 'major',
      title: 'No request timeout',
      explanation: 'A slow or hanging server can stall a coroutine for minutes (aiohttp\'s default total timeout is 5 min). `requests.get` has no timeout at all and can hang forever.',
      fix: 'Pass `aiohttp.ClientTimeout(total=10)` to the session or request; add retries with backoff for transient errors. Also catch `asyncio.TimeoutError`.',
    },
    {
      id: 'cr-visited-mismatch',
      file: 'crawler.py',
      anchor: 'if url in self.visited:',
      span: 3,
      category: 'Correctness',
      severity: 'major',
      title: 'Visited check uses the raw URL but stores the normalized one',
      explanation: '`/guide/` is stored as `/guide`. Checking the raw `/guide/` again misses it, so duplicates are fetched (and the `status` dict is keyed inconsistently).',
      fix: 'Normalize first: `url = normalize(url)`, then check and add the same value.',
    },
    {
      id: 'cr-depth-ignored',
      file: 'crawler.py',
      anchor: 'async def crawl(self, session: aiohttp.ClientSession, url: str, depth: int) -> None:',
      category: 'Correctness',
      severity: 'major',
      title: '`max_depth` is never enforced',
      explanation: '`depth` is passed down but never compared to `max_depth`, so the crawl goes arbitrarily deep, limited only by max_pages.',
      fix: 'Return early when `depth > self.max_depth`.',
    },
    {
      id: 'cr-same-domain-substring',
      file: 'url_utils.py',
      anchor: 'return urlparse(root).netloc in urlparse(url).netloc',
      category: 'Security',
      severity: 'major',
      title: '`same_domain` uses substring matching',
      explanation: '`docs.example.com.attacker.io` and `evil-docs.example.com` both pass, so the crawler can be led off-site.',
      fix: 'Compare hostnames exactly (case-insensitive): `urlparse(url).hostname == urlparse(root).hostname`, and check the scheme.',
    },
    {
      id: 'cr-link-schemes',
      file: 'url_utils.py',
      anchor: "for chunk in html.split('href=\"')[1:]:",
      span: 3,
      category: 'Maintainability',
      severity: 'minor',
      title: 'Fragile HTML parsing and no scheme filtering',
      explanation: 'String-splitting misses single-quoted/unquoted hrefs and `<base>` tags. It also returns `mailto:`, `javascript:` and `tel:` links.',
      fix: 'Use `html.parser`/BeautifulSoup to read `<a href>`, and keep only http(s) links.',
    },
    {
      id: 'cr-normalize-weak',
      file: 'url_utils.py',
      anchor: 'return url.rstrip("/")',
      category: 'Edge case',
      severity: 'minor',
      title: 'Normalization ignores host case, default ports and query order',
      explanation: '`HTTPS://Docs.Example.com:443/guide` and `https://docs.example.com/guide` are treated as different pages.',
      fix: 'Lowercase scheme/host, drop default ports, and optionally sort query params.',
    },
    {
      id: 'cr-get-event-loop',
      file: 'crawler.py',
      anchor: 'status = asyncio.get_event_loop().run_until_complete(crawler.run())',
      category: 'Maintainability',
      severity: 'minor',
      title: 'Deprecated `get_event_loop()` pattern',
      explanation: 'Calling `get_event_loop()` with no running loop is deprecated (and an error in recent versions).',
      fix: '`status = asyncio.run(crawler.run())`.',
    },
    {
      id: 'cr-scale-design',
      file: 'crawler.py',
      anchor: 'self.visited: set[str] = set()',
      span: 2,
      category: 'Design',
      severity: 'major',
      title: 'In-memory recursive design will not scale to 5M pages / many machines',
      explanation: 'Recursion with gather builds huge task trees. The visited set and frontier live in one process\'s memory, nothing is persisted (a crash restarts from zero), and nothing is coordinated across machines or rate-limited per host.',
      fix: 'Use a BFS frontier queue with a fixed worker pool. For scale, use a shared frontier (Kafka/SQS/Redis), a shared visited store (Redis set or Bloom filter), per-host politeness limits, and checkpointing.',
    },
  ],
  redHerrings: [
    'In asyncio, the visited check and add have no `await` between them, so there is no race between coroutines there (the bug is normalization, not a race).',
    'Treating non-200 responses as "no HTML" is reasonable.',
  ],
};

export default assessment;
