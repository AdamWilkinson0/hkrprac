class Member:
    MAX_LOANS = 3
    loans = []

    def __init__(self, member_id: str, name: str):
        self.member_id = member_id
        self.name = name
        self.fines = 0.0

    def can_borrow(self) -> bool:
        return len(self.loans) <= self.MAX_LOANS and self.fines == 0

    def pay_fine(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("payment must be positive")
        self.fines = max(0.0, self.fines - amount)

    def __repr__(self) -> str:
        return f"Member({self.member_id!r}, {self.name!r}, loans={len(self.loans)})"
