import type { AssessmentDef } from '../../types';
import pricing from './pricing.py?raw';
import pricingBase from './pricing.base.py?raw';
import cart from './cart.py?raw';
import cartBase from './cart.base.py?raw';

const assessment: AssessmentDef = {
  id: '07-cart-pricing',
  number: 7,
  title: 'PR #219: Promo Codes at Checkout',
  difficulty: 'Easy',
  timeLimitMin: 30,
  topics: ['Business logic', 'Decimal math', 'Validation', 'Security'],
  kind: 'pr',
  description: `## Pull Request #219: Support promo codes in the cart

**Author:** @intern-alex · **Base:** \`main\` ← **Head:** \`feature/promo-codes\`

> Marketing wants promo codes for Black Friday. This PR adds three codes and a \`remove\` method on the cart.
>
> | Code | Effect |
> |---|---|
> | \`SAVE10\` | 10% off the subtotal |
> | \`FIVEOFF\` | $5 off the subtotal |
> | \`BULK15\` | 15% off when the cart contains **10 or more units** in total |
>
> Discounts are applied **once, before tax**. Customers often type codes in lowercase.
> The cart endpoints are called directly by our web and mobile clients.

### Your task
Review the diff. Comment on bugs, edge cases, and anything that could cost the business money.`,
  files: [
    { name: 'pricing.py', base: pricingBase, content: pricing },
    { name: 'cart.py', base: cartBase, content: cart },
  ],
  issues: [
    {
      id: 'cart-int-division',
      file: 'pricing.py',
      anchor: 'return round_money(subtotal * (promo["value"] // 100))',
      category: 'Correctness',
      severity: 'critical',
      title: 'Integer floor division makes every percentage discount 0',
      explanation: '`10 // 100 == 0`, so SAVE10 and BULK15 never discount anything.',
      fix: '`subtotal * Decimal(promo["value"]) / 100` (keep it in Decimal).',
    },
    {
      id: 'cart-fixed-exceeds',
      file: 'pricing.py',
      anchor: 'return promo["value"]',
      category: 'Edge case',
      severity: 'major',
      title: 'Fixed discount can exceed the subtotal',
      explanation: 'A $3 cart with FIVEOFF gives a negative total, so the business pays the customer.',
      fix: '`return min(promo["value"], subtotal)`.',
    },
    {
      id: 'cart-case-sensitive',
      file: 'pricing.py',
      anchor: 'promo = PROMO_CODES.get(code)',
      category: 'Edge case',
      severity: 'minor',
      title: 'Promo lookup is case-sensitive',
      explanation: 'The PR says customers type codes in lowercase. "save10" silently gets no discount.',
      fix: 'Normalise: `PROMO_CODES.get(code.strip().upper())`.',
    },
    {
      id: 'cart-negative-qty',
      file: 'cart.py',
      anchor: 'if sku in self.items:',
      span: 4,
      category: 'Security',
      severity: 'major',
      title: '`add` accepts zero or negative quantities',
      explanation: 'A client can POST `quantity: -5` to reduce the subtotal or create negative line items.',
      fix: 'Validate `quantity >= 1` (and a sane maximum) and raise ValueError / return 400.',
    },
    {
      id: 'cart-trust-client-price',
      file: 'cart.py',
      anchor: '"""Called from POST /cart/items with the JSON body {sku, unit_price, quantity}."""',
      category: 'Security',
      severity: 'critical',
      title: 'Unit price is trusted from the client request',
      explanation: 'Clients call the endpoint directly, so anyone can send `unit_price: 0.01` for a TV. Prices must come from the server-side catalog.',
      fix: 'Only accept `sku` and `quantity`; look up the authoritative price from the catalog/DB on the server (and again at checkout).',
    },
    {
      id: 'cart-remove-negative',
      file: 'cart.py',
      anchor: 'if item.quantity == 0:',
      category: 'Edge case',
      severity: 'major',
      title: 'Removing more than the quantity leaves a negative line item',
      explanation: 'Removing 3 of an item with quantity 2 leaves -1, which is not deleted and lowers the subtotal.',
      fix: '`if item.quantity <= 0: del self.items[sku]` (or reject over-removal); also handle unknown sku.',
    },
    {
      id: 'cart-item-count-distinct',
      file: 'cart.py',
      anchor: 'return len(self.items)',
      category: 'Correctness',
      severity: 'major',
      title: '`item_count` counts distinct SKUs, not units',
      explanation: 'BULK15 requires 10 units in total. 10 of the same SKU gives a count of 1, so it never qualifies, while 10 different cheap SKUs do.',
      fix: '`return sum(i.quantity for i in self.items.values())`.',
    },
    {
      id: 'cart-double-discount',
      file: 'cart.py',
      anchor: 'return apply_tax(subtotal) - discount',
      category: 'Correctness',
      severity: 'critical',
      title: 'Discount is applied twice',
      explanation: 'The discount is subtracted from the subtotal and then again after tax. Customers get double the discount (and the second one is after tax).',
      fix: '`return apply_tax(subtotal - discount)`. Only subtract once.',
    },
    {
      id: 'cart-promo-validation',
      file: 'cart.py',
      anchor: 'self.promo_code = code',
      category: 'Design',
      severity: 'minor',
      title: 'Invalid codes are accepted silently; no expiry or usage limits',
      explanation: 'Users get no feedback for a typo. Hard-coded codes have no start/end dates or per-customer usage limits, so they can\'t be turned off after Black Friday without a deploy.',
      fix: 'Validate in `apply_promo` and raise or return an error; move promos to a DB/config with expiry, max uses and audit.',
    },
  ],
  redHerrings: ['Using `Decimal` with `ROUND_HALF_UP` for money is correct.', '`subtotal` correctly starts `sum` from `Decimal("0")`.'],
};

export default assessment;
