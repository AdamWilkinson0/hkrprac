"""Sanity checks for the assessment Python files.

1. Every .py file compiles.
2. A handful of seeded bugs are demonstrated by actually running the code,
   so the rubric never claims a bug that doesn't exist.

Run: python3 scripts/check_assessments.py
"""
import importlib
import py_compile
import sys
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "src" / "assessments"
failures = []


def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        failures.append(name)


def load(folder, module):
    sys.path.insert(0, str(ROOT / folder))
    try:
        for m in list(sys.modules):
            if m == module:
                del sys.modules[m]
        return importlib.import_module(module)
    finally:
        sys.path.pop(0)


for path in sorted(ROOT.rglob("*.py")):
    py_compile.compile(str(path), doraise=True)
print("all files compile")

# 01 LRU
lru = load("01-lru-cache", "lru_cache")
c = lru.LRUCache(capacity=2)
c.put("a", 1)
c.put("b", 2)
check("01 put evicts the just-inserted key (MRU) and off-by-one", "b" not in c and len(c) == 1)
try:
    lru.LRUCache(3).stats()
    check("01 stats zero division", False)
except ZeroDivisionError:
    check("01 stats zero division", True)
ps = load("01-lru-cache", "product_service")
check("01 default cache shared", ps.ProductService(None).cache is ps.ProductService(None).cache)

# 02 Bank
acc = load("02-bank-transfers", "account")
a = acc.Account("A", "x", 10.0)
try:
    a.withdraw(50)
except acc.InsufficientFundsError:
    pass
check("02 failed withdraw leaves negative balance", a.balance == -40.0)

# 04 Library
sys.path.insert(0, str(ROOT / "04-library"))
lib = load("04-library", "library")
mem = load("04-library", "member")
bk = load("04-library", "book")
sys.path.pop(0)
m1, m2 = mem.Member("1", "a"), mem.Member("2", "b")
check("04 loans shared between members", m1.loans is m2.loans)
try:
    hash(bk.Book("1", "t", "a"))
    check("04 Book unhashable", False)
except TypeError:
    check("04 Book unhashable", True)

# 06 Scheduler
iv = load("06-room-scheduler", "interval")
d = datetime(2026, 1, 5)
s1 = iv.TimeSlot(d.replace(hour=10), d.replace(hour=11))
s2 = iv.TimeSlot(d.replace(hour=11), d.replace(hour=12))
check("06 back-to-back overlap", s1.overlaps(s2))
merged = iv.merge_slots([iv.TimeSlot(d.replace(hour=9), d.replace(hour=12)), iv.TimeSlot(d.replace(hour=10), d.replace(hour=11))])
check("06 merge shrinks", merged[0].end.hour == 11)

# 07 Cart
sys.path.insert(0, str(ROOT / "07-cart-pricing"))
pr = load("07-cart-pricing", "pricing")
cart = load("07-cart-pricing", "cart")
sys.path.pop(0)
check("07 percent discount is zero", pr.discount_amount(Decimal("100"), "SAVE10", 1) == 0)
ct = cart.Cart()
ct.add("x", Decimal("100.00"))
ct.apply_promo("FIVEOFF")
check("07 double discount", ct.total() == Decimal("97.60"))  # (100-5)*1.08 - 5

# 09 Leaderboard
sys.path.insert(0, str(ROOT / "09-leaderboard"))
lbm = load("09-leaderboard", "leaderboard")
sys.path.pop(0)
lb = lbm.Leaderboard()
for i in range(12):
    lb.submit_score(f"p{i}", f"n{i}", i * 10)
check("09 top_k off by one", len(lb.top_k(10)) == 9)
try:
    lb.submit_score("p1", "n1", 999)
    check("09 NameError on improvement", False)
except NameError:
    check("09 NameError on improvement", True)
check("09 around top player empty", lb.around("p11") == [])
check("09 is-comparison fails for runtime strings", lb.rank_of("".join(["p", "11"])) == -1)

# 10 Sessions
sys.path.insert(0, str(ROOT / "10-auth-sessions"))
ss = load("10-auth-sessions", "session_store")
sys.path.pop(0)
store = ss.SessionStore()
store.create(1)
store.create(1)
try:
    store.revoke_all_for_user(1)
    check("10 revoke_all RuntimeError", False)
except RuntimeError:
    check("10 revoke_all RuntimeError", True)

print()
print("FAILURES:", failures if failures else "none")
sys.exit(1 if failures else 0)
