from datetime import datetime
from typing import Optional

from account import Account, InsufficientFundsError, Transaction


class Bank:
    """Core ledger used by the payments HTTP API (one process, many worker threads)."""

    def __init__(self):
        self.accounts: dict[str, Account] = {}
        self._next_id = 1

    def open_account(self, owner: str, initial_deposit: float = 0.0) -> Account:
        account_id = f"ACC{self._next_id:06d}"
        self._next_id += 1
        account = Account(account_id, owner)
        if initial_deposit > 0:
            account.deposit(initial_deposit)
        self.accounts[account_id] = account
        return account

    def get_account(self, account_id: str) -> Optional[Account]:
        return self.accounts.get(account_id)

    def transfer(self, from_id: str, to_id: str, amount: float) -> None:
        """Called by POST /transfers. Mobile clients retry the request on timeout."""
        source = self.get_account(from_id)
        target = self.get_account(to_id)

        with source.lock:
            with target.lock:
                if source.balance < amount:
                    raise InsufficientFundsError(f"cannot transfer {amount} from {from_id}")
                source.balance -= amount
                target.balance += amount
                source.history.append(Transaction("transfer_out", amount))
                target.history.append(Transaction("transfer_in", amount))

    def apply_monthly_interest(self, annual_rate: float) -> None:
        """Run nightly by a scheduler thread while the API keeps serving traffic."""
        for account in self.accounts.values():
            if account.balance > 0:
                interest = account.balance * annual_rate / 12
                account.balance += interest

    def statement(self, account_id: str, since: datetime) -> list[Transaction]:
        account = self.accounts[account_id]
        return [t for t in account.history if t.timestamp >= since]

    def total_holdings(self) -> float:
        return sum(a.balance for a in self.accounts.values())
