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

Run `docker compose up -d mongo` to persist watchlists and manually entered portfolio holdings in MongoDB. Without `MONGODB_URI`, both use in-memory development stores and are lost when the API restarts.

## Market data sources

Portfolio prices use `MARKET_DATA_SOURCE`. If it is unset, the app selects Alpha Vantage when `ALPHA_VANTAGE_API_KEY` is configured, otherwise Yahoo Finance through `yfinance`. You can explicitly set it to `yahoo`, `stooq`, or `alpha_vantage`. FRED is for macroeconomic series (not stock quotes), exposed through `/api/market/economic/{series_id}` and requires `FRED_API_KEY`. Market providers supply prices, not your personal share quantities or purchase costs.

The Overview page's **Add holding** form saves actual symbols, quantities, and average costs to MongoDB (or the in-memory development store) when no CSV path is configured. To use a broker export, set `PORTFOLIO_CSV_PATH` in `.env` (relative paths are resolved from the backend working directory), then use **Import CSV** beside **Export report** on the Overview page. Its dialog explains the expected columns and warns that a different valid upload replaces the configured file; identical content is left untouched. Required columns are `symbol`, `quantity`, and `average_cost`; `name` is optional. Duplicate symbol rows are combined using a quantity-weighted average cost. While a CSV path is configured, it remains the portfolio source and manual edits are disabled. Example CSV:

```csv
symbol,name,quantity,average_cost
AAPL,Apple Inc.,10,180.25
```

After a successful import, the dashboard reloads portfolio prices and recalculates value, profit/loss, allocation, and performance without a page reload. It shows the price provider and latest available data date; providers may be delayed and this is not a streaming quote feed. Risk metrics remain labeled as sample data.

If there are no saved/manual positions or CSV, the dashboard invites you to add holdings instead of showing invented positions. If the selected price provider fails, the portfolio tries other configured live providers and only returns an error if none can price every holding; it never substitutes illustrative prices. Analytics risk metrics remain labeled as sample data until they are connected to the portfolio's historical returns.

Set credentials in `.env`; never commit real keys.

## Included features

- Portfolio value, unrealized P/L, allocation, and daily/monthly/yearly return views.
- Searchable symbol list, historical price chart, normalized asset comparisons, source selection, and MongoDB watchlists.
- Annualized volatility, standard deviation, Sharpe ratio, correlation, and maximum drawdown.
- Recurring-contribution compound-growth scenarios, historical contribution backtests, and downloadable portfolio CSV/PDF reports.
- Light and dark appearance themes, with the selected preference saved in the browser.
- A small supervisor/workflow scaffold demonstrating how market, portfolio, risk, simulation, and reporting agents can compose deterministic tools. It does not call an LLM or make autonomous investment decisions.

## Where to find each feature

The left navigation describes each area. Each page also has blue section shortcuts below its title; these scroll to that feature on the same page rather than hiding or replacing content.

| Navigation | What you'll find | Frontend | API and implementation |
| --- | --- | --- | --- |
| Overview | Portfolio value, profit/loss, performance chart, allocation, and editable holdings | `Overview` in `frontend/src/App.tsx` | `/api/portfolio`, `/api/portfolio/holdings`; `app/tools/portfolio_tools.py` |
| Markets | Symbol search, quotes, history, comparisons, and watchlist | `Markets` in `frontend/src/App.tsx` | `/api/market/search`, `/api/market/{symbol}/history`, `/api/market/compare`, `/api/watchlist`; `app/tools/market_data.py` |
| Analytics | Volatility, standard deviation, Sharpe ratio, drawdown, and correlations | `AnalyticsView` in `frontend/src/App.tsx` | `/api/analytics`; `app/tools/risk_tools.py` and `app/services/financial_calculations.py` |
| Simulator | Compound-growth projections and historical contribution backtests | `Simulator` in `frontend/src/App.tsx` | `/api/simulate`, `/api/backtest`; `app/tools/simulation_tools.py` |
| Reports | Portfolio CSV and PDF downloads | `Reports` in `frontend/src/App.tsx` | `/api/reports/portfolio.csv`, `/api/reports/portfolio.pdf`; `app/services/report_service.py` |

All five page views are composed in `frontend/src/App.tsx`; page styling and responsive navigation are in `frontend/src/styles.css`. Backend routes are registered in `app/main.py`. FRED macroeconomic data is available separately at `/api/market/economic/{series_id}`.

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

# Portfolio overview
![alt text](images/image1.png)

# Configurable portfolio with real-time update
![alt text](images/image6.png)

# Market explorer
![alt text](images/image2.png)

# Analytics
![alt text](images/image3.png)

# Simulator
![alt text](images/image4.png)

# Reports
![alt text](images/image5.png)