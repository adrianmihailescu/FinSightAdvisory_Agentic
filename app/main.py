from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response

from app.agents.supervisor import answer_financial_request
from app.api.schemas import BacktestRequest, ChatRequest, SimulationRequest, WatchlistUpdate
from app.database.watchlists import get_watchlist, update_watchlist
from app.tools.market_data import backtest, compare_history, history, quote_search_results, fred_series
from app.tools.portfolio_tools import get_portfolio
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


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "finsight-api"}


@app.get("/api/portfolio")
def portfolio() -> dict:
    return get_portfolio()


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
    return PlainTextResponse(portfolio_csv(get_portfolio()), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=portfolio-report.csv"})


@app.get("/api/reports/portfolio.pdf")
def portfolio_report_pdf() -> Response:
    return Response(portfolio_pdf(get_portfolio()), media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=portfolio-report.pdf"})


@app.post("/api/chat")
def chat(payload: ChatRequest) -> dict:
    return answer_financial_request(payload.message)
