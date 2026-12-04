from app.workflows.portfolio_analysis import run_portfolio_analysis


def answer_financial_request(request: str) -> dict:
    """Route the initial natural-language workflow to deterministic portfolio tools."""
    normalized = request.lower()
    if any(word in normalized for word in ("portfolio", "risk", "allocation", "performance")):
        return run_portfolio_analysis()
    return {
        "message": "I can currently summarize the demo portfolio and its risk metrics. Market search, price history, and simulations are available in their dedicated tools.",
        "available_workflows": ["portfolio analysis", "market comparison"],
    }
