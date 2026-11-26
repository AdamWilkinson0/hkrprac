from dataclasses import dataclass, field
from decimal import Decimal

from pricing import apply_tax, round_money


@dataclass
class LineItem:
    sku: str
    unit_price: Decimal
    quantity: int


@dataclass
class Cart:
    items: dict[str, LineItem] = field(default_factory=dict)

    def add(self, sku: str, unit_price: Decimal, quantity: int = 1) -> None:
        if sku in self.items:
            self.items[sku].quantity += quantity
        else:
            self.items[sku] = LineItem(sku, unit_price, quantity)

    def subtotal(self) -> Decimal:
        return round_money(
            sum((i.unit_price * i.quantity for i in self.items.values()), Decimal("0"))
        )

    def total(self) -> Decimal:
        return apply_tax(self.subtotal())
