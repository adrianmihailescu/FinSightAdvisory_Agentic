from app.services.financial_calculations import portfolio_summary


def get_demo_portfolio() -> dict:
    holdings = [
        {"symbol": "AAPL", "name": "Apple", "quantity": 24, "average_cost": 172.4, "price": 191.24, "change": 0.82},
        {"symbol": "MSFT", "name": "Microsoft", "quantity": 12, "average_cost": 384.2, "price": 420.72, "change": 0.43},
        {"symbol": "NVDA", "name": "NVIDIA", "quantity": 18, "average_cost": 101.8, "price": 118.11, "change": 2.15},
        {"symbol": "VOO", "name": "Vanguard S&P 500 ETF", "quantity": 20, "average_cost": 475.5, "price": 505.13, "change": -0.18},
        {"symbol": "BND", "name": "Vanguard Total Bond Market ETF", "quantity": 32, "average_cost": 71.2, "price": 72.08, "change": 0.06},
    ]
    summary = portfolio_summary(holdings)
    history_factors = {
        "1D": ("Mon", "Tue", "Wed", "Thu", "Fri", "Today", 0.64),
        "1M": ("Wk 1", "Wk 2", "Wk 3", "Wk 4", "Today", 2.18),
        "1Y": ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", 14.72),
    }
    summary["history_by_period"] = {
        period: [
            {"date": label, "value": round(summary["total_value"] * (1 + return_pct / 100 * (index / (len(labels) - 1))) / (1 + return_pct / 100), 2)}
            for index, label in enumerate(labels)
        ]
        for period, (*labels, return_pct) in history_factors.items()
    }
    summary["is_demo"] = True
    return summary
