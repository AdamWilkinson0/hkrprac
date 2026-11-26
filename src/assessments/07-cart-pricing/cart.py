from dataclasses import dataclass, field
from decimal import Decimal
from typing import Optional

from pricing import apply_tax, discount_amount, round_money


@dataclass
class LineItem:
    sku: str
    unit_price: Decimal
    quantity: int


@dataclass
class Cart:
    items: dict[str, LineItem] = field(default_factory=dict)
    promo_code: Optional[str] = None

    def add(self, sku: str, unit_price: Decimal, quantity: int = 1) -> None:
        """Called from POST /cart/items with the JSON body {sku, unit_price, quantity}."""
        if sku in self.items:
            self.items[sku].quantity += quantity
        else:
            self.items[sku] = LineItem(sku, unit_price, quantity)

    def remove(self, sku: str, quantity: int = 1) -> None:
        item = self.items[sku]
        item.quantity -= quantity
        if item.quantity == 0:
            del self.items[sku]

    def apply_promo(self, code: str) -> None:
        self.promo_code = code

    def item_count(self) -> int:
        return len(self.items)

    def subtotal(self) -> Decimal:
        return round_money(
            sum((i.unit_price * i.quantity for i in self.items.values()), Decimal("0"))
        )

    def total(self) -> Decimal:
        subtotal = self.subtotal()
        if self.promo_code:
            discount = discount_amount(subtotal, self.promo_code, self.item_count())
            subtotal -= discount
            return apply_tax(subtotal) - discount
        return apply_tax(subtotal)
