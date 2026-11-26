// Verifies the Claude grading + coach chat code paths against a mocked Anthropic API.
// Usage (with `vite preview --port 4173` running): node scripts/e2e-claude-mock.cjs [outDir]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const OUT = process.argv[2] || 'screenshots';

function sse(message, text) {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const chunks = text.match(/[\s\S]{1,40}/g) || [''];
  return (
    ev('message_start', { message: { ...message, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 1 } } }) +
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
    chunks.map((c) => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: c } })).join('') +
    ev('content_block_stop', { index: 0 }) +
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 50 } }) +
    ev('message_stop', {})
  );
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = [];

  await page.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    const body = JSON.parse(req.postData());
    requests.push({ headers: req.headers(), body });
    const base = { id: 'msg_mock', type: 'message', role: 'assistant', model: body.model };
    let text;
    if (body.output_config?.format) {
      const ids = [...body.messages[0].content.matchAll(/<comment id="([^"]+)"/g)].map((m) => m[1]);
      text = JSON.stringify({
        score: 63,
        summary: 'Solid start: you caught the eviction bug and the shared default cache.',
        issues: [
          { issue_id: 'lru-evicts-mru', status: 'found', matched_comment_ids: [ids[0]], feedback: 'Exactly right, and you gave the fix.' },
          { issue_id: 'svc-mutable-default', status: 'partial', matched_comment_ids: [ids[1]], feedback: 'Right line, but say why it leaks data.' },
        ],
        comments: ids.map((id, i) => ({ comment_id: id, verdict: i === 0 ? 'rubric_issue' : 'nitpick', feedback: 'Mock feedback.' })),
        strengths: ['Precise line targeting'],
        improvements: ['Explain the impact of each bug'],
        model_review: '**lru_cache.py L38**: `popitem(last=True)` evicts the MRU entry; use `last=False`.',
      });
    } else {
      text = 'LRU eviction removes the **least** recently used item. Use `popitem(last=False)`.';
    }
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: sse(base, text) });
  });

  await page.goto(BASE);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('crp:settings', JSON.stringify({ apiKey: 'sk-ant-test', model: 'claude-opus-5-5', effort: 'high', allowHints: true, enforceTimer: true }));
  });
  await page.goto(BASE + '#/a/01-lru-cache');
  await page.reload();
  await page.waitForSelector('.codeview');
  for (const [needle, body] of [
    ['self._data.popitem(last=True)', 'Evicts MRU, use last=False'],
    ['self._data.pop(key)', 'KeyError if missing'],
  ]) {
    const row = page.locator('tr', { hasText: needle });
    await row.hover();
    await row.locator('.plus').click();
    await page.locator('.composer textarea').fill(body);
    await page.getByRole('button', { name: 'Add comment', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.locator('.modal').getByRole('button', { name: 'Submit', exact: true }).click();
  await page.waitForSelector('.score-card');
  const score = await page.locator('.ring-score').textContent();
  const meta = await page.locator('.score-meta').innerText();
  console.log('score:', score, '|', meta.replace(/\n/g, ' '));

  const g = requests[0];
  const checks = {
    graded: score === '63' && meta.includes('graded by claude-opus-5-5'),
    model: g.body.model === 'claude-opus-5-5',
    schema: g.body.output_config?.format?.type === 'json_schema',
    effort: g.body.output_config?.effort === 'high',
    fallbacks: g.body.fallbacks === 'default' && (g.headers['anthropic-beta'] || '').includes('server-side-fallback-2026-07-01'),
    streaming: g.body.stream === true,
    browserHeader: g.headers['anthropic-dangerous-direct-browser-access'] === 'true',
    noThinkingParam: !('thinking' in g.body),
    rubricSent: g.body.messages[0].content.includes('<expert_rubric>'),
  };
  console.log('request checks:', checks);

  await page.screenshot({ path: path.join(OUT, '8-claude-results.png') });
  await page.getByRole('button', { name: 'Ask Claude' }).click();
  await page.locator('.chip').first().click();
  await page.waitForSelector('.msg.assistant .md');
  const reply = await page.locator('.msg.assistant').innerText();
  console.log('chat reply:', reply);
  checks.chat = reply.includes('least');
  await page.screenshot({ path: path.join(OUT, '9-coach.png') });

  console.log('errors:', errors);
  const ok = Object.values(checks).every(Boolean) && !errors.length;
  console.log(ok ? 'ALL OK' : 'FAILED');
  process.exitCode = ok ? 0 : 1;
  await browser.close();
})();
