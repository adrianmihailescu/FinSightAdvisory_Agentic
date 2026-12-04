import csv
import io
import math
import re
from pathlib import Path

from app.config import ALPHA_VANTAGE_API_KEY, MARKET_DATA_SOURCE, PORTFOLIO_CSV_PATH
from app.database.portfolios import get_portfolio_holdings
from app.services.financial_calculations import portfolio_summary
from app.tools.market_data import histories


class PortfolioDataError(ValueError):
    pass


def _source_name(source: str) -> str:
    return {
        "alpha_vantage": "Alpha Vantage",
        "stooq": "Stooq",
        "yahoo": "Yahoo Finance",
    }.get(source, source.replace("_", " ").title())


def _live_histories(symbols: list[str]) -> tuple[dict[str, dict], str, list[dict]]:
    sources = [MARKET_DATA_SOURCE, "yahoo", "stooq"]
    if ALPHA_VANTAGE_API_KEY or MARKET_DATA_SOURCE == "alpha_vantage":
        sources.append("alpha_vantage")
    sources = list(dict.fromkeys(sources))
    failures: list[dict] = []

    for source in sources:
        histories_by_symbol = histories(symbols, source, 12)
        unavailable = [
            symbol for symbol in symbols
            if symbol not in histories_by_symbol
            or histories_by_symbol[symbol].get("is_demo")
            or not histories_by_symbol[symbol].get("prices")
        ]
        if not unavailable:
            return histories_by_symbol, source, failures

        for symbol in unavailable:
            asset_history = histories_by_symbol.get(symbol, {})
            message = asset_history.get("source_error", "No live prices returned.")
            message = re.sub(r"(?i)(apikey=)[^&\s]+", r"\1[redacted]", message)
            failures.append({
                "symbol": symbol,
                "message": f"{_source_name(source)}: {message}",
            })

    details = "; ".join(f"{item['symbol']}: {item['message']}" for item in failures)
    raise PortfolioDataError(f"No configured provider returned live portfolio prices. {details}")


def _read_holdings() -> list[dict]:
    if not PORTFOLIO_CSV_PATH:
        return get_portfolio_holdings()

    path = Path(PORTFOLIO_CSV_PATH).expanduser()
    try:
        content = path.read_text(encoding="utf-8-sig")
    except PortfolioDataError:
        raise
    except (OSError, UnicodeError) as error:
        raise PortfolioDataError(f"Could not read portfolio CSV {path.name}: {error}") from error
    return parse_portfolio_csv(content, path.name)


def parse_portfolio_csv(content: str, filename: str = "portfolio.csv") -> list[dict]:
    try:
        reader = csv.DictReader(io.StringIO(content, newline=""))
        headers = {
            header.strip().lower().replace(" ", "_"): header
            for header in (reader.fieldnames or [])
            if header and header.strip()
        }
        if "average_cost" not in headers:
            for alias in ("avg_cost", "average_price", "avg_price"):
                if alias in headers:
                    headers["average_cost"] = headers[alias]
                    break
        missing = {"symbol", "quantity", "average_cost"} - headers.keys()
        if missing:
            raise PortfolioDataError(
                f"{filename} is missing required columns: {', '.join(sorted(missing))}."
            )

        holdings_by_symbol: dict[str, dict] = {}
        for row_number, row in enumerate(reader, start=2):
            if None in row:
                raise PortfolioDataError(f"{filename}, row {row_number}: too many columns.")
            if not any((value or "").strip() for value in row.values()):
                continue
            symbol = (row.get(headers["symbol"]) or "").strip().upper()
            if not re.fullmatch(r"[A-Z0-9.^-]{1,15}", symbol):
                raise PortfolioDataError(f"{filename}, row {row_number}: invalid symbol.")
            try:
                quantity = float((row.get(headers["quantity"]) or "").replace(",", "").strip())
                average_cost = float((row.get(headers["average_cost"]) or "").replace("$", "").replace(",", "").strip())
            except ValueError as error:
                raise PortfolioDataError(
                    f"{filename}, row {row_number}: quantity and average_cost must be numbers."
                ) from error
            if not math.isfinite(quantity) or quantity <= 0:
                raise PortfolioDataError(f"{filename}, row {row_number}: quantity must be positive.")
            if not math.isfinite(average_cost) or average_cost <= 0:
                raise PortfolioDataError(f"{filename}, row {row_number}: average_cost must be positive.")

            name = (row.get(headers.get("name", "")) or "").strip() or symbol
            existing = holdings_by_symbol.get(symbol)
            if existing:
                combined_quantity = existing["quantity"] + quantity
                existing["average_cost"] = (
                    existing["quantity"] * existing["average_cost"] + quantity * average_cost
                ) / combined_quantity
                existing["quantity"] = combined_quantity
            else:
                holdings_by_symbol[symbol] = {
                    "symbol": symbol,
                    "name": name,
                    "quantity": quantity,
                    "average_cost": average_cost,
                    "change": 0,
                }
        return list(holdings_by_symbol.values())
    except csv.Error as error:
        raise PortfolioDataError(f"{filename} is not a valid CSV file.") from error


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
    holdings = _read_holdings()
    if not holdings:
        summary = portfolio_summary([])
        summary.update({
            "holdings_editable": not bool(PORTFOLIO_CSV_PATH),
            "is_demo": False,
            "holdings_are_demo": False,
            "prices_are_demo": False,
            "history_is_demo": False,
            "price_source": MARKET_DATA_SOURCE.replace("_", " ").title(),
            "source_errors": [],
            "price_as_of": None,
            "history_by_period": {"1D": [], "1M": [], "1Y": []},
            "performance": [],
        })
        return summary

    symbols = [holding["symbol"] for holding in holdings]
    histories_by_symbol, used_source, source_errors = _live_histories(symbols)

    for holding in holdings:
        asset_history = histories_by_symbol[holding["symbol"]]
        prices = asset_history["prices"]
        holding["price"] = prices[-1]["close"]
        if len(prices) > 1 and prices[-2]["close"]:
            holding["change"] = round(
                (prices[-1]["close"] / prices[-2]["close"] - 1) * 100,
                2,
            )

    summary = portfolio_summary(holdings)
    history_by_period, performance = _portfolio_history(holdings, histories_by_symbol)
    summary.update({
        "holdings_editable": not bool(PORTFOLIO_CSV_PATH),
        "is_demo": False,
        "holdings_are_demo": False,
        "prices_are_demo": False,
        "history_is_demo": False,
        "price_source": f"{_source_name(used_source)} prices",
        "source_errors": source_errors,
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
