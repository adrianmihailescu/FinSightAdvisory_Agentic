# FinSight AI

A full-stack investment research starter: React + TypeScript frontend, FastAPI backend, and MongoDB-backed watchlists. It includes a portfolio dashboard, market explorer, risk metrics, an investment simulator, and downloadable reports.

> **Not investment advice.** The included holdings, share counts, cost basis, and risk metrics are examples. Prices use the configured source (Yahoo Finance by default), with illustrative fallback data clearly labeled when a provider is unavailable. This project is an educational starter, not a trading system.

## Run locally

### Backend

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`; interactive docs are at `/docs`.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server proxies `/api` requests to FastAPI. Set `VITE_API_URL` only when the API is hosted elsewhere.

### MongoDB

Run `docker compose up -d mongo` to persist watchlists in MongoDB. Without `MONGODB_URI`, watchlists use an in-memory development store and are lost when the API restarts.

## Market data sources

The default `MARKET_DATA_SOURCE=yahoo` connects dashboard valuations, portfolio history, search quotes, and the Market Explorer to Yahoo Finance through the community `yfinance` library; no API key is required. Set `MARKET_DATA_SOURCE=stooq` or `MARKET_DATA_SOURCE=alpha_vantage` to use another price source. Alpha Vantage requires `ALPHA_VANTAGE_API_KEY`; Yahoo Finance and Stooq may delay, change, or limit access. If a provider is unavailable, the UI labels any illustrative fallback. FRED is for macroeconomic series (not stock quotes), exposed through `/api/market/economic/{series_id}` and requires `FRED_API_KEY`.

The starter portfolio still uses example holdings, share counts, and cost basis. Provider prices update their displayed valuation, but do not represent your actual account or investment return. Add your own holdings before relying on portfolio totals.

Set credentials in `.env`; never commit real keys.

## Included features

- Portfolio value, unrealized P/L, allocation, and daily/monthly/yearly return views.
- Searchable symbol list, historical price chart, normalized asset comparisons, source selection, and MongoDB watchlists.
- Annualized volatility, standard deviation, Sharpe ratio, correlation, and maximum drawdown.
- Recurring-contribution compound-growth scenarios, historical contribution backtests, and downloadable portfolio CSV/PDF reports.
- A small supervisor/workflow scaffold demonstrating how market, portfolio, risk, simulation, and reporting agents can compose deterministic tools. It does not call an LLM or make autonomous investment decisions.

## Project layout

```text
app/
  agents/       supervisor and domain agent boundaries
  api/          HTTP routes and request/response schemas
  database/     MongoDB connection and watchlist repository
  services/     financial calculations and report generation
  tools/        market-source adapters and portfolio/risk/simulation tools
  workflows/    portfolio-analysis and market-comparison orchestration
frontend/       Vite, React, TypeScript, and Recharts
tests/          focused backend calculation and API tests
```

## Validate

```powershell
pytest
cd frontend
npm run build
```
