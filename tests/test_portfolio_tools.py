import pytest

from app.tools import portfolio_tools


def _price_history(symbol, prices, is_demo=False, source="Alpha Vantage"):
    return {
        "symbol": symbol,
        "source": source,
        "is_demo": is_demo,
        "prices": [
            {"date": "2025-01-01", "close": prices[0]},
            {"date": "2025-01-02", "close": prices[1]},
        ],
    }


def _write_holdings(path):
    path.write_text(
        "symbol,name,quantity,average_cost\n"
        "ABC,Example Corp,2,10\n"
        "ABC,Example Corp,1,16\n"
        "XYZ,Other Corp,4,20\n",
        encoding="utf-8",
    )
    return path


def test_portfolio_uses_csv_positions_and_live_provider_prices(monkeypatch, tmp_path):
    path = _write_holdings(tmp_path / "holdings.csv")
    latest = {"ABC": [13, 14], "XYZ": [20, 22]}
    requested = {}
    monkeypatch.setattr(portfolio_tools, "PORTFOLIO_CSV_PATH", str(path))
    monkeypatch.setattr(portfolio_tools, "MARKET_DATA_SOURCE", "alpha_vantage")

    def fake_histories(symbols, source, months):
        requested.update(symbols=symbols, source=source, months=months)
        return {
            symbol: _price_history(symbol, latest[symbol])
            for symbol in symbols
        }

    monkeypatch.setattr(portfolio_tools, "histories", fake_histories)

    portfolio = portfolio_tools.get_portfolio()

    assert requested == {"symbols": ["ABC", "XYZ"], "source": "alpha_vantage", "months": 12}
    assert portfolio["total_value"] == 130
    assert portfolio["total_cost"] == 116
    assert portfolio["total_gain_loss"] == 14
    assert portfolio["holdings"][0]["quantity"] == 3
    assert portfolio["holdings"][0]["average_cost"] == 12
    assert portfolio["holdings"][0]["price"] == 14
    assert portfolio["holdings_are_demo"] is False
    assert portfolio["prices_are_demo"] is False
    assert portfolio["price_source"] == "Alpha Vantage prices"


def test_unconfigured_portfolio_is_empty_and_does_not_fetch_prices(monkeypatch):
    monkeypatch.setattr(portfolio_tools, "PORTFOLIO_CSV_PATH", None)
    monkeypatch.setattr(portfolio_tools, "get_portfolio_holdings", lambda: [])
    monkeypatch.setattr(
        portfolio_tools,
        "histories",
        lambda *args: pytest.fail("No prices should be fetched without holdings."),
    )

    portfolio = portfolio_tools.get_portfolio()

    assert portfolio["holdings"] == []
    assert portfolio["total_value"] == 0
    assert portfolio["performance"] == []
    assert portfolio["holdings_are_demo"] is False


def test_portfolio_rejects_demo_prices_instead_of_using_them(monkeypatch, tmp_path):
    path = tmp_path / "holdings.csv"
    path.write_text("symbol,quantity,average_cost\nABC,2,10\n", encoding="utf-8")
    monkeypatch.setattr(portfolio_tools, "PORTFOLIO_CSV_PATH", str(path))
    monkeypatch.setattr(portfolio_tools, "MARKET_DATA_SOURCE", "alpha_vantage")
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

    with pytest.raises(portfolio_tools.PortfolioDataError, match="provider unavailable"):
        portfolio_tools.get_portfolio()


def test_portfolio_falls_back_to_another_live_provider(monkeypatch, tmp_path):
    path = tmp_path / "holdings.csv"
    path.write_text("symbol,quantity,average_cost\nABC,2,10\n", encoding="utf-8")
    monkeypatch.setattr(portfolio_tools, "PORTFOLIO_CSV_PATH", str(path))
    monkeypatch.setattr(portfolio_tools, "MARKET_DATA_SOURCE", "alpha_vantage")
    requested_sources = []

    def fake_histories(symbols, source, months):
        requested_sources.append(source)
        if source == "alpha_vantage":
            return {
                symbol: {
                    **_price_history(symbol, [10, 11], is_demo=True, source="Demo data"),
                    "source_error": "API limit reached",
                }
                for symbol in symbols
            }
        return {
            symbol: _price_history(symbol, [12, 13], source="Yahoo Finance")
            for symbol in symbols
        }

    monkeypatch.setattr(portfolio_tools, "histories", fake_histories)

    portfolio = portfolio_tools.get_portfolio()

    assert requested_sources == ["alpha_vantage", "yahoo"]
    assert portfolio["price_source"] == "Yahoo Finance prices"
    assert portfolio["holdings"][0]["price"] == 13
    assert portfolio["prices_are_demo"] is False
    assert portfolio["source_errors"][0]["message"] == "Alpha Vantage: API limit reached"


def test_portfolio_rejects_invalid_csv_columns(monkeypatch, tmp_path):
    path = tmp_path / "holdings.csv"
    path.write_text("symbol,quantity\nABC,2\n", encoding="utf-8")
    monkeypatch.setattr(portfolio_tools, "PORTFOLIO_CSV_PATH", str(path))

    with pytest.raises(portfolio_tools.PortfolioDataError, match="average_cost"):
        portfolio_tools.get_portfolio()


def test_manual_portfolio_storage_upserts_and_deletes(monkeypatch):
    from app.database import portfolios

    monkeypatch.setattr(portfolios, "_client", None)
    monkeypatch.setattr(portfolios, "_memory_holdings", {})
    portfolios.save_portfolio_holding({
        "symbol": "aapl",
        "quantity": 2,
        "average_cost": 100,
    })
    portfolios.save_portfolio_holding({
        "symbol": "AAPL",
        "quantity": 3,
        "average_cost": 110,
    })

    assert portfolios.get_portfolio_holdings() == [{
        "symbol": "AAPL",
        "name": "AAPL",
        "quantity": 3.0,
        "average_cost": 110.0,
    }]
    portfolios.delete_portfolio_holding("aapl")
    assert portfolios.get_portfolio_holdings() == []


def test_portfolio_prices_manually_saved_positions(monkeypatch):
    monkeypatch.setattr(portfolio_tools, "PORTFOLIO_CSV_PATH", None)
    monkeypatch.setattr(portfolio_tools, "MARKET_DATA_SOURCE", "alpha_vantage")
    monkeypatch.setattr(
        portfolio_tools,
        "get_portfolio_holdings",
        lambda: [{
            "symbol": "ABC",
            "name": "ABC",
            "quantity": 3,
            "average_cost": 12,
        }],
    )
    monkeypatch.setattr(
        portfolio_tools,
        "histories",
        lambda symbols, source, months: {
            "ABC": _price_history("ABC", [13, 14]),
        },
    )

    portfolio = portfolio_tools.get_portfolio()

    assert portfolio["total_value"] == 42
    assert portfolio["total_cost"] == 36
    assert portfolio["holdings"][0]["price"] == 14
    assert portfolio["holdings_editable"] is True
