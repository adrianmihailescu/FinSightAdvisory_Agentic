from app.config import MARKET_DATA_SOURCE
from app.services.financial_calculations import portfolio_summary
from app.tools.market_data import histories


_SAMPLE_HOLDINGS = [
    {"symbol": "AAPL", "name": "Apple", "quantity": 24, "average_cost": 172.4, "price": 191.24, "change": 0.82},
    {"symbol": "MSFT", "name": "Microsoft", "quantity": 12, "average_cost": 384.2, "price": 420.72, "change": 0.43},
    {"symbol": "NVDA", "name": "NVIDIA", "quantity": 18, "average_cost": 101.8, "price": 118.11, "change": 2.15},
    {"symbol": "VOO", "name": "Vanguard S&P 500 ETF", "quantity": 20, "average_cost": 475.5, "price": 505.13, "change": -0.18},
    {"symbol": "BND", "name": "Vanguard Total Bond Market ETF", "quantity": 32, "average_cost": 71.2, "price": 72.08, "change": 0.06},
]


def _portfolio_history(holdings: list[dict], histories_by_symbol: dict[str, dict]) -> tuple[dict, list[dict]]:
    price_series = {
        symbol: {point["date"]: point["close"] for point in histories_by_symbol[symbol]["prices"]}
        for symbol in histories_by_symbol
    }
    all_dates = sorted({day for series in price_series.values() for day in series})
    if not all_dates:
        return {"1D": [], "1M": [], "1Y": []}, []

    latest_prices = {symbol: next(iter(series.values())) for symbol, series in price_series.items()}
    values = []
    for day in all_dates:
        for symbol, series in price_series.items():
            if day in series:
                latest_prices[symbol] = series[day]
        value = sum(
            holding["quantity"] * latest_prices[holding["symbol"]]
            for holding in holdings
        )
        values.append({"date": day, "value": round(value, 2)})

    periods = {"1D": values[-2:], "1M": values[-22:], "1Y": values}
    returns = [
        {
            "period": period,
            "return_pct": round((points[-1]["value"] / points[0]["value"] - 1) * 100, 2)
            if len(points) > 1 and points[0]["value"]
            else 0,
        }
        for period, points in periods.items()
    ]
    return periods, returns


def get_portfolio() -> dict:
    holdings = [dict(holding) for holding in _SAMPLE_HOLDINGS]
    histories_by_symbol = histories(
        [holding["symbol"] for holding in holdings],
        MARKET_DATA_SOURCE,
        12,
    )

    for holding in holdings:
        asset_history = histories_by_symbol[holding["symbol"]]
        prices = asset_history["prices"]
        if prices:
            holding["price"] = prices[-1]["close"]
            if len(prices) > 1 and prices[-2]["close"]:
                holding["change"] = round(
                    (prices[-1]["close"] / prices[-2]["close"] - 1) * 100,
                    2,
                )

    summary = portfolio_summary(holdings)
    history_by_period, performance = _portfolio_history(holdings, histories_by_symbol)
    demo_symbols = [
        symbol for symbol, asset_history in histories_by_symbol.items()
        if asset_history["is_demo"]
    ]
    summary.update({
        "is_demo": True,
        "holdings_are_demo": True,
        "prices_are_demo": len(demo_symbols) == len(holdings),
        "history_is_demo": any(
            asset_history["is_demo"] for asset_history in histories_by_symbol.values()
        ),
        "price_source": (
            "Illustrative demo data"
            if len(demo_symbols) == len(holdings)
            else f"{MARKET_DATA_SOURCE.replace('_', ' ').title()} prices"
            + (" with demo fallback" if demo_symbols else "")
        ),
        "source_errors": [
            {"symbol": symbol, "message": histories_by_symbol[symbol].get("source_error")}
            for symbol in demo_symbols
        ],
        "price_as_of": max(
            (
                asset_history["prices"][-1]["date"]
                for asset_history in histories_by_symbol.values()
                if asset_history["prices"]
            ),
            default=None,
        ),
        "history_by_period": history_by_period,
        "performance": performance,
    })
    return summary


def get_demo_portfolio() -> dict:
    return get_portfolio()
