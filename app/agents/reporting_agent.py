from app.services.report_service import portfolio_csv, portfolio_pdf


def create_report(portfolio: dict, format: str) -> str | bytes:
    if format == "csv":
        return portfolio_csv(portfolio)
    if format == "pdf":
        return portfolio_pdf(portfolio)
    raise ValueError("Unsupported report format.")
