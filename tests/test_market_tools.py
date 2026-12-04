from app.tools import market_data


def test_unavailable_yahoo_provider_returns_labeled_demo_history(monkeypatch):
    import yfinance as yf

    def fail_download(*args, **kwargs):
        raise yf.exceptions.YFException("provider unavailable")

    monkeypatch.setattr(yf, "download", fail_download)
    result = market_data.history("AAPL", "yahoo", 3)
    assert result["is_demo"] is True
    assert result["source_error"] == "provider unavailable"


def test_backtest_tracks_contributions_and_ending_value(monkeypatch):
    monkeypatch.setattr(market_data, "history", lambda *args: {
        "symbol": "ABC",
        "source": "Demo data",
        "is_demo": True,
        "prices": [
            {"date": "2025-01-01", "close": 10},
            {"date": "2025-02-01", "close": 20},
            {"date": "2025-03-01", "close": 20},
        ],
    })
    result = market_data.backtest("ABC", 100, 100, 3)
    assert result["total_contributions"] == 300
    assert result["ending_value"] == 400
    assert result["gain_loss"] == 100


def test_compare_history_indexes_each_asset_to_100(monkeypatch):
    def fake_history(symbol, source, months):
        price = 10 if symbol == "AAA" else 20
        return {
            "symbol": symbol,
            "source": source,
            "is_demo": False,
            "prices": [{"date": "2025-01-01", "close": price}, {"date": "2025-02-01", "close": price * 1.1}],
        }

    monkeypatch.setattr(market_data, "history", fake_history)
    result = market_data.compare_history(["AAA", "BBB"])
    assert [asset["prices"][0]["indexed_value"] for asset in result["assets"]] == [100, 100]
    assert [asset["prices"][1]["indexed_value"] for asset in result["assets"]] == [110, 110]


def test_symbol_search_accepts_a_direct_ticker():
    result = market_data.search_symbols("TSLA")
    assert len(result) == 1
    assert result[0]["symbol"] == "TSLA"
    assert result[0]["price"] == 0


def test_quote_search_uses_prices_from_the_selected_provider(monkeypatch):
    monkeypatch.setattr(market_data, "histories", lambda symbols, source, months: {
        symbol: {
            "symbol": symbol,
            "source": "Stooq",
            "is_demo": False,
            "prices": [
                {"date": "2025-01-01", "close": 100},
                {"date": "2025-01-02", "close": 103},
            ],
        }
        for symbol in symbols
    })

    result = market_data.quote_search_results("AAPL", "stooq")

    assert result[0]["price"] == 103
    assert result[0]["change_pct"] == 3
    assert result[0]["source"] == "Stooq"
    assert result[0]["is_demo"] is False


def test_alpha_vantage_information_errors_are_preserved(monkeypatch):
    class Response:
        def raise_for_status(self):
            return None

        def json(self):
            return {"Information": "Invalid Alpha Vantage key."}

    monkeypatch.setattr(market_data, "ALPHA_VANTAGE_API_KEY", "test-key")
    monkeypatch.setattr(market_data.requests, "get", lambda *args, **kwargs: Response())

    result = market_data.history("AAPL", "alpha_vantage", 3)

    assert result["is_demo"] is True
    assert result["source_error"] == "Invalid Alpha Vantage key."
