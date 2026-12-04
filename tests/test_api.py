from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_portfolio_and_health_endpoints(monkeypatch):
    from app.services.financial_calculations import portfolio_summary

    sample = portfolio_summary([{
        "symbol": "ABC",
        "name": "Example",
        "quantity": 2,
        "average_cost": 10,
        "price": 12,
        "change": 1,
    }])
    sample.update({
        "is_demo": True,
        "holdings_are_demo": True,
        "prices_are_demo": False,
        "history_is_demo": False,
        "price_source": "Yahoo Finance prices",
        "price_as_of": "2025-01-02",
        "source_errors": [],
        "history_by_period": {"1D": [], "1M": [], "1Y": []},
    })
    monkeypatch.setattr("app.main.get_portfolio", lambda: sample)
    assert client.get("/api/health").json()["status"] == "ok"
    response = client.get("/api/portfolio")
    assert response.status_code == 200
    assert response.json()["is_demo"] is True
    assert set(response.json()["history_by_period"]) == {"1D", "1M", "1Y"}


def test_simulation_endpoint_validates_inputs():
    response = client.post("/api/simulate", json={
        "initial": 1000,
        "monthly_contribution": 100,
        "annual_return": 5,
        "years": 2,
    })
    assert response.status_code == 200
    assert response.json()["ending_value"] > response.json()["total_contributions"]
    invalid = client.post("/api/simulate", json={
        "initial": 1000,
        "monthly_contribution": 100,
        "annual_return": 5,
        "years": 61,
    })
    assert invalid.status_code == 422


def test_backtest_endpoint_uses_requested_symbol(monkeypatch):
    monkeypatch.setattr("app.main.backtest", lambda symbol, initial, contribution, months, source: {
        "symbol": symbol.upper(),
        "ending_value": 1200,
        "total_contributions": initial + contribution,
        "series": [],
    })
    response = client.post("/api/backtest", json={
        "symbol": "aapl",
        "initial": 1000,
        "monthly_contribution": 100,
        "months": 12,
        "source": "yahoo",
    })
    assert response.status_code == 200
    assert response.json()["symbol"] == "AAPL"


def test_report_downloads_return_csv_and_pdf(monkeypatch):
    from app.services.financial_calculations import portfolio_summary

    sample = portfolio_summary([{
        "symbol": "ABC",
        "name": "Example",
        "quantity": 2,
        "average_cost": 10,
        "price": 12,
        "change": 1,
    }])
    monkeypatch.setattr("app.main.get_portfolio", lambda: sample)
    csv_response = client.get("/api/reports/portfolio.csv")
    pdf_response = client.get("/api/reports/portfolio.pdf")
    assert csv_response.status_code == 200
    assert "Symbol,Name,Quantity" in csv_response.text
    assert pdf_response.status_code == 200
    assert pdf_response.content.startswith(b"%PDF")
