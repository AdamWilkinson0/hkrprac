import type { AssessmentDef } from '../../types';
import book from './book.py?raw';
import member from './member.py?raw';
import library from './library.py?raw';

const assessment: AssessmentDef = {
  id: '04-library',
  number: 4,
  title: 'Library Management System',
  difficulty: 'Easy',
  timeLimitMin: 30,
  topics: ['OOP', 'Python gotchas', 'Edge cases'],
  kind: 'review',
  description: `## Code Review: Library Management

A junior developer built the domain model for a community library app: \`Book\`, \`Member\`, and \`Library\`.

### Business rules
- A book title can have multiple physical copies. \`available_copies\` must always be between \`0\` and \`total_copies\`.
- Each member may have **at most 3 active loans**, and cannot borrow while they owe fines.
- Loans last **14 days**. Returning a book **late** costs **$0.25 per day late**. Returning early or on time is free.
- \`most_borrowed\` powers the "Trending now" widget on the home page.
- The library has ~200,000 books; \`find_book\` is called on every checkout and return.

### Your task
Review all three files and comment on any bugs, edge cases, or design/performance problems.`,
  files: [
    { name: 'book.py', content: book },
    { name: 'member.py', content: member },
    { name: 'library.py', content: library },
  ],
  issues: [
    {
      id: 'lib-eq-no-hash',
      file: 'book.py',
      anchor: 'def __eq__(self, other):',
      span: 2,
      category: 'Correctness',
      severity: 'major',
      title: 'Defining `__eq__` without `__hash__` makes Book unhashable',
      explanation:
        'In Python 3, a class that overrides `__eq__` gets `__hash__ = None`. `most_borrowed` uses Book as a dict key and raises `TypeError: unhashable type: \'Book\'`.',
      fix: 'Add `def __hash__(self): return hash(self.isbn)`, or key the dict by isbn.',
    },
    {
      id: 'lib-checkout-negative',
      file: 'book.py',
      anchor: 'if self.available_copies < 0:',
      category: 'Correctness',
      severity: 'major',
      title: 'Checkout allows available copies to go to -1',
      explanation: 'With 0 available, `0 < 0` is False, so the checkout succeeds and the count becomes negative.',
      fix: 'Use `if self.available_copies <= 0` (or `if not self.is_available()`).',
    },
    {
      id: 'lib-return-over-total',
      file: 'book.py',
      anchor: 'def return_copy(self) -> None:',
      span: 2,
      category: 'Edge case',
      severity: 'minor',
      title: '`return_copy` can push available above total',
      explanation: 'Nothing stops available_copies from exceeding total_copies (for example after a double return), which breaks the invariant.',
      fix: 'Raise if `available_copies >= total_copies` before incrementing.',
    },
    {
      id: 'lib-shared-loans',
      file: 'member.py',
      anchor: 'loans = []',
      category: 'Correctness',
      severity: 'critical',
      title: '`loans` is a class attribute shared by every member',
      explanation:
        '`member.loans.append(...)` mutates the single class-level list, so all members share one loan list. One member\'s loans count against everyone else\'s limit.',
      fix: 'Initialise per instance in `__init__`: `self.loans = []`.',
    },
    {
      id: 'lib-can-borrow-off-by-one',
      file: 'member.py',
      anchor: 'return len(self.loans) <= self.MAX_LOANS and self.fines == 0',
      category: 'Correctness',
      severity: 'major',
      title: 'Off-by-one lets a member take 4 loans',
      explanation: 'With 3 loans, `3 <= 3` is True, so a 4th checkout is allowed.',
      fix: 'Use `len(self.loans) < self.MAX_LOANS`. Also consider comparing fines with a tolerance, or use Decimal/cents.',
    },
    {
      id: 'lib-add-book-available',
      file: 'library.py',
      anchor: 'existing.total_copies += book.total_copies',
      category: 'Correctness',
      severity: 'major',
      title: 'Adding copies of an existing book does not increase available copies',
      explanation: 'Newly added copies can never be borrowed because only `total_copies` is updated.',
      fix: 'Also do `existing.available_copies += book.total_copies`.',
    },
    {
      id: 'lib-find-linear',
      file: 'library.py',
      anchor: 'self.books: list[Book] = []',
      category: 'Performance',
      severity: 'minor',
      title: 'Books stored in a list, so lookups are O(n)',
      explanation: '`find_book` and `add_book` scan 200k books on every checkout/return.',
      fix: 'Store books in a dict keyed by ISBN for O(1) lookup.',
    },
    {
      id: 'lib-book-none',
      file: 'library.py',
      anchor: 'book = self.find_book(isbn)',
      category: 'Edge case',
      severity: 'minor',
      title: 'Unknown ISBN causes AttributeError on `None.checkout()`',
      explanation: '`find_book` returns None for an unknown ISBN, and nothing checks for it.',
      fix: 'Raise a clear `ValueError("unknown ISBN")` / `BookNotFound` when book is None.',
    },
    {
      id: 'lib-late-fee-sign',
      file: 'library.py',
      anchor: 'days_late = (loan.due - today).days',
      span: 3,
      category: 'Correctness',
      severity: 'critical',
      title: 'Late fee calculation is reversed',
      explanation:
        '`due - today` is positive when the book is returned EARLY. Early returns are fined and late returns are free, the opposite of the rule.',
      fix: '`days_late = (today - loan.due).days`.',
    },
    {
      id: 'lib-search-case',
      file: 'library.py',
      anchor: 'return [b for b in self.books if query in b.title]',
      category: 'Edge case',
      severity: 'minor',
      title: 'Search is case-sensitive',
      explanation: 'Searching "harry" won\'t find "Harry Potter".',
      fix: 'Compare `query.casefold() in b.title.casefold()`, and consider searching by author too.',
    },
  ],
  redHerrings: [
    '`member.loans.remove(loan)` inside the loop is safe here because the function returns immediately afterwards.',
    '`overdue_loans` uses `<` correctly: a book due today is not yet overdue.',
  ],
};

export default assessment;
