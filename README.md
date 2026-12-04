# FinSight AI

A full-stack investment research starter: React + TypeScript frontend, FastAPI backend, and MongoDB-backed watchlists. It includes a portfolio dashboard, market explorer, risk metrics, an investment simulator, and downloadable reports.

> **Not investment advice.** Prices and portfolio holdings shown without configured data sources are illustrative demo data. This project is an educational starter, not a trading system.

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

The Market Explorer offers Yahoo Finance, Stooq, and Alpha Vantage historical-price sources. Yahoo Finance and Stooq are optional public/community endpoints; Alpha Vantage requires `ALPHA_VANTAGE_API_KEY`. If a source is unavailable or unconfigured, the API reports the issue and serves clearly labeled illustrative history so the UI remains usable. FRED is exposed for economic series through `/api/market/economic/{series_id}` and requires `FRED_API_KEY`.

Set credentials in `.env`;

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
