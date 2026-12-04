from app.services.financial_calculations import risk_metrics


def analyze_portfolio_risk(returns: list[float] | None = None) -> dict:
    metrics = risk_metrics(returns or [0.004, -0.008, 0.012, 0.003, -0.002, 0.007, -0.004, 0.009, 0.002, -0.006, 0.011, 0.003])
    metrics["correlations"] = [
        {"asset_a": "AAPL", "asset_b": "MSFT", "correlation": 0.78},
        {"asset_a": "AAPL", "asset_b": "VOO", "correlation": 0.84},
        {"asset_a": "MSFT", "asset_b": "VOO", "correlation": 0.81},
        {"asset_a": "NVDA", "asset_b": "AAPL", "correlation": 0.62},
    ]
    return metrics
