# ReviewRank: HackerRank-style Code Review practice

A local practice platform for the HackerRank **Code Review** question type. You read a pull request or a few Python classes, leave inline comments on specific lines, submit, and get graded against an expert answer key. Claude can grade the review and coach you afterwards.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

Open **Settings** and paste an Anthropic API key (from console.anthropic.com) to turn on Claude grading, the coach chat and optional hints. The key is stored only in your browser's localStorage and sent directly to `api.anthropic.com`. Without a key, reviews are scored offline by matching comment locations against the answer key, which is a rough estimate only.

## What's inside

- **10 assessments** (Python), 30–50 minute timers, Easy → Hard. 7 are full-file reviews and 3 are PR diffs with split/unified views:
  1. Product Catalog LRU Cache: eviction, TTL, mutable defaults, cache invalidation across instances
  2. Bank Ledger & Transfers: float money, deadlocks, lock ordering, idempotency
  3. API Rate Limiter: token bucket math, X-Forwarded-For spoofing, distributed limits (Redis)
  4. Library Management System: `__eq__`/`__hash__`, class attributes, off-by-ones
  5. PR #482 Paginate Order History: SQL injection, OFFSET bugs, N+1, error handling
  6. Meeting Room Scheduler: interval overlap/merge, mutation during iteration, time zones
  7. PR #219 Promo Codes at Checkout: Decimal math, double discounts, trusting client prices
  8. Async Documentation Crawler: semaphores, blocking calls in asyncio, URL normalisation, crawler scale-out
  9. Game Leaderboard Service: ranking ties, `is` vs `==`, Redis sorted sets
  10. PR #77 User Login & Sessions: password hashing, session tokens, enumeration, shared session store
- **HackerRank-like editor**: hover a line and click **+** to comment, or Shift-click a second **+** to select a range. Comments support Markdown with Write/Preview tabs. **± Suggest** inserts a ```` ```suggestion ```` block with replacement code. You can edit or delete comments, and they autosave.
- **Results**: score, found/partial/missed for each rubric issue, a verdict on each of your comments, strengths and improvements, a model answer, the answer key shown inline in the code, and "looks suspicious but is fine" notes.
- **Ask Claude**: a coach chat that already has the code, your comments and the answer key loaded.
- **Export** (during or after the test): Markdown or JSON with the code, the PR diff, your comments, a **Before / After** for each suggested change, the grade, and optionally the answer key. It ends with a ready-made prompt for Claude or ChatGPT.

## Adding an assessment

Create `src/assessments/NN-name/` with the `.py` files (and `*.base.py` for PR diffs) and a `meta.ts` (copy an existing one), then register it in `src/assessments/index.ts`. Rubric issues are located by a unique `anchor` substring plus `span`, so line numbers never drift. The app throws at startup if an anchor is missing or ambiguous.

## Checks

```bash
npm run build                 # type-check + production build
npm run check:python          # compiles all assessment code and demonstrates key seeded bugs actually happen
npx vite preview --port 4173 & npm run test:e2e   # Playwright smoke tests (UI flow + mocked Claude API)
```
