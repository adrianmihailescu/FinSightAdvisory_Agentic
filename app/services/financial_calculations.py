import math
import statistics


def portfolio_summary(holdings: list[dict]) -> dict:
    total_value = sum(item["quantity"] * item["price"] for item in holdings)
    total_cost = sum(item["quantity"] * item["average_cost"] for item in holdings)
    total_gain = total_value - total_cost
    normalized = []
    for item in holdings:
        value = item["quantity"] * item["price"]
        cost = item["quantity"] * item["average_cost"]
        normalized.append({
            **item,
            "value": round(value, 2),
            "cost_basis": round(cost, 2),
            "gain_loss": round(value - cost, 2),
            "weight": round(value / total_value * 100, 2) if total_value else 0,
        })
    return {
        "currency": "USD",
        "total_value": round(total_value, 2),
        "total_cost": round(total_cost, 2),
        "total_gain_loss": round(total_gain, 2),
        "total_return_pct": round(total_gain / total_cost * 100, 2) if total_cost else 0,
        "daily_change": round(sum(item["quantity"] * item["price"] * item["change"] / 100 for item in holdings), 2),
        "holdings": normalized,
        "allocation": [{"symbol": item["symbol"], "name": item["name"], "value": item["value"], "weight": item["weight"]} for item in normalized],
        "performance": [
            {"period": "1D", "return_pct": 0.64},
            {"period": "1M", "return_pct": 2.18},
            {"period": "1Y", "return_pct": 14.72},
        ],
    }


def risk_metrics(returns: list[float]) -> dict:
    if len(returns) < 2:
        raise ValueError("At least two return observations are required.")
    daily_volatility = statistics.stdev(returns)
    average_daily_return = statistics.mean(returns)
    annualized_volatility = daily_volatility * math.sqrt(252)
    annualized_return = (1 + average_daily_return) ** 252 - 1
    sharpe = (annualized_return - 0.04) / annualized_volatility if annualized_volatility else 0
    value = peak = 1.0
    max_drawdown = 0.0
    for daily_return in returns:
        value *= 1 + daily_return
        peak = max(peak, value)
        max_drawdown = max(max_drawdown, (peak - value) / peak)
    return {
        "annualized_volatility_pct": round(annualized_volatility * 100, 2),
        "daily_standard_deviation_pct": round(daily_volatility * 100, 2),
        "sharpe_ratio": round(sharpe, 2),
        "maximum_drawdown_pct": round(max_drawdown * 100, 2),
        "observation_count": len(returns),
    }
