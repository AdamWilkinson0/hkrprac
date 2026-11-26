import type { AssessmentDef } from '../../types';
import account from './account.py?raw';
import bank from './bank.py?raw';

const assessment: AssessmentDef = {
  id: '02-bank-transfers',
  number: 2,
  title: 'Bank Ledger & Transfers',
  difficulty: 'Medium',
  timeLimitMin: 40,
  topics: ['OOP', 'Concurrency', 'Money handling', 'Idempotency'],
  kind: 'review',
  description: `## Code Review: Bank Ledger

You're reviewing the core ledger for a small fintech's payments API. \`Account\` holds a balance and transaction history; \`Bank\` opens accounts, moves money and applies interest.

### Context
- The HTTP API runs in **one process with many worker threads**, so \`transfer\`, \`deposit\` and \`withdraw\` can run **concurrently**, including two transfers in opposite directions between the same pair of accounts.
- \`apply_monthly_interest\` runs on a **scheduler thread while live traffic is being served**.
- \`POST /transfers\` is called by mobile apps that **automatically retry on timeout**.
- Balances must never go negative, and every balance change must appear in the account history (auditors reconcile history against balances).

### Your task
Review \`account.py\` and \`bank.py\`. Comment on every problem you find (correctness, concurrency, money handling, edge cases, API design) and suggest a fix.`,
  files: [
    { name: 'account.py', content: account },
    { name: 'bank.py', content: bank },
  ],
  issues: [
    {
      id: 'float-money',
      file: 'account.py',
      anchor: 'def __init__(self, account_id: str, owner: str, balance: float = 0.0):',
      span: 3,
      category: 'Correctness',
      severity: 'major',
      title: 'Money stored as binary floating point',
      explanation:
        '`0.1 + 0.2 != 0.3` in floats. Rounding errors build up over many transactions and interest calculations, and reconciliations fail.',
      fix: 'Use `decimal.Decimal` with explicit rounding, or store integer minor units (cents).',
    },
    {
      id: 'withdraw-check-after-debit',
      file: 'account.py',
      anchor: 'self.balance -= amount',
      span: 4,
      category: 'Correctness',
      severity: 'critical',
      title: 'Withdraw debits before checking funds and never rolls back',
      explanation:
        'The balance is decremented first, then the exception is raised. The failed withdrawal leaves the balance negative and there is no history entry for it.',
      fix: 'Check `if amount > self.balance: raise ...` before mutating the balance.',
    },
    {
      id: 'withdraw-negative-amount',
      file: 'account.py',
      anchor: 'def withdraw(self, amount: float) -> None:',
      category: 'Security',
      severity: 'major',
      title: 'Withdraw (and transfer) accept zero or negative amounts',
      explanation:
        '`withdraw(-100)` increases the balance, and `transfer(a, b, -100)` pulls money from the target into the source. Unlike `deposit`, neither validates the amount.',
      fix: 'Validate `amount > 0` in `withdraw` and `transfer` and raise ValueError otherwise.',
    },
    {
      id: 'transfer-none-accounts',
      file: 'bank.py',
      anchor: 'source = self.get_account(from_id)',
      span: 2,
      category: 'Edge case',
      severity: 'major',
      title: 'Unknown account IDs crash with AttributeError',
      explanation:
        '`get_account` returns None for unknown IDs, then `source.lock` raises AttributeError, which surfaces as a 500 instead of a clear "account not found" error.',
      fix: 'Check for None and raise a domain error (e.g. `AccountNotFoundError`) that maps to a 404/400.',
    },
    {
      id: 'transfer-deadlock-order',
      file: 'bank.py',
      anchor: 'with source.lock:',
      span: 2,
      category: 'Concurrency',
      severity: 'critical',
      title: 'Deadlock: locks acquired in inconsistent order',
      explanation:
        'Thread 1 transfers A→B (locks A then B) while thread 2 transfers B→A (locks B then A). Each holds one lock and waits forever for the other.',
      fix: 'Always acquire locks in a global order, e.g. sorted by account_id: `first, second = sorted([source, target], key=lambda a: a.account_id)`.',
    },
    {
      id: 'transfer-same-account',
      file: 'bank.py',
      anchor: 'with target.lock:',
      category: 'Concurrency',
      severity: 'major',
      title: 'Transfer to the same account self-deadlocks',
      explanation:
        '`threading.Lock` is not re-entrant. If `from_id == to_id`, the thread tries to acquire the same lock twice and hangs forever, which also ties up a worker thread.',
      fix: 'Reject `from_id == to_id` up front (or use `RLock`, though rejecting is clearer).',
    },
    {
      id: 'interest-bypasses-lock-history',
      file: 'bank.py',
      anchor: 'interest = account.balance * annual_rate / 12',
      span: 2,
      category: 'Concurrency',
      severity: 'major',
      title: 'Interest update is unlocked and unrecorded',
      explanation:
        '`account.balance += interest` is a read-modify-write that runs during live traffic without the account lock, so concurrent deposits or transfers can be lost. It also skips the history, so the audit reconciliation breaks.',
      fix: 'Take `account.lock`, update through a method, and append a `Transaction("interest", ...)`.',
    },
    {
      id: 'next-id-race',
      file: 'bank.py',
      anchor: 'account_id = f"ACC{self._next_id:06d}"',
      span: 2,
      category: 'Concurrency',
      severity: 'minor',
      title: 'Account ID generation is not thread-safe',
      explanation: 'Two concurrent `open_account` calls can read the same `_next_id` and create duplicate IDs. The second silently overwrites the first in the dict.',
      fix: 'Protect with a bank-level lock, use `itertools.count()` (atomic in CPython), or use UUIDs / a DB sequence.',
    },
    {
      id: 'transfer-idempotency',
      file: 'bank.py',
      anchor: 'def transfer(self, from_id: str, to_id: str, amount: float) -> None:',
      span: 2,
      category: 'Design',
      severity: 'major',
      title: 'Retried transfers are applied twice (no idempotency key)',
      explanation:
        'Mobile clients retry on timeout. If the first request succeeded but the response was lost, the retry moves the money again.',
      fix: 'Accept an idempotency key (client-generated UUID), store processed keys with their result, and return the stored result for duplicates. Persist ledger entries in a DB transaction.',
    },
  ],
  redHerrings: [
    '`deposit` validates `amount <= 0` correctly.',
    '`statement` with `>=` is a reasonable inclusive filter.',
  ],
};

export default assessment;
