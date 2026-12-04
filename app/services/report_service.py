import csv
import io

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


def portfolio_csv(portfolio: dict) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Symbol", "Name", "Quantity", "Price", "Value", "Cost basis", "Gain/loss", "Weight (%)"])
    for item in portfolio["holdings"]:
        writer.writerow([item["symbol"], item["name"], item["quantity"], item["price"], item["value"], item["cost_basis"], item["gain_loss"], item["weight"]])
    return output.getvalue()


def portfolio_pdf(portfolio: dict) -> bytes:
    output = io.BytesIO()
    pdf = canvas.Canvas(output, pagesize=letter)
    pdf.setTitle("FinSight portfolio report")
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(48, 744, "FinSight Portfolio Report")
    pdf.setFont("Helvetica", 10)
    pdf.drawString(48, 720, f"Total value: ${portfolio['total_value']:,.2f}")
    pdf.drawString(48, 704, f"Unrealized gain/loss: ${portfolio['total_gain_loss']:,.2f} ({portfolio['total_return_pct']:.2f}%)")
    y = 666
    pdf.setFont("Helvetica-Bold", 9)
    pdf.drawString(48, y, "Symbol")
    pdf.drawString(120, y, "Shares")
    pdf.drawString(180, y, "Price")
    pdf.drawString(255, y, "Value")
    pdf.drawString(340, y, "Gain/loss")
    pdf.drawString(445, y, "Weight")
    pdf.setFont("Helvetica", 9)
    for item in portfolio["holdings"]:
        y -= 18
        pdf.drawString(48, y, item["symbol"])
        pdf.drawString(120, y, str(item["quantity"]))
        pdf.drawString(180, y, f"${item['price']:,.2f}")
        pdf.drawString(255, y, f"${item['value']:,.2f}")
        pdf.drawString(340, y, f"${item['gain_loss']:,.2f}")
        pdf.drawString(445, y, f"{item['weight']:.1f}%")
    pdf.setFont("Helvetica-Oblique", 8)
    pdf.drawString(48, 48, "Illustrative demo portfolio. For informational and educational use only; not investment advice.")
    pdf.save()
    return output.getvalue()
