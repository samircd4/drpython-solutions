"""
Invoice PDFs, drawn server-side with ReportLab: `render_invoice_pdf(invoice) -> bytes`.

Every amount comes from the invoice's integer-cent fields; nothing is taken from the request.
Served by GET /client/invoices/{id}/pdf/ and GET /admin/invoices/{id}/pdf/ (Bearer auth, no
token in the URL).
"""
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape

from django.db.models import Sum
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .models import Invoice, Payment

BRAND_NAME = "Dr Python Solutions"
LOGO_PATH = Path(__file__).resolve().parent / "assets" / "logo.png"

INK = colors.HexColor("#0f172a")
MUTED = colors.HexColor("#64748b")
RULE = colors.HexColor("#e2e8f0")
HEAD_BG = colors.HexColor("#f1f5f9")

# Status → (stamp text, colour)
STAMPS = {
    Invoice.Status.PAID: ("PAID", colors.HexColor("#059669")),
    Invoice.Status.SENT: ("DUE", colors.HexColor("#d97706")),
    Invoice.Status.DRAFT: ("DRAFT", colors.HexColor("#64748b")),
    Invoice.Status.VOID: ("VOID", colors.HexColor("#dc2626")),
}


def money(cents, currency="usd"):
    """Integer cents → "$1,234.50" (or "1,234.50 EUR" for another currency)."""
    cents = int(cents or 0)
    sign = "-" if cents < 0 else ""
    cents = abs(cents)
    amount = f"{cents // 100:,}.{cents % 100:02d}"
    if (currency or "usd").lower() == "usd":
        return f"{sign}${amount}"
    return f"{sign}{amount} {currency.upper()}"


def amount_paid_cents(invoice):
    """A paid invoice is paid in full; otherwise the succeeded payments, capped at the total."""
    if invoice.status == Invoice.Status.PAID:
        return invoice.amount_total_cents
    paid = invoice.payments.filter(status=Payment.Status.SUCCEEDED).aggregate(s=Sum("amount_cents"))["s"] or 0
    return min(paid, invoice.amount_total_cents)


def _date(value):
    if not value:
        return "—"
    return value.strftime("%d %b %Y")


def _name(user):
    if user is None:
        return ""
    return (user.get_full_name() or "").strip() or user.username


def _seller_name(user):
    if user is None:
        return ""
    profile = getattr(user, "seller_profile", None)
    return (getattr(profile, "display_name", "") or "").strip() or _name(user)


def _lines(*parts):
    """Non-empty parts as escaped lines for a Paragraph."""
    return "<br/>".join(escape(str(p)) for p in parts if p)


def _styles():
    base = getSampleStyleSheet()
    body = ParagraphStyle("body", parent=base["Normal"], fontName="Helvetica", fontSize=9.5, leading=13, textColor=INK)
    return {
        "body": body,
        "muted": ParagraphStyle("muted", parent=body, textColor=MUTED, fontSize=8.5, leading=11),
        "label": ParagraphStyle("label", parent=body, fontName="Helvetica-Bold", fontSize=8, textColor=MUTED, leading=11),
        "brand": ParagraphStyle("brand", parent=body, fontName="Helvetica-Bold", fontSize=14, leading=17),
        "title": ParagraphStyle("title", parent=body, fontName="Helvetica-Bold", fontSize=20, leading=24, alignment=TA_RIGHT),
        "right": ParagraphStyle("right", parent=body, alignment=TA_RIGHT),
        "right_muted": ParagraphStyle("right_muted", parent=body, alignment=TA_RIGHT, textColor=MUTED, fontSize=8.5),
    }


