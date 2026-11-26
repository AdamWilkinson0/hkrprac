from decimal import Decimal, ROUND_HALF_UP

TAX_RATE = Decimal("0.08")


def round_money(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def apply_tax(subtotal: Decimal) -> Decimal:
    return round_money(subtotal * (1 + TAX_RATE))
