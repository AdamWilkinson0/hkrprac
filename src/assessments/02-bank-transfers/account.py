import threading
from dataclasses import dataclass, field
from datetime import datetime


class InsufficientFundsError(Exception):
    pass


@dataclass
class Transaction:
    kind: str  # "deposit" | "withdrawal" | "transfer_in" | "transfer_out" | "interest"
    amount: float
    timestamp: datetime = field(default_factory=datetime.now)


class Account:
    def __init__(self, account_id: str, owner: str, balance: float = 0.0):
        self.account_id = account_id
        self.owner = owner
        self.balance = balance
        self.history: list[Transaction] = []
        self.lock = threading.Lock()

    def deposit(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("deposit amount must be positive")
        with self.lock:
            self.balance += amount
            self.history.append(Transaction("deposit", amount))

    def withdraw(self, amount: float) -> None:
        with self.lock:
            self.balance -= amount
            if self.balance < 0:
                raise InsufficientFundsError(
                    f"account {self.account_id} has insufficient funds"
                )
            self.history.append(Transaction("withdrawal", amount))

    def __repr__(self) -> str:
        return f"Account({self.account_id!r}, owner={self.owner!r}, balance={self.balance})"
