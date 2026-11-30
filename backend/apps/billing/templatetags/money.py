from decimal import Decimal, ROUND_HALF_UP

from django import template

register = template.Library()


@register.filter
def cents_to_money(cents):
    try:
        value = Decimal(int(cents)) / Decimal(100)
    except Exception:
        value = Decimal(0)
    return str(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

