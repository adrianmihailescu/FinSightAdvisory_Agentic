from app.tools import portfolio_tools


def _price_history(symbol, prices, is_demo=False, source="Yahoo Finance"):
    return {
        "symbol": symbol,
        "source": source,
        "is_demo": is_demo,
        "prices": [
            {"date": "2025-01-01", "close": prices[0]},
            {"date": "2025-01-02", "close": prices[1]},
        ],
    }


def test_portfolio_uses_provider_prices_and_builds_real_performance(monkeypatch):
    latest = {
        "AAPL": [100, 110],
        "MSFT": [200, 220],
        "NVDA": [50, 55],
        "VOO": [400, 440],
        "BND": [80, 88],
    }
    monkeypatch.setattr(portfolio_tools, "MARKET_DATA_SOURCE", "yahoo")
    monkeypatch.setattr(
        portfolio_tools,
        "histories",
        lambda symbols, source, months: {
            symbol: _price_history(symbol, latest[symbol])
            for symbol in symbols
        },
    )

    portfolio = portfolio_tools.get_portfolio()

    assert portfolio["prices_are_demo"] is False
    assert portfolio["history_is_demo"] is False
    assert portfolio["holdings"][0]["price"] == 110
    assert portfolio["holdings"][0]["change"] == 10
    assert portfolio["history_by_period"]["1Y"][-1]["value"] > portfolio["history_by_period"]["1Y"][0]["value"]
    assert all(item["return_pct"] == 10 for item in portfolio["performance"])


def test_portfolio_marks_fallback_prices_as_illustrative(monkeypatch):
    monkeypatch.setattr(portfolio_tools, "MARKET_DATA_SOURCE", "yahoo")
    monkeypatch.setattr(
        portfolio_tools,
        "histories",
        lambda symbols, source, months: {
            symbol: {
                **_price_history(symbol, [10, 11], is_demo=True, source="Demo data"),
                "source_error": "provider unavailable",
            }
            for symbol in symbols
        },
    )

    portfolio = portfolio_tools.get_portfolio()

    assert portfolio["prices_are_demo"] is True
    assert portfolio["history_is_demo"] is True
    assert portfolio["price_source"] == "Illustrative demo data"
    assert len(portfolio["source_errors"]) == 5
