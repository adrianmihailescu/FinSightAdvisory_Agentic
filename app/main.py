import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response

from app.agents.supervisor import answer_financial_request
from app.api.schemas import BacktestRequest, ChatRequest, PortfolioHoldingInput, SimulationRequest, WatchlistUpdate
from app.config import PORTFOLIO_CSV_PATH
from app.database.portfolios import delete_portfolio_holding, save_portfolio_holding
from app.database.watchlists import get_watchlist, update_watchlist
from app.tools.market_data import backtest, compare_history, history, quote_search_results, fred_series
from app.tools.portfolio_tools import PortfolioDataError, get_portfolio, parse_portfolio_csv
from app.tools.risk_tools import analyze_portfolio_risk
from app.tools.simulation_tools import simulate_investment
from app.services.report_service import portfolio_csv, portfolio_pdf
from pymongo.errors import PyMongoError

app = FastAPI(title="FinSight API", version="0.1.0", description="Portfolio research and financial analytics API.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_PORTFOLIO_CSV_BYTES = 1_000_000


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "finsight-api"}


@app.get("/api/portfolio")
def portfolio() -> dict:
    try:
        return get_portfolio()
    except PortfolioDataError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail=f"Portfolio storage unavailable: {error}") from error


@app.post("/api/portfolio/holdings")
def add_portfolio_holding(payload: PortfolioHoldingInput) -> dict:
    if PORTFOLIO_CSV_PATH:
        raise HTTPException(status_code=409, detail="Portfolio is read-only while PORTFOLIO_CSV_PATH is configured.")
    try:
        return save_portfolio_holding(payload.model_dump())
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail=f"Portfolio storage unavailable: {error}") from error


@app.delete("/api/portfolio/holdings/{symbol}")
def remove_portfolio_holding(symbol: str) -> dict:
    if PORTFOLIO_CSV_PATH:
        raise HTTPException(status_code=409, detail="Portfolio is read-only while PORTFOLIO_CSV_PATH is configured.")
    try:
        delete_portfolio_holding(symbol)
        return {"symbol": symbol.upper(), "deleted": True}
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail=f"Portfolio storage unavailable: {error}") from error


@app.post("/api/portfolio/import-csv")
async def import_portfolio_csv(file: UploadFile = File(...)) -> dict:
    if not PORTFOLIO_CSV_PATH:
        raise HTTPException(
            status_code=409,
            detail="Set PORTFOLIO_CSV_PATH in the backend .env before importing a CSV.",
        )

    filename = Path(file.filename or "").name
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=415, detail="Choose a .csv file.")

    content = await file.read(MAX_PORTFOLIO_CSV_BYTES + 1)
    if len(content) > MAX_PORTFOLIO_CSV_BYTES:
        raise HTTPException(status_code=413, detail="CSV files must be 1 MB or smaller.")
    try:
        holdings = parse_portfolio_csv(content.decode("utf-8-sig"), filename)
    except UnicodeDecodeError as error:
        raise HTTPException(status_code=422, detail="The CSV must use UTF-8 encoding.") from error
    except PortfolioDataError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    if not holdings:
        raise HTTPException(status_code=422, detail="The CSV must contain at least one valid holding.")

    target = Path(PORTFOLIO_CSV_PATH).expanduser()
    try:
        unchanged = (
            target.is_file()
            and target.stat().st_size == len(content)
            and target.read_bytes() == content
        )
    except OSError as error:
        reason = error.strerror or type(error).__name__
        raise HTTPException(
            status_code=500,
            detail=f"Could not inspect the configured portfolio CSV: {reason}.",
        ) from error
    if unchanged:
        return {"imported_holdings": len(holdings), "unchanged": True}

    temporary_path: Path | None = None
    save_stage = "write the temporary CSV"
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            prefix=f".{target.name}.",
            suffix=".tmp",
            dir=target.parent,
            delete=False,
        ) as temporary_file:
            temporary_path = Path(temporary_file.name)
            temporary_file.write(content)
            temporary_file.flush()
            os.fsync(temporary_file.fileno())
        save_stage = "replace the configured portfolio CSV"
        os.replace(temporary_path, target)
        temporary_path = None
    except OSError as error:
        reason = error.strerror or type(error).__name__
        raise HTTPException(
            status_code=500,
            detail=f"Could not {save_stage}: {reason}. Check backend write access and close any app using the CSV.",
        ) from error
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)

    return {"imported_holdings": len(holdings), "unchanged": False}


def _portfolio_for_report() -> dict:
    try:
        return get_portfolio()
    except PortfolioDataError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail=f"Portfolio storage unavailable: {error}") from error


@app.get("/api/analytics")
def analytics() -> dict:
    return analyze_portfolio_risk()


@app.get("/api/market/search")
def market_search(
    q: str = Query(default="", max_length=80),
    source: str = "yahoo",
) -> list[dict]:
    return quote_search_results(q, source)


@app.get("/api/market/{symbol}/history")
def market_history(symbol: str, source: str = "yahoo", months: int = Query(default=12, ge=1, le=60)) -> dict:
    return history(symbol, source, months)


@app.get("/api/market/compare")
def market_compare(
    symbols: str = Query(..., description="Comma-separated symbols, up to five."),
    source: str = "yahoo",
    months: int = Query(default=12, ge=1, le=60),
) -> dict:
    try:
        return compare_history(symbols.split(","), source, months)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.get("/api/market/economic/{series_id}")
def economic_series(series_id: str) -> dict:
    try:
        return fred_series(series_id)
    except ValueError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


@app.get("/api/watchlist")
def watchlist() -> dict:
    try:
        return {"symbols": get_watchlist()}
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail=f"MongoDB watchlist unavailable: {error}") from error


@app.put("/api/watchlist")
def save_watchlist(payload: WatchlistUpdate) -> dict:
    try:
        return {"symbols": update_watchlist(payload.symbols)}
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail=f"MongoDB watchlist unavailable: {error}") from error


@app.post("/api/simulate")
def simulation(payload: SimulationRequest) -> dict:
    try:
        return simulate_investment(payload.initial, payload.monthly_contribution, payload.annual_return, payload.years)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.post("/api/backtest")
def historical_backtest(payload: BacktestRequest) -> dict:
    try:
        return backtest(payload.symbol, payload.initial, payload.monthly_contribution, payload.months, payload.source)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@app.get("/api/reports/portfolio.csv", response_class=PlainTextResponse)
def portfolio_report_csv() -> PlainTextResponse:
    return PlainTextResponse(portfolio_csv(_portfolio_for_report()), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=portfolio-report.csv"})


@app.get("/api/reports/portfolio.pdf")
def portfolio_report_pdf() -> Response:
    return Response(portfolio_pdf(_portfolio_for_report()), media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=portfolio-report.pdf"})


@app.post("/api/chat")
def chat(payload: ChatRequest) -> dict:
    return answer_financial_request(payload.message)
