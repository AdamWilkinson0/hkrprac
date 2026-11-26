import type { AssessmentDef } from '../../types';
import repo from './orders_repo.py?raw';
import repoBase from './orders_repo.base.py?raw';
import handler from './orders_handler.py?raw';
import handlerBase from './orders_handler.base.py?raw';

const assessment: AssessmentDef = {
  id: '05-order-pagination',
  number: 5,
  title: 'PR #482: Paginate Order History',
  difficulty: 'Medium',
  timeLimitMin: 40,
  topics: ['SQL', 'Security', 'APIs', 'Pagination'],
  kind: 'pr',
  description: `## Pull Request #482: Add pagination, filtering and sorting to order history

**Author:** @dev-sam · **Base:** \`main\` ← **Head:** \`feature/order-pagination\`

> Customers with thousands of orders were timing out on the order history page. This PR adds pagination to \`GET /customers/<id>/orders\`, plus an optional \`status\` filter and \`sort\` field.
>
> - \`page\` is **1-indexed** (the first page is \`page=1\`), defaults to 1
> - \`page_size\` defaults to 20
> - \`status\` filters by order status (\`pending\`, \`shipped\`, …)
> - \`sort\` chooses the sort column (\`created_at\` or \`total_cents\`)
> - Response includes \`total\`, \`total_pages\` and \`has_next\` so the UI can render pagination controls.
>
> All query params come straight from the URL query string.

### Your task
Review the diff like a senior engineer. Leave inline comments on any bugs, security problems, edge cases and performance concerns. You can comment on changed lines and on the surrounding unchanged context.`,
  files: [
    { name: 'orders_repo.py', base: repoBase, content: repo },
    { name: 'orders_handler.py', base: handlerBase, content: handler },
  ],
  issues: [
    {
      id: 'ord-offset',
      file: 'orders_repo.py',
      anchor: 'offset = page * page_size',
      category: 'Correctness',
      severity: 'major',
      title: 'Offset is off-by-one for 1-indexed pages',
      explanation: 'page=1 gives OFFSET 20, so the first page of results is never returned.',
      fix: '`offset = (page - 1) * page_size` (and validate `page >= 1`).',
    },
    {
      id: 'ord-sqli-status',
      file: 'orders_repo.py',
      anchor: `query += f" AND status = '{status}'"`,
      category: 'Security',
      severity: 'critical',
      title: 'SQL injection through `status`',
      explanation:
        '`status` comes from the query string and is interpolated directly. `?status=x\' OR \'1\'=\'1` returns other data, and crafted UNION queries can read any table.',
      fix: 'Use a parameterised query (`AND status = ?` with params), as `count_orders` already does.',
    },
    {
      id: 'ord-sqli-sort',
      file: 'orders_repo.py',
      anchor: 'query += f" ORDER BY {sort} DESC LIMIT {page_size} OFFSET {offset}"',
      category: 'Security',
      severity: 'critical',
      title: 'SQL injection through `sort` (identifiers can\'t be parameterised)',
      explanation: 'Column names can\'t be bound as parameters, so `sort` must be allow-listed. Otherwise arbitrary SQL can be injected into ORDER BY.',
      fix: 'Map `sort` through an allow-list: `{"created_at": "created_at", "total": "total_cents"}`, reject anything else, and bind LIMIT/OFFSET as parameters.',
    },
    {
      id: 'ord-sqli-customer',
      file: 'orders_repo.py',
      anchor: 'f"FROM orders WHERE customer_id = {customer_id}"',
      category: 'Security',
      severity: 'minor',
      title: 'Customer id interpolated instead of bound',
      explanation: 'Type hints are not enforced at runtime, so this is a regression from the parameterised base version and another injection vector if a string ever reaches it.',
      fix: 'Use `WHERE customer_id = ?` and pass params.',
    },
    {
      id: 'ord-stable-sort',
      file: 'orders_repo.py',
      anchor: 'ORDER BY {sort} DESC',
      category: 'Correctness',
      severity: 'minor',
      title: 'No tie-breaker, so pages can repeat or skip rows',
      explanation:
        'Many orders can share `created_at` or `total_cents`. Without a unique secondary sort key, the database may order ties differently between queries, so items appear on two pages or on none.',
      fix: 'Add a unique tie-breaker: `ORDER BY {col} DESC, id DESC`. For deep pages consider keyset (cursor) pagination instead of OFFSET.',
    },
    {
      id: 'ord-page-size-unbounded',
      file: 'orders_handler.py',
      anchor: 'page_size = int(params.get("page_size", DEFAULT_PAGE_SIZE))',
      category: 'Security',
      severity: 'major',
      title: '`page_size` / `page` are not validated or bounded',
      explanation:
        '`page_size=1000000` reintroduces the original timeout (and with N+1 means a million item queries), which is a DoS vector. `page_size=0` divides by zero, and negative values give a negative LIMIT, which SQLite treats as "no limit".',
      fix: 'Clamp to `1 <= page_size <= 100`, require `page >= 1`, and return 400 for invalid values.',
    },
    {
      id: 'ord-n-plus-one',
      file: 'orders_handler.py',
      anchor: 'order["items"] = repo.get_items(order["id"])',
      category: 'Performance',
      severity: 'major',
      title: 'N+1 queries for order items',
      explanation: 'One query per order on the page. This was the main source of slowness before, and it is still there.',
      fix: 'Fetch items for all order IDs in one query (`WHERE order_id IN (...)`) and group them in Python, or use a JOIN.',
    },
    {
      id: 'ord-count-ignores-status',
      file: 'orders_handler.py',
      anchor: 'total = repo.count_orders(customer_id)',
      category: 'Correctness',
      severity: 'major',
      title: 'Total count ignores the status filter',
      explanation: 'When filtering by status, `total`/`total_pages`/`has_next` describe all orders, so the UI shows empty trailing pages.',
      fix: '`repo.count_orders(customer_id, status)`.',
    },
    {
      id: 'ord-total-pages-floor',
      file: 'orders_handler.py',
      anchor: 'total_pages = total // page_size',
      category: 'Correctness',
      severity: 'major',
      title: '`total_pages` uses floor division',
      explanation: '45 orders at 20 per page gives 2 pages instead of 3, so the last partial page is unreachable (`has_next` is False on page 2).',
      fix: '`total_pages = math.ceil(total / page_size)` or `(total + page_size - 1) // page_size`.',
    },
    {
      id: 'ord-swallowed-exception',
      file: 'orders_handler.py',
      anchor: 'except Exception:',
      span: 3,
      category: 'Maintainability',
      severity: 'major',
      title: 'Broad except swallows errors and returns an empty 200',
      explanation:
        'Invalid input (`page=abc`) should be a 400, and DB errors should be a 500. Instead the client thinks the customer has no orders. `logger.error` without `exc_info` also drops the stack trace.',
      fix: 'Catch `ValueError` for parsing and return 400; let other exceptions propagate (or use `logger.exception`) so they surface as 500s.',
    },
  ],
  redHerrings: ['`count_orders` is correctly parameterised.'],
};

export default assessment;