def render_invoice_pdf(invoice):
    """The invoice as a one-or-more-page A4 PDF."""
    s = _styles()
    project = invoice.project
    client = project.client
    client_user = client.user if client else None
    seller = project.assigned_to
    currency = invoice.currency or "usd"

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
        title=f"Invoice {invoice.number}", author=BRAND_NAME,
    )
    width = doc.width
    story = []

    # ── header: logo + brand | INVOICE + number + stamp ─────────────────────
    brand = [Paragraph(BRAND_NAME, s["brand"]), Paragraph("Python development, automation and data", s["muted"])]
    logo = Image(str(LOGO_PATH), width=14 * mm, height=14 * mm) if LOGO_PATH.exists() else ""
    stamp_text, stamp_color = STAMPS.get(invoice.status, (invoice.status.upper(), MUTED))
    stamp = Table([[stamp_text]], style=TableStyle([
        ("FONT", (0, 0), (-1, -1), "Helvetica-Bold", 10),
        ("TEXTCOLOR", (0, 0), (-1, -1), stamp_color),
        ("BOX", (0, 0), (-1, -1), 1.2, stamp_color),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]), colWidths=[24 * mm], hAlign="RIGHT")
    right = [Paragraph("INVOICE", s["title"]), Paragraph(escape(invoice.number or f"#{invoice.pk}"), s["right"]), Spacer(1, 4), stamp]
    header = Table([[logo, brand, right]], colWidths=[17 * mm, width * 0.5 - 17 * mm, width * 0.5])
    header.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (2, 0), (2, 0), "RIGHT"),  # the stamp lines up under the number
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ]))
    story += [header, Spacer(1, 8 * mm)]

    # ── parties and dates ───────────────────────────────────────────────────
    bill_to = _lines(
        _name(client_user) or (client.company_name if client else ""),
        client.company_name if client and client.company_name and client.company_name != _name(client_user) else "",
        client_user.email if client_user else "",
        ", ".join(p for p in ((client.city, client.country) if client else ()) if p),
    ) or "—"
    from_seller = _lines(_seller_name(seller), f"for {BRAND_NAME}" if seller else BRAND_NAME)
    dates = [
        ["Issued", _date(invoice.issued_at)],
        ["Due", _date(invoice.due_date)],
        ["Paid", _date(invoice.paid_at)],
    ]
    dates_table = Table(
        [[Paragraph(k, s["label"]), Paragraph(v, s["right"])] for k, v in dates],
        colWidths=[18 * mm, width / 3 - 18 * mm],
        style=TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                          ("TOPPADDING", (0, 0), (-1, -1), 1), ("BOTTOMPADDING", (0, 0), (-1, -1), 1)]),
    )
    parties = Table(
        [
            [Paragraph("BILL TO", s["label"]), Paragraph("SELLER", s["label"]), Paragraph("DATES", s["label"])],
            [Paragraph(bill_to, s["body"]), Paragraph(from_seller, s["body"]), dates_table],
        ],
        colWidths=[width / 3] * 3,
    )
    parties.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (1, -1), 8),
        ("RIGHTPADDING", (2, 0), (2, -1), 0),
    ]))
    story += [parties, Spacer(1, 6 * mm)]

    # ── project ─────────────────────────────────────────────────────────────
    service = project.service.title if project.service_id and project.service else ""
    story += [
        Paragraph("PROJECT", s["label"]),
        Paragraph(_lines(f"{project.title} ({project.id})", f"Service: {service}" if service else ""), s["body"]),
        Spacer(1, 6 * mm),
    ]

    # ── items ───────────────────────────────────────────────────────────────
    rows = [[Paragraph("Description", s["label"]), Paragraph("Qty", s["label"]),
             Paragraph("Unit price", s["label"]), Paragraph("Amount", s["label"])]]
    items = list(invoice.items.all().order_by("id"))
    for item in items:
        rows.append([
            Paragraph(escape(item.description), s["body"]),
            Paragraph(str(item.quantity), s["right"]),
            Paragraph(money(item.unit_amount_cents, currency), s["right"]),
            Paragraph(money(item.amount_cents, currency), s["right"]),
        ])
    if not items:
        rows.append([Paragraph("No line items", s["muted"]), "", "", ""])
    items_table = Table(rows, colWidths=[width - 74 * mm, 14 * mm, 30 * mm, 30 * mm], repeatRows=1)
    items_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), HEAD_BG),
        ("LINEBELOW", (0, 0), (-1, -1), 0.5, RULE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story += [items_table, Spacer(1, 4 * mm)]

    # ── totals ──────────────────────────────────────────────────────────────
    total = invoice.amount_total_cents
    paid = amount_paid_cents(invoice)
    due = 0 if invoice.status == Invoice.Status.VOID else max(total - paid, 0)
    totals = Table(
        [
            [Paragraph(f"Total ({currency.upper()})", s["right_muted"]), Paragraph(money(total, currency), s["right"])],
            [Paragraph("Amount paid", s["right_muted"]), Paragraph(money(paid, currency), s["right"])],
            [Paragraph("<b>Amount due</b>", s["right"]), Paragraph(f"<b>{money(due, currency)}</b>", s["right"])],
        ],
        colWidths=[40 * mm, 34 * mm],
        hAlign="RIGHT",
    )
    totals.setStyle(TableStyle([
        ("LINEABOVE", (0, 2), (-1, 2), 0.8, INK),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (-1, 0), (-1, -1), 6),
    ]))
    story.append(totals)

    if invoice.notes:
        story += [Spacer(1, 8 * mm), Paragraph("NOTES", s["label"]),
                  Paragraph(escape(invoice.notes).replace("\n", "<br/>"), s["body"])]

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(MUTED)
        canvas.drawString(doc.leftMargin, 10 * mm, f"{BRAND_NAME} · Invoice {invoice.number}")
        canvas.drawRightString(A4[0] - doc.rightMargin, 10 * mm, f"Page {canvas.getPageNumber()}")
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()


def invoice_filename(invoice):
    return f"invoice-{invoice.number or invoice.pk}.pdf"
