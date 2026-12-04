import csv
import io
import re
from datetime import date, timedelta

import requests

from app.config import ALPHA_VANTAGE_API_KEY, FRED_API_KEY

SYMBOLS = [
    {"symbol": "AAPL", "name": "Apple Inc.", "type": "Stock", "price": 191.24, "change_pct": 0.82},
    {"symbol": "MSFT", "name": "Microsoft Corp.", "type": "Stock", "price": 420.72, "change_pct": 0.43},
    {"symbol": "NVDA", "name": "NVIDIA Corp.", "type": "Stock", "price": 118.11, "change_pct": 2.15},
    {"symbol": "AMZN", "name": "Amazon.com Inc.", "type": "Stock", "price": 186.49, "change_pct": -0.37},
    {"symbol": "GOOGL", "name": "Alphabet Inc.", "type": "Stock", "price": 174.63, "change_pct": 0.21},
    {"symbol": "VOO", "name": "Vanguard S&P 500 ETF", "type": "ETF", "price": 505.13, "change_pct": -0.18},
    {"symbol": "QQQ", "name": "Invesco QQQ Trust", "type": "ETF", "price": 479.08, "change_pct": 0.54},
    {"symbol": "BND", "name": "Vanguard Total Bond Market ETF", "type": "ETF", "price": 72.08, "change_pct": 0.06},
]


def search_symbols(query: str) -> list[dict]:
    term = query.strip().lower()
    matches = [item for item in SYMBOLS if term in item["symbol"].lower() or term in item["name"].lower()] if term else SYMBOLS
    if matches or not term:
        return matches
    custom_symbol = query.strip().upper()
    if re.fullmatch(r"[A-Z][A-Z0-9.\-^]{0,14}", custom_symbol):
        return [{"symbol": custom_symbol, "name": "Custom market symbol", "type": "Asset", "price": 0, "change_pct": 0}]
    return []


def demo_history(symbol: str, months: int = 12) -> dict:
    listing = next((item for item in SYMBOLS if item["symbol"] == symbol.upper()), SYMBOLS[0])
    start = date.today().replace(day=1) - timedelta(days=months * 30)
    base = listing["price"] * 0.84
    points = []
    for index in range(months * 4 + 1):
        day = start + timedelta(days=index * 7)
        drift = index / (months * 4 + 1) * 0.16
        wobble = ((index * 17) % 13 - 6) / 100
        price = base * (1 + drift + wobble)
        points.append({"date": day.isoformat(), "close": round(price, 2)})
    points[-1]["close"] = listing["price"]
    return {"symbol": symbol.upper(), "source": "Demo data", "is_demo": True, "prices": points}


def history(symbol: str, source: str = "yahoo", months: int = 12) -> dict:
    try:
        if source == "alpha_vantage":
            if not ALPHA_VANTAGE_API_KEY:
                raise ValueError("Alpha Vantage requires ALPHA_VANTAGE_API_KEY.")
            response = requests.get(
                "https://www.alphavantage.co/query",
                params={"function": "TIME_SERIES_DAILY", "symbol": symbol.upper(), "outputsize": "compact", "apikey": ALPHA_VANTAGE_API_KEY},
                timeout=12,
            )
            response.raise_for_status()
            payload = response.json()
            series = payload.get("Time Series (Daily)")
            if not series:
                raise ValueError(
                    payload.get("Note")
                    or payload.get("Error Message")
                    or payload.get("Information")
                    or "No Alpha Vantage price series returned."
                )
            rows = sorted(series.items())[-months * 22:]
            return {"symbol": symbol.upper(), "source": "Alpha Vantage", "is_demo": False, "prices": [{"date": day, "close": float(values["4. close"])} for day, values in rows]}

        if source == "stooq":
            response = requests.get(
                "https://stooq.com/q/d/l/",
                params={"s": f"{symbol.lower()}.us", "i": "d"},
                timeout=12,
            )
            response.raise_for_status()
            rows = list(csv.DictReader(io.StringIO(response.text)))
            if not rows or "Close" not in rows[0]:
                raise ValueError("Stooq returned no historical prices for this symbol.")
            return {"symbol": symbol.upper(), "source": "Stooq", "is_demo": False, "prices": [{"date": row["Date"], "close": float(row["Close"])} for row in rows[-months * 22:]]}

        if source == "yahoo":
            import yfinance as yf

            try:
                frame = yf.download(symbol.upper(), period=f"{months}mo", interval="1d", progress=False, auto_adjust=True, threads=False)
            except yf.exceptions.YFException as error:
                result = demo_history(symbol, months)
                result["source_error"] = str(error)
                return result
            if frame.empty:
                raise ValueError("Yahoo Finance returned no historical prices for this symbol.")
            close = frame["Close"]
            if getattr(close, "ndim", 1) == 2:
                close = close.iloc[:, 0]
            return {"symbol": symbol.upper(), "source": "Yahoo Finance", "is_demo": False, "prices": [{"date": index.strftime("%Y-%m-%d"), "close": round(float(value), 4)} for index, value in close.dropna().items()]}

        raise ValueError("Choose Yahoo Finance, Stooq, or Alpha Vantage.")
    except (requests.RequestException, ValueError, ImportError, KeyError) as error:
        result = demo_history(symbol, months)
        result["source_error"] = str(error)
        return result


