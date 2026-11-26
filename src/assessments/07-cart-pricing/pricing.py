from decimal import Decimal, ROUND_HALF_UP

TAX_RATE = Decimal("0.08")

PROMO_CODES = {
    "SAVE10": {"type": "percent", "value": 10},
    "FIVEOFF": {"type": "fixed", "value": Decimal("5.00")},
    "BULK15": {"type": "percent", "value": 15, "min_items": 10},
}


def round_money(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def apply_tax(subtotal: Decimal) -> Decimal:
    return round_money(subtotal * (1 + TAX_RATE))


def discount_amount(subtotal: Decimal, code: str, item_count: int) -> Decimal:
    promo = PROMO_CODES.get(code)
    if promo is None:
        return Decimal("0")
    if item_count < promo.get("min_items", 0):
        return Decimal("0")
    if promo["type"] == "percent":
        return round_money(subtotal * (promo["value"] // 100))
    return promo["value"]
