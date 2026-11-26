// End-to-end smoke test. Run `npm run build && npx vite preview --port 4173` first,
// then: node scripts/e2e.cjs [outDir]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const OUT = process.argv[2] || 'screenshots';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  const fail = (msg) => {
    console.error('FAIL:', msg);
    process.exitCode = 1;
  };

  await page.goto(BASE);
  await page.waitForSelector('.card');
  const cards = await page.locator('.card').count();
  console.log('cards:', cards);
  if (cards !== 10) fail('expected 10 assessment cards');
  await page.screenshot({ path: path.join(OUT, '1-dashboard.png') });

  // --- Assessment 1: full-file review
  await page.locator('.card').first().getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.codeview');
  // comment on the popitem line
  const row = page.locator('tr', { hasText: 'self._data.popitem(last=True)' });
  await row.hover();
  await row.locator('.plus').click();
  await page.locator('.composer textarea').fill('This evicts the **most** recently used entry; LRU should evict the oldest.');
  await page.getByRole('button', { name: '± Suggest' }).click();
  const ta = page.locator('.composer textarea');
  const val = await ta.inputValue();
  await ta.fill(val.replace('popitem(last=True)', 'popitem(last=False)'));
  await page.getByRole('button', { name: 'Add comment', exact: true }).click();
  await page.waitForSelector('.thread');

  // range comment via shift-click: get() missing move_to_end
  const r1 = page.locator('tr', { hasText: 'self.hits += 1' });
  await r1.hover();
  await r1.locator('.plus').click();
  const r2 = page.locator('tr', { hasText: 'return value' }).first();
  await r2.hover();
  await r2.locator('.plus').click({ modifiers: ['Shift'] });
  const linesLabel = await page.locator('.composer-lines').innerText();
  console.log('range label:', linesLabel);
  if (!linesLabel.includes('–')) fail('shift-click range not applied');
  await page.locator('.composer textarea').fill('`get` never calls `move_to_end`, so this is FIFO not LRU.');
  await page.keyboard.press('Control+Enter');

  // second file
  await page.getByRole('tab', { name: /product_service.py/ }).click();
  const r3 = page.locator('tr', { hasText: 'cache=LRUCache(capacity=1000)' });
  await r3.hover();
  await r3.locator('.plus').click();
  await page.locator('.composer textarea').fill('Mutable default argument: every tenant shares the same cache, so data leaks between tenants.');
  await page.getByRole('button', { name: 'Add comment', exact: true }).click();
  await page.screenshot({ path: path.join(OUT, '2-review.png') });

  // comments tab
  await page.getByRole('button', { name: /Comments/ }).click();
  const items = await page.locator('.comment-item').count();
  console.log('comment items:', items);
  if (items !== 3) fail('expected 3 comments in list');

  // export markdown via download
  await page.getByRole('button', { name: /Export/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Download .md' }).click()]);
  const md = fs.readFileSync(await dl.path(), 'utf8');
  fs.writeFileSync(path.join(OUT, 'export-in-progress.md'), md);
  const checks = {
    hasCode: md.includes('class LRUCache'),
    hasComment: md.includes('most** recently used'),
    hasBefore: md.includes('**Before**') && md.includes('popitem(last=True)'),
    hasAfter: md.includes('**After**') && md.includes('popitem(last=False)'),
    noRubric: !md.includes('Expert answer key'),
  };
  console.log('export checks:', checks);
  if (Object.values(checks).some((v) => !v)) fail('export markdown missing content');

  // reload keeps draft
  await page.reload();
  await page.waitForSelector('.codeview');
  if ((await page.locator('.thread').count()) < 1) fail('draft not restored after reload');

  // submit
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.locator('.modal').getByRole('button', { name: 'Submit', exact: true }).click();
  await page.waitForSelector('.score-card');
  const score = await page.locator('.ring-score').textContent();
  console.log('offline score:', score);
  await page.screenshot({ path: path.join(OUT, '3-results.png') });
  await page.locator('.issue-item').first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '4-results-issue.png') });

  // --- PR assessment: split view
  await page.goto(BASE + '#/a/05-order-pagination');
  await page.waitForSelector('.codeview');
  await page.selectOption('select[aria-label="Diff view"]', 'split');
  await page.waitForSelector('.codeview.split');
  const sqli = page.locator('tr', { hasText: "AND status = '{status}'" });
  await sqli.hover();
  await sqli.locator('.plus').click();
  await page.locator('.composer textarea').fill('SQL injection: use a parameterised query.');
  await page.getByRole('button', { name: 'Add comment', exact: true }).click();
  await page.screenshot({ path: path.join(OUT, '5-pr-split.png') });
  await page.selectOption('select[aria-label="Diff view"]', 'unified');
  await page.screenshot({ path: path.join(OUT, '6-pr-unified.png') });

  // --- Every assessment renders
  for (const id of [
    '01-lru-cache', '02-bank-transfers', '03-rate-limiter', '04-library', '05-order-pagination',
    '06-room-scheduler', '07-cart-pricing', '08-async-crawler', '09-leaderboard', '10-auth-sessions',
  ]) {
    await page.goto(BASE + '#/a/' + id);
    await page.waitForSelector('.codeview tr');
    const tabs = await page.locator('.file-tabs button').count();
    console.log(id, 'files:', tabs);
  }

  // settings modal
  await page.goto(BASE);
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.waitForSelector('.modal');
  await page.screenshot({ path: path.join(OUT, '7-settings.png') });

  console.log('errors:', errors);
  if (errors.length) fail('console/page errors');
  await browser.close();
})();