def histories(symbols: list[str], source: str = "yahoo", months: int = 12) -> dict[str, dict]:
    normalized_symbols = list(dict.fromkeys(symbol.upper().strip() for symbol in symbols if symbol.strip()))
    if source != "yahoo" or len(normalized_symbols) < 2:
        return {symbol: history(symbol, source, months) for symbol in normalized_symbols}

    import yfinance as yf

    try:
        frame = yf.download(
            tickers=" ".join(normalized_symbols),
            period=f"{months}mo",
            interval="1d",
            progress=False,
            auto_adjust=True,
            threads=True,
            group_by="ticker",
        )
    except yf.exceptions.YFException as error:
        return {
            symbol: {**demo_history(symbol, months), "source_error": str(error)}
            for symbol in normalized_symbols
        }

    if frame.empty:
        return {
            symbol: {**demo_history(symbol, months), "source_error": "Yahoo Finance returned no historical prices."}
            for symbol in normalized_symbols
        }

    results = {}
    for symbol in normalized_symbols:
        try:
            close = frame[symbol]["Close"] if symbol in frame.columns.get_level_values(0) else frame["Close"][symbol]
            prices = [
                {"date": index.strftime("%Y-%m-%d"), "close": round(float(value), 4)}
                for index, value in close.dropna().items()
            ]
        except (KeyError, AttributeError, TypeError):
            prices = []
        results[symbol] = (
            {"symbol": symbol, "source": "Yahoo Finance", "is_demo": False, "prices": prices}
            if prices
            else {**demo_history(symbol, months), "source_error": f"Yahoo Finance returned no prices for {symbol}."}
        )
    return results


def quote_search_results(query: str, source: str = "yahoo") -> list[dict]:
    matches = search_symbols(query)
    if not matches:
        return []
    price_histories = histories([item["symbol"] for item in matches], source, 1)
    results = []
    for item in matches:
        market_history = price_histories[item["symbol"]]
        prices = market_history["prices"]
        latest = prices[-1]["close"] if prices else None
        previous = prices[-2]["close"] if len(prices) > 1 else latest
        results.append({
            **item,
            "price": latest,
            "change_pct": round((latest / previous - 1) * 100, 2) if latest is not None and previous else 0,
            "source": market_history["source"],
            "is_demo": market_history["is_demo"],
            "source_error": market_history.get("source_error"),
        })
    return results


def fred_series(series_id: str) -> dict:
    if not FRED_API_KEY:
        raise ValueError("FRED requires FRED_API_KEY.")
    response = requests.get(
        "https://api.stlouisfed.org/fred/series/observations",
        params={"series_id": series_id, "api_key": FRED_API_KEY, "file_type": "json", "sort_order": "desc", "limit": 120},
        timeout=12,
    )
    response.raise_for_status()
    observations = response.json().get("observations", [])
    return {
        "series_id": series_id,
        "source": "FRED",
        "observations": [{"date": row["date"], "value": None if row["value"] == "." else float(row["value"])} for row in reversed(observations)],
    }


def backtest(symbol: str, initial: float, monthly_contribution: float, months: int, source: str = "yahoo") -> dict:
    if initial < 0 or monthly_contribution < 0:
        raise ValueError("Investment amounts must be zero or greater.")
    if not 3 <= months <= 60:
        raise ValueError("Backtest period must be between 3 and 60 months.")
    market_history = history(symbol, source, months)
    prices = market_history["prices"]
    if len(prices) < 2:
        raise ValueError("There is not enough historical price data to run a backtest.")

    shares = initial / prices[0]["close"] if initial else 0
    invested = initial
    previous_month = prices[0]["date"][:7]
    series = [{"date": prices[0]["date"], "value": round(shares * prices[0]["close"], 2), "invested": round(invested, 2)}]
    for point in prices[1:]:
        current_month = point["date"][:7]
        if current_month != previous_month:
            shares += monthly_contribution / point["close"]
            invested += monthly_contribution
            previous_month = current_month
        series.append({"date": point["date"], "value": round(shares * point["close"], 2), "invested": round(invested, 2)})

    ending_value = shares * prices[-1]["close"]
    return {
        "symbol": symbol.upper(),
        "source": market_history["source"],
        "is_demo": market_history["is_demo"],
        "source_error": market_history.get("source_error"),
        "ending_value": round(ending_value, 2),
        "total_contributions": round(invested, 2),
        "gain_loss": round(ending_value - invested, 2),
        "return_pct": round((ending_value / invested - 1) * 100, 2) if invested else 0,
        "series": series,
    }


def compare_history(symbols: list[str], source: str = "yahoo", months: int = 12) -> dict:
    normalized_symbols = list(dict.fromkeys(symbol.strip().upper() for symbol in symbols if symbol.strip()))
    if not 2 <= len(normalized_symbols) <= 5:
        raise ValueError("Compare between two and five symbols.")
    histories = [history(symbol, source, months) for symbol in normalized_symbols]
    normalized = []
    for asset in histories:
        prices = asset["prices"]
        if not prices:
            continue
        initial_price = prices[0]["close"]
        normalized.append({
            "symbol": asset["symbol"],
            "source": asset["source"],
            "is_demo": asset["is_demo"],
            "source_error": asset.get("source_error"),
            "prices": [{"date": row["date"], "indexed_value": round(row["close"] / initial_price * 100, 2)} for row in prices],
        })
    return {"source": source, "assets": normalized}
